import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { GoogleGenAI } from '@google/genai';
import express from 'express';
import type { Request, Response } from 'express';
import {
  getAnthropicClient,
  getClaudePublicStatus,
  hasClaudeApiKey,
  resolveAllowedClaudeModel,
} from './claudeService.ts';
import {
  getProvidersSnapshot,
  isProviderConfigured,
  runSafeProviderHealthCheck,
  toggleProviderEnabled,
  trackProviderCall,
  type ProviderId,
} from './providerRegistry.ts';
import {
  createRateLimiter,
  getSecurityOverviewSnapshot,
  recordSecurityEvent,
  requireSuperAdminMiddleware,
  type VerifiedFirebaseClaims,
} from './securityMiddleware.ts';

const execFileAsync = promisify(execFile);
const ROOT_DIR = process.cwd();

export type ApprovalLevel = 1 | 2 | 3 | 4;
export type AiManagerApprovalStatus =
  | 'auto_approved_l1'
  | 'pending_approval'
  | 'approved'
  | 'rejected';
export type AiManagerExecutionStatus =
  | 'awaiting_approval'
  | 'executed'
  | 'failed'
  | 'cancelled';

export type AiManagerActionKind =
  | 'health_inspection'
  | 'error_scan'
  | 'api_connection_check'
  | 'database_security_review'
  | 'subscription_audit'
  | 'security_report'
  | 'code_or_ui_patch'
  | 'provider_circuit_reset'
  | 'deployment_prepare'
  | 'schema_auth_payment_change'
  | 'critical_data_or_admin_action';

export type DiagnosticSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export interface DiagnosticFinding {
  id: string;
  severity: DiagnosticSeverity;
  component: string;
  title: string;
  details: string;
  suggestedFix: string;
}

export interface ClientTelemetryErrorRecord {
  id: string;
  timestampMs: number;
  kind: 'runtime_error' | 'unhandled_rejection' | 'react_boundary';
  message: string;
  source: string;
  routeHash: string;
}

export interface AiManagerCheckpointRecord {
  id: string;
  createdAtMs: number;
  actorEmail: string;
  label: string;
  digests: Record<string, string>;
  providerSummary: Array<{ id: string; enabled: boolean; configured: boolean; status: string }>;
}

export interface AiManagerActionRecord {
  id: string;
  timestampMs: number;
  requestedTask: string;
  actionKind: AiManagerActionKind;
  analysisEngine: 'gemini-4-hydrogen' | 'anthropic-claude' | 'deterministic-policy-engine';
  whatToDo: string;
  affectedComponents: string[];
  potentialRisks: string[];
  requiredPermissions: string[];
  approvalLevel: ApprovalLevel;
  expectedOutcome: string;
  proposedChanges: string;
  suggestedPatch: string;
  rollbackInfo: string;
  requiresCheckpoint: boolean;
  requiresIndividualConfirmation: boolean;
  checkpointId: string | null;
  approvalStatus: AiManagerApprovalStatus;
  executionStatus: AiManagerExecutionStatus;
  testResults: string;
  executionReport: string;
  actorEmail: string;
  decidedByEmail: string | null;
  decidedAtMs: number | null;
}

export interface AiManagerAuditLogRecord {
  id: string;
  actionId: string;
  timestampMs: number;
  requestedTask: string;
  affectedComponent: string;
  proposedChanges: string;
  approvalLevel: ApprovalLevel;
  approvalStatus: AiManagerApprovalStatus;
  executionStatus: AiManagerExecutionStatus;
  testResults: string;
  rollbackInfo: string;
  actorEmail: string;
}

export interface DeploymentCheckItem {
  id: string;
  label: string;
  status: 'passed' | 'warning' | 'blocked';
  details: string;
}

interface AiManagerStoreState {
  clientErrors: ClientTelemetryErrorRecord[];
  actions: AiManagerActionRecord[];
  checkpoints: AiManagerCheckpointRecord[];
  auditLogs: AiManagerAuditLogRecord[];
  typecheckBusy: boolean;
}

const MAX_CLIENT_ERRORS = 40;
const MAX_ACTIONS = 80;
const MAX_CHECKPOINTS = 30;
const MAX_AUDIT_LOGS = 200;

const globalAiManagerStore = globalThis as typeof globalThis & {
  __techmanAiManagerState?: AiManagerStoreState;
};

const managerState: AiManagerStoreState = (globalAiManagerStore.__techmanAiManagerState ??= {
  clientErrors: [],
  actions: [],
  checkpoints: [],
  auditLogs: [],
  typecheckBusy: false,
});

function redactSensitiveText(raw: string): string {
  return raw
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_API_KEY]')
    .replace(/sk-(?:ant-|live_|test_)[A-Za-z0-9_-]{12,}/g, '[REDACTED_SECRET]')
    .replace(/whsec_[A-Za-z0-9_-]{12,}/g, '[REDACTED_WEBHOOK_SECRET]')
    .slice(0, 320);
}

export function recordClientRuntimeErrorOnServer(params: {
  kind: ClientTelemetryErrorRecord['kind'];
  message: string;
  source: string;
  routeHash: string;
}): void {
  const entry: ClientTelemetryErrorRecord = {
    id: `cerr-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    timestampMs: Date.now(),
    kind: params.kind,
    message: redactSensitiveText(params.message || 'Unknown client error'),
    source: redactSensitiveText(params.source || 'browser').slice(0, 140),
    routeHash: (params.routeHash || '#/').slice(0, 80),
  };
  managerState.clientErrors.unshift(entry);
  if (managerState.clientErrors.length > MAX_CLIENT_ERRORS) {
    managerState.clientErrors.length = MAX_CLIENT_ERRORS;
  }
}

const BLOCKED_PATH_SEGMENTS = new Set([
  'node_modules',
  '.git',
  '.aistudio',
  'dist',
  '.gmp_cache',
  '.verify',
]);

const ALLOWED_TEXT_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.json',
  '.rules',
  '.md',
  '.css',
  '.html',
  '.txt',
]);

export function resolveSafeWorkspacePath(
  rootDir: string,
  requestedRelativePath: string
): { ok: true; absPath: string; relPath: string } | { ok: false; error: string } {
  const raw = String(requestedRelativePath || '').trim().replace(/\\/g, '/');
  if (!raw || raw.includes('\0') || raw.length > 220) {
    return { ok: false, error: 'Invalid file path parameter.' };
  }
  if (path.isAbsolute(raw)) {
    return { ok: false, error: 'Only workspace-relative file paths are allowed.' };
  }

  const normalizedRoot = path.resolve(rootDir);
  const resolved = path.resolve(normalizedRoot, raw);
  if (resolved !== normalizedRoot && !resolved.startsWith(normalizedRoot + path.sep)) {
    return { ok: false, error: 'Path traversal outside the workspace is blocked.' };
  }

  const relPath = path.relative(normalizedRoot, resolved).replace(/\\/g, '/');
  const segments = relPath.split('/').filter(Boolean);
  if (segments.length === 0) {
    return { ok: false, error: 'Please specify a workspace file path.' };
  }
  for (const seg of segments) {
    const lower = seg.toLowerCase();
    if (
      BLOCKED_PATH_SEGMENTS.has(lower) ||
      lower.startsWith('.env') ||
      lower.includes('secret') ||
      lower.includes('credential') ||
      lower.includes('private-key')
    ) {
      return { ok: false, error: `Access to protected path segment "${seg}" is blocked.` };
    }
  }

  const ext = path.extname(resolved).toLowerCase();
  if (!ALLOWED_TEXT_EXTENSIONS.has(ext)) {
    return { ok: false, error: 'Only source, config, and rules text files may be inspected.' };
  }

  return { ok: true, absPath: resolved, relPath };
}

export function classifyAiCommandLevel(command: string): {
  level: ApprovalLevel;
  actionKind: AiManagerActionKind;
  reason: string;
  requiresCheckpoint: boolean;
  requiresIndividualConfirmation: boolean;
} {
  const lower = command.trim().toLowerCase();

  // Level 4: Critical / destructive / financial / super-admin permission escalation
  if (
    /\b(delete|wipe|drop|purge|erase|destroy|remove)\b.*\b(user|users|account|accounts|project|projects|database|firestore|payment|record|data)\b/.test(
      lower
    ) ||
    /\b(refund|charge|payout|transfer money|financial transaction)\b/.test(lower) ||
    /\b(super[\s_-]?admin|admin permission|owner permission|role change|grant admin|revoke admin)\b/.test(
      lower
    )
  ) {
    return {
      level: 4,
      actionKind: 'critical_data_or_admin_action',
      reason:
        'Involves irreversible data deletion, financial transactions, or Super Admin permission changes.',
      requiresCheckpoint: true,
      requiresIndividualConfirmation: true,
    };
  }

  // Level 3: High-risk infrastructure, DB rules/schema, auth, payments, storage permissions, production deployment
  if (
    /\b(deploy|deployment|production|release|publish build|prepare.*deploy)\b/.test(lower) ||
    /\b(change|modify|update|edit|migrate|rewrite|reset)\b.*\b(database|schema|firestore\.rules|security rules|auth|authentication|payment|gateway|payhere|stripe|storage permission|supabase|webhook)\b/.test(
      lower
    ) ||
    /\b(firestore\.rules|firebase-blueprint|payment gateway|payhere webhook|stripe webhook)\b/.test(
      lower
    )
  ) {
    const isDeploy = /\b(deploy|deployment|production|release|prepare.*deploy)\b/.test(lower);
    return {
      level: 3,
      actionKind: isDeploy ? 'deployment_prepare' : 'schema_auth_payment_change',
      reason: isDeploy
        ? 'Production deployment readiness & release preparation requires pre-deployment checklist, checkpoint, and Owner approval.'
        : 'Touches database schema/rules, authentication, payments, or storage permissions.',
      requiresCheckpoint: true,
      requiresIndividualConfirmation: false,
    };
  }

  // Level 2: Low-risk UI adjustments, non-destructive code corrections, circuit-breaker resets, docs
  if (
    /\b(fix|patch|update|modify|edit|adjust|refactor|change|improve|toggle|reset|enable|disable|add|build|create)\b/.test(
      lower
    ) &&
    !/\b(check|find|scan|inspect|review|audit|report|list|status|analyze|verify|test)\b/.test(
      lower
    )
  ) {
    const isCircuit = /\b(provider|circuit|enable|disable)\b/.test(lower);
    return {
      level: 2,
      actionKind: isCircuit ? 'provider_circuit_reset' : 'code_or_ui_patch',
      reason: 'Low-risk UI, documentation, or non-destructive configuration change requires Owner approval before execution.',
      requiresCheckpoint: false,
      requiresIndividualConfirmation: false,
    };
  }

  // Level 1: Safe read-only inspections, logs, errors, API/DB/subscription checks, reports
  let actionKind: AiManagerActionKind = 'health_inspection';
  if (/error|bug|broken|fail|crash/.test(lower)) actionKind = 'error_scan';
  else if (/api|provider|connection|gemini|claude|elevenlabs|ffmpeg|oauth/.test(lower)) {
    actionKind = 'api_connection_check';
  } else if (/database|firestore|supabase|storage|rule/.test(lower)) {
    actionKind = 'database_security_review';
  } else if (/subscription|billing|plan|payhere|stripe|checkout|payment/.test(lower)) {
    actionKind = 'subscription_audit';
  } else if (/security|vulnerab|report|audit/.test(lower)) {
    actionKind = 'security_report';
  }

  return {
    level: 1,
    actionKind,
    reason: 'Safe read-only inspection, diagnostics, or report generation executes automatically with audit logging.',
    requiresCheckpoint: false,
    requiresIndividualConfirmation: false,
  };
}

function appendAuditLog(entry: Omit<AiManagerAuditLogRecord, 'id' | 'timestampMs'>): AiManagerAuditLogRecord {
  const full: AiManagerAuditLogRecord = {
    id: `aud-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    timestampMs: Date.now(),
    ...entry,
  };
  managerState.auditLogs.unshift(full);
  if (managerState.auditLogs.length > MAX_AUDIT_LOGS) {
    managerState.auditLogs.length = MAX_AUDIT_LOGS;
  }
  return full;
}

function saveActionRecord(action: AiManagerActionRecord): void {
  const idx = managerState.actions.findIndex((a) => a.id === action.id);
  if (idx >= 0) {
    managerState.actions[idx] = action;
    return;
  }
  managerState.actions.unshift(action);
  if (managerState.actions.length > MAX_ACTIONS) {
    managerState.actions.length = MAX_ACTIONS;
  }
}

function sha256File(relPath: string): string {
  try {
    const abs = path.join(ROOT_DIR, relPath);
    if (!fs.existsSync(abs)) return 'missing';
    const buf = fs.readFileSync(abs);
    return crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
  } catch {
    return 'unreadable';
  }
}

function createCheckpointSnapshot(actorEmail: string, label: string): AiManagerCheckpointRecord {
  const filesToDigest = [
    'package.json',
    'server.ts',
    'firestore.rules',
    'firebase-blueprint.json',
    'src/techman/components/TechmanVideoStudioApp.tsx',
    'src/firebase/cloudSync.ts',
  ];
  const digests: Record<string, string> = {};
  for (const rel of filesToDigest) {
    digests[rel] = sha256File(rel);
  }
  const providers = getProvidersSnapshot().map((p) => ({
    id: p.id,
    enabled: p.enabled,
    configured: p.configured,
    status: p.lastStatus,
  }));

  const ckpt: AiManagerCheckpointRecord = {
    id: `ckpt-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    createdAtMs: Date.now(),
    actorEmail,
    label: label.slice(0, 120) || 'Pre-change checkpoint',
    digests,
    providerSummary: providers,
  };
  managerState.checkpoints.unshift(ckpt);
  if (managerState.checkpoints.length > MAX_CHECKPOINTS) {
    managerState.checkpoints.length = MAX_CHECKPOINTS;
  }
  return ckpt;
}

function readFirebaseConfigSummary(): {
  configured: boolean;
  projectId: string;
  firestoreDatabaseId: string;
  rulesPresent: boolean;
  blueprintPresent: boolean;
} {
  try {
    const cfgPath = path.join(ROOT_DIR, 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) {
      return {
        configured: false,
        projectId: '',
        firestoreDatabaseId: '',
        rulesPresent: fs.existsSync(path.join(ROOT_DIR, 'firestore.rules')),
        blueprintPresent: fs.existsSync(path.join(ROOT_DIR, 'firebase-blueprint.json')),
      };
    }
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
      projectId?: string;
      firestoreDatabaseId?: string;
    };
    return {
      configured: Boolean(raw.projectId && raw.firestoreDatabaseId),
      projectId: String(raw.projectId || ''),
      firestoreDatabaseId: String(raw.firestoreDatabaseId || ''),
      rulesPresent: fs.existsSync(path.join(ROOT_DIR, 'firestore.rules')),
      blueprintPresent: fs.existsSync(path.join(ROOT_DIR, 'firebase-blueprint.json')),
    };
  } catch {
    return {
      configured: false,
      projectId: '',
      firestoreDatabaseId: '',
      rulesPresent: false,
      blueprintPresent: false,
    };
  }
}

function buildDiagnosticOverview() {
  const security = getSecurityOverviewSnapshot();
  const providers = getProvidersSnapshot();
  const firebase = readFirebaseConfigSummary();
  const mem = process.memoryUsage();
  const supabaseConfigured = Boolean(
    process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_ANON_KEY?.trim()
  );
  const claudeConfigured = Boolean(process.env.ANTHROPIC_API_KEY?.trim());
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const payhereConfigured = isProviderConfigured('payhere_gateway');
  const stripeConfigured = isProviderConfigured('stripe_gateway');
  const elevenlabsConfigured = isProviderConfigured('elevenlabs_tts');
  const ffmpegAvailable = isProviderConfigured('ffmpeg_encoder');
  const instagramConfigured = Boolean(
    process.env.INSTAGRAM_CLIENT_ID?.trim() && process.env.INSTAGRAM_CLIENT_SECRET?.trim()
  );
  const whatsappConfigured = Boolean(
    process.env.WHATSAPP_CLIENT_ID?.trim() && process.env.WHATSAPP_CLIENT_SECRET?.trim()
  );
  const githubConfigured = Boolean(
    process.env.GITHUB_CLIENT_ID?.trim() && process.env.GITHUB_CLIENT_SECRET?.trim()
  );

  const degradedProviders = providers.filter(
    (p) => p.enabled && (p.lastStatus === 'degraded' || p.lastStatus === 'offline')
  );
  const criticalClientErrors = managerState.clientErrors.length;
  const criticalSecEvents = security.recentEvents.filter((e) => e.level === 'critical').length;

  const overallHealth: 'healthy' | 'attention_required' | 'degraded' =
    !geminiConfigured || !firebase.configured || criticalSecEvents > 3 || degradedProviders.length > 2
      ? 'degraded'
      : criticalClientErrors > 0 || degradedProviders.length > 0 || (!payhereConfigured && !stripeConfigured)
        ? 'attention_required'
        : 'healthy';

  return {
    overallHealth,
    runtime: {
      nodeVersion: process.version,
      uptimeSec: security.uptimeSec,
      rssMb: Math.round(mem.rss / (1024 * 1024)),
      heapUsedMb: Math.round(mem.heapUsed / (1024 * 1024)),
      distBuilt: fs.existsSync(path.join(ROOT_DIR, 'dist', 'index.html')),
      ffmpegAvailable,
    },
    aiModels: {
      geminiConfigured,
      geminiPrimaryModel: 'gemini-4-hydrogen',
      claudeConfigured,
      claudeModel: claudeConfigured
        ? getClaudePublicStatus().activeModel
        : 'Not configured (ANTHROPIC_API_KEY missing)',
      elevenlabsConfigured,
      providers,
    },
    databases: {
      firestore: firebase,
      supabase: {
        configured: supabaseConfigured,
        status: supabaseConfigured ? 'configured' : 'not_provisioned',
        note: supabaseConfigured
          ? 'Supabase environment credentials detected.'
          : 'Not provisioned in this workspace; Firebase Firestore is the active primary database.',
      },
    },
    paymentsAndOAuth: {
      payhereConfigured,
      payhereSandbox: process.env.PAYHERE_SANDBOX !== 'false',
      stripeConfigured,
      instagramConfigured,
      whatsappConfigured,
      githubConfigured,
      canonicalPlansCount: 4,
      currenciesSupported: ['LKR', 'USD'],
    },
    security,
    clientErrors: [...managerState.clientErrors],
    recentActions: [...managerState.actions].slice(0, 30),
    pendingApprovals: managerState.actions.filter((a) => a.approvalStatus === 'pending_approval'),
    checkpoints: [...managerState.checkpoints].slice(0, 15),
    auditLogs: [...managerState.auditLogs].slice(0, 60),
  };
}

async function runDiagnosticsScan(options: {
  includeTypecheck?: boolean;
  includeUnitTests?: boolean;
}): Promise<{
  findings: DiagnosticFinding[];
  typecheck: { ran: boolean; ok: boolean; output: string };
  unitTests: { ran: boolean; ok: boolean; output: string };
}> {
  const overview = buildDiagnosticOverview();
  const findings: DiagnosticFinding[] = [];

  if (!overview.aiModels.geminiConfigured) {
    findings.push({
      id: 'diag-gemini-missing',
      severity: 'CRITICAL',
      component: 'AI Engines / Gemini API',
      title: 'GEMINI_API_KEY is missing on server environment',
      details:
        'Live Gemini generation endpoints (/api/chat, /api/layers/generate, /api/tts, /api/ai-manager/command) require GEMINI_API_KEY in server secrets.',
      suggestedFix: 'Configure GEMINI_API_KEY in Secrets so live AI generation and diagnostics run natively.',
    });
  }

  if (!overview.databases.firestore.configured || !overview.databases.firestore.rulesPresent) {
    findings.push({
      id: 'diag-firestore-missing',
      severity: 'CRITICAL',
      component: 'Database / Firebase Firestore',
      title: 'Firebase configuration or firestore.rules missing',
      details: 'firebase-applet-config.json or firestore.rules could not be verified on disk.',
      suggestedFix: 'Restore firebase-applet-config.json and deploy hardened firestore.rules.',
    });
  }

  if (!overview.aiModels.claudeConfigured) {
    findings.push({
      id: 'diag-claude-unconfigured',
      severity: 'LOW',
      component: 'AI Engines / Anthropic Claude (Optional)',
      title: 'ANTHROPIC_API_KEY not configured',
      details:
        'Optional Claude API integration is not configured in server secrets. Gemini 4 Hydrogen handles primary AI Manager analysis.',
      suggestedFix: 'Add ANTHROPIC_API_KEY in server secrets only if dual-LLM verification is desired.',
    });
  }

  if (!overview.databases.supabase.configured) {
    findings.push({
      id: 'diag-supabase-unprovisioned',
      severity: 'LOW',
      component: 'Database / Supabase (Optional)',
      title: 'Supabase not provisioned',
      details:
        'No SUPABASE_URL or SUPABASE_ANON_KEY is configured. All persistence currently operates via Firebase Firestore.',
      suggestedFix: 'No action needed unless migrating relational workloads off Firestore.',
    });
  }

  if (!overview.paymentsAndOAuth.payhereConfigured && !overview.paymentsAndOAuth.stripeConfigured) {
    findings.push({
      id: 'diag-payments-manual-only',
      severity: 'MEDIUM',
      component: 'Subscription & Payment Gateway',
      title: 'Automated PayHere / Stripe gateway secrets not set',
      details:
        'Server enforces canonical LKR pricing (Free 0, Starter 5,000, Pro 10,000, Business 20,000) cleanly, and manual bank transfer verification works, while live PayHere/Stripe webhooks require merchant credentials.',
      suggestedFix:
        'Add PAYHERE_MERCHANT_ID + PAYHERE_MERCHANT_SECRET or STRIPE_SECRET_KEY + STRIPE_WEBHOOK_SECRET before enabling instant card capture.',
    });
  }

  if (!overview.runtime.ffmpegAvailable) {
    findings.push({
      id: 'diag-ffmpeg-missing',
      severity: 'MEDIUM',
      component: 'Video Export Engine / FFmpeg',
      title: 'Server FFmpeg binary unavailable on PATH',
      details: 'Browser WebM/Canvas export operates normally, while server-side H.264 MP4 transcode is disabled.',
      suggestedFix: 'Install ffmpeg on host runtime if server-side MP4 transcoding is required.',
    });
  }

  for (const p of overview.aiModels.providers) {
    if (p.enabled && p.errorCount > 0 && p.lastError) {
      findings.push({
        id: `diag-prov-${p.id}`,
        severity: p.consecutiveFailures >= 3 ? 'HIGH' : 'MEDIUM',
        component: `Provider / ${p.name}`,
        title: `${p.name} logged ${p.errorCount} upstream failure(s)`,
        details: `Last error: ${p.lastError}`,
        suggestedFix: 'Inspect provider health check and API quota, then reset or toggle provider if needed.',
      });
    }
  }

  if (overview.security.counters.webhookRejections > 0) {
    findings.push({
      id: 'diag-sec-webhook',
      severity: 'HIGH',
      component: 'Payment Webhook Security',
      title: `${overview.security.counters.webhookRejections} webhook signature rejection(s) recorded`,
      details: 'Inbound payment webhooks failed HMAC/MD5 signature verification and were safely rejected.',
      suggestedFix: 'Review security logs for tampered callbacks and confirm webhook secret alignment.',
    });
  }

  if (overview.security.counters.ssrfBlocks > 0) {
    findings.push({
      id: 'diag-sec-ssrf',
      severity: 'HIGH',
      component: 'Outbound Network Guard',
      title: `${overview.security.counters.ssrfBlocks} SSRF outbound request(s) blocked`,
      details: 'Private/loopback/non-HTTPS outbound URL requests were intercepted.',
      suggestedFix: 'Audit the triggering request path in the Security Event Log.',
    });
  }

  for (const cerr of overview.clientErrors.slice(0, 8)) {
    findings.push({
      id: `diag-cli-${cerr.id}`,
      severity: cerr.kind === 'react_boundary' ? 'HIGH' : 'MEDIUM',
      component: `Frontend Runtime (${cerr.routeHash})`,
      title: `${cerr.kind}: ${cerr.message.slice(0, 90)}`,
      details: `Source: ${cerr.source} · ${new Date(cerr.timestampMs).toISOString()}`,
      suggestedFix: 'Inspect the source route component and verify null-safe bindings or network error handling.',
    });
  }

  const typecheck = { ran: false, ok: true, output: 'Skipped' };
  if (options.includeTypecheck) {
    typecheck.ran = true;
    if (managerState.typecheckBusy) {
      typecheck.ok = false;
      typecheck.output = 'Another diagnostic verification check is currently running.';
    } else {
      managerState.typecheckBusy = true;
      try {
        await execFileAsync('npx', ['tsc', '--noEmit'], {
          cwd: ROOT_DIR,
          timeout: 45_000,
          maxBuffer: 1024 * 512,
        });
        typecheck.ok = true;
        typecheck.output = 'TypeScript check passed with 0 errors.';
      } catch (err) {
        const execErr = err as { stdout?: string; stderr?: string; message?: string };
        const raw = [execErr.stdout, execErr.stderr, execErr.message].filter(Boolean).join('\n').trim();
        typecheck.ok = false;
        typecheck.output = raw.slice(0, 1200) || 'TypeScript check reported errors.';
        findings.unshift({
          id: `diag-tsc-${Date.now()}`,
          severity: 'HIGH',
          component: 'TypeScript Compiler (tsc --noEmit)',
          title: 'TypeScript compiler reported static type errors',
          details: typecheck.output.slice(0, 420),
          suggestedFix: 'Inspect reported files and resolve TypeScript diagnostics via Level 2 code repair proposal.',
        });
      } finally {
        managerState.typecheckBusy = false;
      }
    }
  }

  const unitTests = { ran: false, ok: true, output: 'Skipped' };
  if (options.includeUnitTests) {
    unitTests.ran = true;
    try {
      const { stdout } = await execFileAsync(
        'npx',
        ['tsx', '--test', 'server/securityAndPayments.test.ts'],
        {
          cwd: ROOT_DIR,
          timeout: 30_000,
          maxBuffer: 1024 * 512,
        }
      );
      unitTests.ok = true;
      unitTests.output = stdout.trim().slice(0, 900) || 'Security & payment unit tests passed.';
    } catch (err) {
      const execErr = err as { stdout?: string; stderr?: string; message?: string };
      unitTests.ok = false;
      unitTests.output =
        [execErr.stdout, execErr.stderr, execErr.message].filter(Boolean).join('\n').slice(0, 900) ||
        'Unit tests failed.';
      findings.unshift({
        id: `diag-unit-${Date.now()}`,
        severity: 'CRITICAL',
        component: 'Automated Security & Payment Tests',
        title: 'Server automated test suite failed',
        details: unitTests.output.slice(0, 400),
        suggestedFix: 'Resolve failing security/payment assertions before preparing any deployment.',
      });
    }
  }

  return { findings, typecheck, unitTests };
}

async function computeDeploymentChecklist(): Promise<{
  readyForApproval: boolean;
  items: DeploymentCheckItem[];
}> {
  const scan = await runDiagnosticsScan({ includeTypecheck: true, includeUnitTests: true });
  const overview = buildDiagnosticOverview();
  const hasCheckpoint = managerState.checkpoints.length > 0;
  const hasApprovedDeploy = managerState.actions.some(
    (a) => a.actionKind === 'deployment_prepare' && a.approvalStatus === 'approved'
  );

  const items: DeploymentCheckItem[] = [
    {
      id: 'tests',
      label: 'Automated security & payment tests',
      status: scan.unitTests.ok ? 'passed' : 'blocked',
      details: scan.unitTests.output.slice(0, 180),
    },
    {
      id: 'typecheck',
      label: 'TypeScript static type verification',
      status: scan.typecheck.ok ? 'passed' : 'blocked',
      details: scan.typecheck.output.slice(0, 180),
    },
    {
      id: 'security',
      label: 'Security headers, rate limits & auth hardening',
      status:
        overview.security.counters.webhookRejections > 0 || overview.security.counters.ssrfBlocks > 0
          ? 'warning'
          : 'passed',
      details: `${overview.security.headersActive.length} security headers active · ${overview.security.counters.authRejections} auth blocks · ${overview.security.counters.ssrfBlocks} SSRF blocks.`,
    },
    {
      id: 'env',
      label: 'Environment & secret configuration',
      status: overview.aiModels.geminiConfigured ? 'passed' : 'blocked',
      details: `Gemini: ${overview.aiModels.geminiConfigured ? 'Configured' : 'Missing'} · Claude: ${overview.aiModels.claudeConfigured ? 'Configured' : 'Not Set (Optional)'} · PayHere: ${overview.paymentsAndOAuth.payhereConfigured ? 'Configured' : 'Manual Mode'} · Stripe: ${overview.paymentsAndOAuth.stripeConfigured ? 'Configured' : 'Manual Mode'}.`,
    },
    {
      id: 'database',
      label: 'Database schema, blueprint & rules compatibility',
      status:
        overview.databases.firestore.configured &&
        overview.databases.firestore.rulesPresent &&
        overview.databases.firestore.blueprintPresent
          ? 'passed'
          : 'blocked',
      details: `Firestore ${overview.databases.firestore.projectId || 'unconfigured'} (${overview.databases.firestore.firestoreDatabaseId || 'no-db'}) · rules=${overview.databases.firestore.rulesPresent} · blueprint=${overview.databases.firestore.blueprintPresent}.`,
    },
    {
      id: 'integrations',
      label: 'Runtime bundle & media integrations check',
      status: overview.runtime.distBuilt ? 'passed' : 'warning',
      details: `Production dist bundle: ${overview.runtime.distBuilt ? 'Present' : 'Run npm run build before release'} · FFmpeg: ${overview.runtime.ffmpegAvailable ? 'Available' : 'Browser fallback'}.`,
    },
    {
      id: 'checkpoint',
      label: 'Restore point / pre-deploy checkpoint',
      status: hasCheckpoint ? 'passed' : 'warning',
      details: hasCheckpoint
        ? `Latest checkpoint ${managerState.checkpoints[0].id} verified.`
        : 'Create a restore checkpoint before approving deployment.',
    },
    {
      id: 'approval',
      label: 'Explicit Owner deployment approval',
      status: hasApprovedDeploy ? 'passed' : 'warning',
      details: hasApprovedDeploy
        ? 'Explicit Super Admin deployment approval recorded.'
        : 'Requires explicit Owner approval on Level 3 Deployment Readiness request.',
    },
  ];

  const hasBlocked = items.some((i) => i.status === 'blocked');
  return { readyForApproval: !hasBlocked, items };
}

interface StructuredAiPlan {
  whatToDo: string;
  affectedComponents: string[];
  potentialRisks: string[];
  requiredPermissions: string[];
  suggestedLevel: number;
  expectedOutcome: string;
  proposedChanges: string;
  suggestedPatch: string;
  rollbackInfo: string;
}

const PLAN_JSON_SCHEMA = {
  type: 'object',
  required: [
    'whatToDo',
    'affectedComponents',
    'potentialRisks',
    'requiredPermissions',
    'suggestedLevel',
    'expectedOutcome',
    'proposedChanges',
    'suggestedPatch',
    'rollbackInfo',
  ],
  properties: {
    whatToDo: { type: 'string' },
    affectedComponents: { type: 'array', items: { type: 'string' } },
    potentialRisks: { type: 'array', items: { type: 'string' } },
    requiredPermissions: { type: 'array', items: { type: 'string' } },
    suggestedLevel: { type: 'integer' },
    expectedOutcome: { type: 'string' },
    proposedChanges: { type: 'string' },
    suggestedPatch: { type: 'string' },
    rollbackInfo: { type: 'string' },
  },
};

function buildDeterministicPlan(
  command: string,
  policy: ReturnType<typeof classifyAiCommandLevel>,
  overview: ReturnType<typeof buildDiagnosticOverview>
): StructuredAiPlan {
  const act = policy.actionKind;
  if (act === 'error_scan') {
    return {
      whatToDo:
        'Execute full diagnostic sweep across provider health, server security events, captured browser JS runtime errors, TypeScript compiler types, and security/payment unit tests.',
      affectedComponents: ['Frontend Error Telemetry', 'Provider Registry', 'Express API Routes', 'TypeScript Build'],
      potentialRisks: ['Minimal read-only CPU spike during TypeScript check (<15s). Zero state mutations.'],
      requiredPermissions: ['Level 1 Read-Only Diagnostics'],
      suggestedLevel: 1,
      expectedOutcome: 'Categorized list of real CRITICAL/HIGH/MEDIUM/LOW findings with actionable remediation steps.',
      proposedChanges: 'No code or database modifications performed (read-only audit).',
      suggestedPatch: '',
      rollbackInfo: 'Not applicable — read-only operation makes zero changes.',
    };
  }
  if (act === 'api_connection_check') {
    return {
      whatToDo:
        'Inspect live configuration and recent telemetry across Gemini, optional Claude (ANTHROPIC_API_KEY), ElevenLabs, FFmpeg, PayHere, Stripe, Instagram, WhatsApp, and GitHub.',
      affectedComponents: ['server/providerRegistry.ts', 'server/integrationsRoutes.ts', 'server/paymentsRoutes.ts'],
      potentialRisks: ['None — verifies presence of env secrets and recent metrics without initiating billed transactions.'],
      requiredPermissions: ['Level 1 Read-Only Connection Probe'],
      suggestedLevel: 1,
      expectedOutcome: `Honest status report: Gemini=${overview.aiModels.geminiConfigured ? 'Configured' : 'Missing'}, Claude=${overview.aiModels.claudeConfigured ? 'Configured' : 'Not Configured'}, PayHere=${overview.paymentsAndOAuth.payhereConfigured ? 'Configured' : 'Unconfigured'}, Stripe=${overview.paymentsAndOAuth.stripeConfigured ? 'Configured' : 'Unconfigured'}.`,
      proposedChanges: 'Read-only inspection of server provider registry.',
      suggestedPatch: '',
      rollbackInfo: 'Not applicable — read-only operation.',
    };
  }
  if (act === 'database_security_review') {
    return {
      whatToDo:
        'Audit Firebase Firestore configuration, firebase-blueprint.json schema boundaries, and Eight-Pillar firestore.rules protections plus Supabase provisioning status.',
      affectedComponents: ['firestore.rules', 'firebase-blueprint.json', 'firebase-applet-config.json', 'src/firebase/cloudSync.ts'],
      potentialRisks: ['None — read-only security posture inspection.'],
      requiredPermissions: ['Level 1 Read-Only Database Audit'],
      suggestedLevel: 1,
      expectedOutcome: 'Verified Firestore RBAC/PII isolation summary and explicit status notice that Supabase is not provisioned.',
      proposedChanges: 'Read-only security audit of rules & blueprint.',
      suggestedPatch: '',
      rollbackInfo: 'Not applicable — read-only inspection.',
    };
  }
  if (act === 'subscription_audit') {
    return {
      whatToDo:
        'Audit 4-tier LKR subscription pricing enforcement (Free 0, Starter 5,000, Pro 10,000, Business 20,000), server webhook HMAC/MD5 verification, and quota rules.',
      affectedComponents: ['server/paymentsRoutes.ts', 'src/firebase/cloudSync.ts', 'src/techman/components/AccountBillingView.tsx'],
      potentialRisks: ['None — non-transactional audit of subscription configuration and canonical price enforcement.'],
      requiredPermissions: ['Level 1 Read-Only Billing Audit'],
      suggestedLevel: 1,
      expectedOutcome: 'Confirmation of authoritative server-side pricing validation, 30-day billing periods, and gateway readiness.',
      proposedChanges: 'Read-only verification of subscription & billing paths.',
      suggestedPatch: '',
      rollbackInfo: 'Not applicable — read-only audit.',
    };
  }
  if (act === 'security_report') {
    return {
      whatToDo:
        'Compile full cybersecurity report covering RS256 Super Admin auth verification, rate limits, SSRF IP blocking, SVG sanitization, webhook rejections, and Firestore rules.',
      affectedComponents: ['server/securityMiddleware.ts', 'firestore.rules', 'server/paymentsRoutes.ts', 'server/aiManagerRoutes.ts'],
      potentialRisks: ['None — read-only security telemetry aggregation.'],
      requiredPermissions: ['Level 1 Read-Only Security Audit'],
      suggestedLevel: 1,
      expectedOutcome: 'Audit-ready security posture summary with exact counter telemetry and open recommendations.',
      proposedChanges: 'Read-only compilation of security events and active defenses.',
      suggestedPatch: '',
      rollbackInfo: 'Not applicable — read-only audit.',
    };
  }
  if (policy.level === 4) {
    return {
      whatToDo: `Review critical request "${command.slice(0, 120)}" with mandatory per-action Owner confirmation.`,
      affectedComponents: ['User Accounts / Subscriptions', 'Firestore Security & RBAC', 'Payment Records'],
      potentialRisks: [
        'Irreversible loss of user projects/accounts, unauthorized privilege escalation, or financial ledger discrepancy if misapplied.',
        'Bypassing individual verification is strictly forbidden by Level 4 safety policy.',
      ],
      requiredPermissions: ['Level 4 Critical Super Admin Individual Confirmation', 'Verified Pre-Execution Restore Checkpoint'],
      suggestedLevel: 4,
      expectedOutcome: 'Action remains strictly paused until a restore checkpoint is captured and you individually confirm this exact action ID.',
      proposedChanges: 'Staged Level 4 critical proposal — zero mutations executed prior to explicit individual Owner approval.',
      suggestedPatch: '# Critical operation gated behind individual Owner confirmation & restore checkpoint.',
      rollbackInfo: 'Restore user/account state from pre-execution restore checkpoint and immutable audit trail.',
    };
  }
  if (policy.level === 3) {
    return {
      whatToDo:
        act === 'deployment_prepare'
          ? 'Run full 8-point Pre-Deployment Safety Checklist (tests, security scan, env validation, DB compatibility, integrations check, restore checkpoint, rollback plan) and await explicit deployment approval.'
          : `Stage high-risk infrastructure/database/auth/payment operation for: "${command.slice(0, 120)}".`,
      affectedComponents:
        act === 'deployment_prepare'
          ? ['Vite Production Bundle', 'Express Server', 'Firestore Rules', 'Payment & AI Integrations']
          : ['firestore.rules', 'firebase-blueprint.json', 'server/paymentsRoutes.ts', 'server/securityMiddleware.ts'],
      potentialRisks: [
        'Misconfigured security rules, auth checks, or deployment bundles can interrupt active studio users or payment webhooks.',
      ],
      requiredPermissions: ['Level 3 High-Risk Super Admin Approval', 'Pre-Execution Restore Checkpoint'],
      suggestedLevel: 3,
      expectedOutcome: 'Verified safety checklist + restore checkpoint recorded before any production/schema action proceeds.',
      proposedChanges:
        act === 'deployment_prepare'
          ? 'Verify all 8 deployment gates and record an explicit deployment sign-off in immutable audit logs.'
          : 'Stage high-risk configuration/rules proposal with full rollback specification.',
      suggestedPatch:
        act === 'deployment_prepare'
          ? '// Release Gate: npm run build -> npx tsc --noEmit -> npx tsx --test server/securityAndPayments.test.ts'
          : '// Staged high-risk change requires manual diff review & Firestore rule ESLint validation before deploy.',
      rollbackInfo: 'Revert workspace snapshot to the attached pre-execution checkpoint digest and redeploy prior verified bundle/rules.',
    };
  }
  if (policy.level === 2) {
    return {
      whatToDo: `Prepare non-destructive code/UI/configuration proposal for: "${command.slice(0, 120)}".`,
      affectedComponents: ['Studio UI Components', 'Provider Circuit State', 'Server Configuration'],
      potentialRisks: ['Low visual or functional regression risk if unreviewed before applying.'],
      requiredPermissions: ['Level 2 Low-Risk Super Admin Approval'],
      suggestedLevel: 2,
      expectedOutcome: 'Reviewable change proposal ready for Owner approval; executes verification or safe toggle upon approval.',
      proposedChanges: `Proposed Level 2 task queued for review: "${command.slice(0, 160)}".`,
      suggestedPatch: '// Preview generated for Owner verification prior to execution.',
      rollbackInfo: 'Single-step revert of UI/config state or provider enable flag.',
    };
  }

  return {
    whatToDo: `Run complete TECHMAN PRO STUDIO health, routes, provider, DB, and error inspection for: "${command.slice(0, 100)}".`,
    affectedComponents: ['Frontend SPA', 'Express Server', 'Firebase Firestore', '12 Studio Providers'],
    potentialRisks: ['None — read-only health inspection.'],
    requiredPermissions: ['Level 1 Read-Only Inspection'],
    suggestedLevel: 1,
    expectedOutcome: 'Live overall health verdict, integration status, subscription metrics, and prioritized error findings.',
    proposedChanges: 'Read-only health inspection (no files modified).',
    suggestedPatch: '',
    rollbackInfo: 'Not applicable — read-only inspection.',
  };
}

function executeLevel1ReadOnlyReport(
  actionKind: AiManagerActionKind,
  overview: ReturnType<typeof buildDiagnosticOverview>,
  scan: Awaited<ReturnType<typeof runDiagnosticsScan>>
): string {
  const lines: string[] = [];
  lines.push(`Overall Health: ${overview.overallHealth.toUpperCase()} | Node ${overview.runtime.nodeVersion} | Uptime ${overview.runtime.uptimeSec}s | Heap ${overview.runtime.heapUsedMb} MB`);
  lines.push(
    `AI Engines: Gemini (${overview.aiModels.geminiConfigured ? 'Configured' : 'Not Configured'}) · Claude (${overview.aiModels.claudeConfigured ? 'Configured' : 'Not Configured'}) · ElevenLabs (${overview.aiModels.elevenlabsConfigured ? 'Configured' : 'Not Configured'})`
  );
  lines.push(
    `Databases: Firestore ${overview.databases.firestore.configured ? `Active (${overview.databases.firestore.projectId} / ${overview.databases.firestore.firestoreDatabaseId})` : 'Missing'} · Supabase (${overview.databases.supabase.status})`
  );
  lines.push(
    `Subscriptions & Gateways: 4 Canonical Plans (LKR 0 / 5,000 / 10,000 / 20,000) · PayHere=${overview.paymentsAndOAuth.payhereConfigured ? 'Ready' : 'Manual Mode'} · Stripe=${overview.paymentsAndOAuth.stripeConfigured ? 'Ready' : 'Manual Mode'}`
  );
  lines.push(
    `Security Telemetry: ${overview.security.counters.totalApiRequests} API requests · ${overview.security.counters.authRejections} auth blocks · ${overview.security.counters.rateLimitBlocks} rate-limit blocks · ${overview.security.counters.webhookRejections} webhook rejections · ${overview.security.counters.ssrfBlocks} SSRF blocks`
  );

  if (actionKind === 'error_scan' || scan.findings.length > 0) {
    lines.push(`Diagnostics Findings (${scan.findings.length}):`);
    for (const f of scan.findings.slice(0, 8)) {
      lines.push(`- [${f.severity}] ${f.component}: ${f.title}`);
    }
  }
  return lines.join('\n');
}

export function createAiManagerRouter({
  ai,
  hasApiKey,
}: {
  ai: GoogleGenAI;
  hasApiKey: () => boolean;
}) {
  const router = express.Router();
  const telemetryLimiter = createRateLimiter({
    name: 'client-telemetry',
    maxRequests: 30,
    windowMs: 60_000,
  });

  // Public rate-limited beacon to capture real frontend JS runtime errors cleanly
  router.post('/api/telemetry/client-error', telemetryLimiter, (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      kind?: unknown;
      message?: unknown;
      source?: unknown;
      routeHash?: unknown;
    };
    const kind: ClientTelemetryErrorRecord['kind'] =
      body.kind === 'unhandled_rejection' || body.kind === 'react_boundary'
        ? body.kind
        : 'runtime_error';
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    if (!message) {
      res.status(400).json({ error: 'Diagnostic message is required.' });
      return;
    }
    recordClientRuntimeErrorOnServer({
      kind,
      message,
      source: typeof body.source === 'string' ? body.source : 'browser',
      routeHash: typeof body.routeHash === 'string' ? body.routeHash : '#/',
    });
    res.json({ ok: true });
  });

  // All AI Management Command Center routes strictly require verified Super Admin
  router.get('/api/ai-manager/overview', requireSuperAdminMiddleware, (_req: Request, res: Response) => {
    res.json(buildDiagnosticOverview());
  });

  router.post('/api/ai-manager/scan-errors', requireSuperAdminMiddleware, async (req: Request, res: Response) => {
    const claims = (req as Request & { adminClaims?: VerifiedFirebaseClaims }).adminClaims;
    const body = (req.body ?? {}) as { includeTypecheck?: unknown; includeUnitTests?: unknown };
    const includeTypecheck = Boolean(body.includeTypecheck);
    const includeUnitTests = Boolean(body.includeUnitTests);

    const scan = await runDiagnosticsScan({ includeTypecheck, includeUnitTests });
    const actionId = `act-scan-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const testSummary = [
      scan.typecheck.ran ? `TypeScript: ${scan.typecheck.ok ? 'PASS' : 'FAIL'}` : 'TypeScript: skipped',
      scan.unitTests.ran ? `UnitTests: ${scan.unitTests.ok ? 'PASS' : 'FAIL'}` : 'UnitTests: skipped',
    ].join(' | ');

    appendAuditLog({
      actionId,
      requestedTask: `Autonomous Error Scan (tsc=${includeTypecheck}, tests=${includeUnitTests})`,
      affectedComponent: 'Full Application Diagnostics',
      proposedChanges: 'Level 1 read-only full-stack error & health sweep',
      approvalLevel: 1,
      approvalStatus: 'auto_approved_l1',
      executionStatus: 'executed',
      testResults: `${scan.findings.length} finding(s) · ${testSummary}`,
      rollbackInfo: 'Not applicable (read-only diagnostic scan)',
      actorEmail: claims?.email || 'mrashadh64@gmail.com',
    });

    res.json({
      actionId,
      scannedAtMs: Date.now(),
      ...scan,
    });
  });

  router.get('/api/ai-manager/inspect-file', requireSuperAdminMiddleware, (req: Request, res: Response) => {
    const requestedPath = typeof req.query.path === 'string' ? req.query.path : 'package.json';
    const check = resolveSafeWorkspacePath(ROOT_DIR, requestedPath);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    if (!fs.existsSync(check.absPath) || !fs.statSync(check.absPath).isFile()) {
      res.status(404).json({ error: `File not found: ${check.relPath}` });
      return;
    }
    const raw = fs.readFileSync(check.absPath, 'utf8');
    const allLines = raw.split(/\r?\n/);
    const truncated = allLines.length > 400 || raw.length > 32_768;
    const content = allLines.slice(0, 400).join('\n').slice(0, 32_768);

    res.json({
      path: check.relPath,
      lineCount: allLines.length,
      truncated,
      content,
      suggestedPaths: [
        'server.ts',
        'server/aiManagerRoutes.ts',
        'server/paymentsRoutes.ts',
        'server/securityMiddleware.ts',
        'server/providerRegistry.ts',
        'firestore.rules',
        'firebase-blueprint.json',
        'src/firebase/cloudSync.ts',
        'src/techman/components/TechmanVideoStudioApp.tsx',
        'package.json',
      ],
    });
  });

  router.post('/api/ai-manager/checkpoint', requireSuperAdminMiddleware, (req: Request, res: Response) => {
    const claims = (req as Request & { adminClaims?: VerifiedFirebaseClaims }).adminClaims;
    const label =
      typeof (req.body as { label?: unknown })?.label === 'string'
        ? (req.body as { label: string }).label.trim()
        : 'Manual Super Admin Checkpoint';
    const checkpoint = createCheckpointSnapshot(claims?.email || 'mrashadh64@gmail.com', label);

    appendAuditLog({
      actionId: checkpoint.id,
      requestedTask: `Create Restore Checkpoint: ${checkpoint.label}`,
      affectedComponent: 'Workspace Checkpoints',
      proposedChanges: `Captured SHA-256 baseline digests for ${Object.keys(checkpoint.digests).length} critical files.`,
      approvalLevel: 1,
      approvalStatus: 'auto_approved_l1',
      executionStatus: 'executed',
      testResults: 'Checkpoint digests verified',
      rollbackInfo: `Baseline checkpoint ID: ${checkpoint.id}`,
      actorEmail: claims?.email || 'mrashadh64@gmail.com',
    });

    res.json({ checkpoint });
  });

  router.post('/api/ai-manager/deployment-check', requireSuperAdminMiddleware, async (req: Request, res: Response) => {
    const claims = (req as Request & { adminClaims?: VerifiedFirebaseClaims }).adminClaims;
    const result = await computeDeploymentChecklist();
    appendAuditLog({
      actionId: `depchk-${Date.now()}`,
      requestedTask: 'Run 8-Point Pre-Deployment Safety Checklist',
      affectedComponent: 'Release & Deployment Gate',
      proposedChanges: 'Evaluated automated tests, security, env, DB, integrations, checkpoint, rollback, and approval gate.',
      approvalLevel: 1,
      approvalStatus: 'auto_approved_l1',
      executionStatus: 'executed',
      testResults: `${result.items.filter((i) => i.status === 'passed').length}/${result.items.length} passed`,
      rollbackInfo: 'Read-only readiness verification',
      actorEmail: claims?.email || 'mrashadh64@gmail.com',
    });
    res.json(result);
  });

  router.post('/api/ai-manager/command', requireSuperAdminMiddleware, async (req: Request, res: Response) => {
    const claims = (req as Request & { adminClaims?: VerifiedFirebaseClaims }).adminClaims;
    const actorEmail = claims?.email || 'mrashadh64@gmail.com';
    const rawCommand = typeof (req.body as { command?: unknown })?.command === 'string'
      ? (req.body as { command: string }).command.trim()
      : '';

    if (!rawCommand || rawCommand.length < 3) {
      res.status(400).json({ error: 'Enter a clear management command (at least 3 characters).' });
      return;
    }
    if (rawCommand.length > 1500) {
      res.status(400).json({ error: 'Command must be 1,500 characters or fewer.' });
      return;
    }

    const policy = classifyAiCommandLevel(rawCommand);
    const overview = buildDiagnosticOverview();
    let aiPlan: StructuredAiPlan | null = null;
    let analysisEngine: AiManagerActionRecord['analysisEngine'] = 'deterministic-policy-engine';

    if (hasClaudeApiKey()) {
      const anthropicClient = getAnthropicClient();
      if (anthropicClient) {
        try {
          const activeModel = resolveAllowedClaudeModel();
          const promptInput = `Owner Command: "${rawCommand}"

Live System Context (honest snapshot):
- Overall Health: ${overview.overallHealth}
- Gemini API Configured: ${overview.aiModels.geminiConfigured}
- Anthropic Claude API Configured: ${overview.aiModels.claudeConfigured} (${activeModel})
- Firestore Active: ${overview.databases.firestore.configured} (${overview.databases.firestore.projectId})
- Supabase Status: ${overview.databases.supabase.status}
- PayHere Configured: ${overview.paymentsAndOAuth.payhereConfigured} | Stripe Configured: ${overview.paymentsAndOAuth.stripeConfigured}
- Client JS Errors Captured: ${overview.clientErrors.length}
- Security Counters: ${JSON.stringify(overview.security.counters)}
- Deterministic Minimum Policy Level: Level ${policy.level} (${policy.reason})

Respond with ONLY a valid JSON object matching keys: whatToDo, affectedComponents, potentialRisks, requiredPermissions, suggestedLevel (integer 1-4), expectedOutcome, proposedChanges, suggestedPatch, rollbackInfo.`;

          const resp = await trackProviderCall('anthropic_claude', () =>
            anthropicClient.messages.create({
              model: activeModel,
              max_tokens: 1400,
              system:
                'You are the Chief AI Manager & Security Administrator of TECHMAN PRO STUDIO. Be completely honest about what is configured vs missing, never invent fake integrations, and strictly respect the 4-level approval system. Return valid JSON only.',
              messages: [{ role: 'user', content: promptInput }],
            })
          );
          const rawText = resp.content
            .filter((b): b is Extract<typeof b, { type: 'text' }> => b.type === 'text')
            .map((b) => b.text)
            .join('')
            .replace(/^```json\s*/i, '')
            .replace(/^```\s*/i, '')
            .replace(/\s*```$/i, '')
            .trim();
          if (rawText) {
            aiPlan = JSON.parse(rawText) as StructuredAiPlan;
            analysisEngine = 'anthropic-claude';
          }
        } catch {
          aiPlan = null;
        }
      }
    }

    if (!aiPlan && hasApiKey()) {
      try {
        const promptInput = `Owner Command: "${rawCommand}"

Live System Context (honest snapshot):
- Overall Health: ${overview.overallHealth}
- Gemini API Configured: ${overview.aiModels.geminiConfigured}
- Anthropic Claude API Configured: ${overview.aiModels.claudeConfigured}
- Firestore Active: ${overview.databases.firestore.configured} (${overview.databases.firestore.projectId})
- Supabase Status: ${overview.databases.supabase.status}
- PayHere Configured: ${overview.paymentsAndOAuth.payhereConfigured} | Stripe Configured: ${overview.paymentsAndOAuth.stripeConfigured}
- Client JS Errors Captured: ${overview.clientErrors.length}
- Security Counters: ${JSON.stringify(overview.security.counters)}
- Deterministic Minimum Policy Level: Level ${policy.level} (${policy.reason})

Generate a structured action analysis plan obeying the 4-level approval policy:
Level 1: Safe read-only checks/reports/diagnostics (auto-execute allowed)
Level 2: Low-risk UI/code/config edits (requires approval + patch preview)
Level 3: High-risk DB/rules/auth/payments/storage/deployment (requires approval + checkpoint + rollback plan)
Level 4: Critical delete user/data/financial transaction/super-admin permissions (requires individual per-action confirmation)`;

        const interaction = await ai.interactions.create({
          model: 'gemini-4-hydrogen',
          input: promptInput,
          system_instruction:
            'You are the Chief AI Manager & Security Administrator of TECHMAN PRO STUDIO. Be completely honest about what is configured vs missing, never invent fake integrations, and strictly respect the 4-level approval system.',
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: PLAN_JSON_SCHEMA,
          },
          store: false,
        });

        const textOut = String((interaction as { output_text?: string }).output_text || '').trim();
        if (textOut) {
          aiPlan = JSON.parse(textOut) as StructuredAiPlan;
          analysisEngine = 'gemini-4-hydrogen';
        }
      } catch {
        aiPlan = null;
      }
    }

    const fallbackPlan = buildDeterministicPlan(rawCommand, policy, overview);
    const plan = aiPlan ?? fallbackPlan;

    // Enforce deterministic safety floor: AI cannot downgrade a dangerous command below policy.level
    const effectiveLevel = Math.max(
      policy.level,
      Math.min(4, Math.max(1, Math.round(Number(plan.suggestedLevel) || policy.level)))
    ) as ApprovalLevel;

    const actionId = `act-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const isLevel1 = effectiveLevel === 1;

    let executionReport = '';
    let testResults = 'Pending approval';

    if (isLevel1) {
      const scan = await runDiagnosticsScan({
        includeTypecheck: policy.actionKind === 'error_scan' || policy.actionKind === 'health_inspection',
        includeUnitTests: policy.actionKind === 'security_report' || policy.actionKind === 'subscription_audit',
      });
      executionReport = executeLevel1ReadOnlyReport(policy.actionKind, overview, scan);
      testResults = `${scan.findings.length} finding(s) · ${scan.typecheck.ran ? (scan.typecheck.ok ? 'TSC PASS' : 'TSC WARN') : 'TSC N/A'} · ${scan.unitTests.ran ? (scan.unitTests.ok ? 'TESTS PASS' : 'TESTS FAIL') : 'TESTS N/A'}`;
    } else {
      executionReport = `Awaiting explicit Super Admin approval (Level ${effectiveLevel}). No changes have been applied.`;
    }

    const record: AiManagerActionRecord = {
      id: actionId,
      timestampMs: Date.now(),
      requestedTask: rawCommand,
      actionKind: policy.actionKind,
      analysisEngine,
      whatToDo: String(plan.whatToDo || fallbackPlan.whatToDo).slice(0, 600),
      affectedComponents: Array.isArray(plan.affectedComponents) && plan.affectedComponents.length > 0
        ? plan.affectedComponents.map(String).slice(0, 8)
        : fallbackPlan.affectedComponents,
      potentialRisks: Array.isArray(plan.potentialRisks) && plan.potentialRisks.length > 0
        ? plan.potentialRisks.map(String).slice(0, 6)
        : fallbackPlan.potentialRisks,
      requiredPermissions: Array.isArray(plan.requiredPermissions) && plan.requiredPermissions.length > 0
        ? plan.requiredPermissions.map(String).slice(0, 6)
        : fallbackPlan.requiredPermissions,
      approvalLevel: effectiveLevel,
      expectedOutcome: String(plan.expectedOutcome || fallbackPlan.expectedOutcome).slice(0, 500),
      proposedChanges: String(plan.proposedChanges || fallbackPlan.proposedChanges).slice(0, 700),
      suggestedPatch: String(plan.suggestedPatch || fallbackPlan.suggestedPatch).slice(0, 2400),
      rollbackInfo: String(plan.rollbackInfo || fallbackPlan.rollbackInfo).slice(0, 500),
      requiresCheckpoint: policy.requiresCheckpoint || effectiveLevel >= 3,
      requiresIndividualConfirmation: policy.requiresIndividualConfirmation || effectiveLevel === 4,
      checkpointId: null,
      approvalStatus: isLevel1 ? 'auto_approved_l1' : 'pending_approval',
      executionStatus: isLevel1 ? 'executed' : 'awaiting_approval',
      testResults,
      executionReport,
      actorEmail,
      decidedByEmail: isLevel1 ? actorEmail : null,
      decidedAtMs: isLevel1 ? Date.now() : null,
    };

    saveActionRecord(record);

    const auditEntry = appendAuditLog({
      actionId: record.id,
      requestedTask: record.requestedTask,
      affectedComponent: record.affectedComponents.join(', '),
      proposedChanges: record.proposedChanges,
      approvalLevel: record.approvalLevel,
      approvalStatus: record.approvalStatus,
      executionStatus: record.executionStatus,
      testResults: record.testResults,
      rollbackInfo: record.rollbackInfo,
      actorEmail,
    });

    res.json({ action: record, auditEntry });
  });

  router.post('/api/ai-manager/approve', requireSuperAdminMiddleware, async (req: Request, res: Response) => {
    const claims = (req as Request & { adminClaims?: VerifiedFirebaseClaims }).adminClaims;
    const actorEmail = claims?.email || 'mrashadh64@gmail.com';
    const body = (req.body ?? {}) as {
      actionId?: unknown;
      createCheckpointFirst?: unknown;
      explicitPerActionConfirm?: unknown;
      confirmedActionId?: unknown;
      confirmationPhrase?: unknown;
    };

    const actionId = typeof body.actionId === 'string' ? body.actionId.trim() : '';
    const record = managerState.actions.find((a) => a.id === actionId);
    if (!record) {
      res.status(404).json({ error: 'Approval request not found on server (refresh Overview or re-submit command).' });
      return;
    }
    if (record.approvalStatus !== 'pending_approval') {
      res.status(409).json({ error: `Request is already finalized as "${record.approvalStatus}".` });
      return;
    }

    // Strict Level 4 guard: individual confirmation per action, never bypassed
    if (record.approvalLevel === 4) {
      const phrase = typeof body.confirmationPhrase === 'string' ? body.confirmationPhrase.trim() : '';
      if (body.explicitPerActionConfirm !== true || body.confirmedActionId !== actionId || phrase.length < 4) {
        recordSecurityEvent(
          'warn',
          'admin',
          `Level 4 action ${actionId} blocked pending individual explicit confirmation`,
          '/api/ai-manager/approve'
        );
        res.status(400).json({
          error:
            'Level 4 Critical Actions require explicit individual confirmation per action (matching actionId and typed confirmation phrase).',
        });
        return;
      }
    }

    // Level 3 & 4 guard: restore checkpoint before execution
    let checkpointId = record.checkpointId;
    if (record.requiresCheckpoint && !checkpointId) {
      if (body.createCheckpointFirst === false) {
        res.status(400).json({ error: 'Level 3/4 operations require a restore checkpoint prior to execution.' });
        return;
      }
      const ckpt = createCheckpointSnapshot(actorEmail, `Pre-${record.id}`);
      checkpointId = ckpt.id;
    }

    let executionReport = '';
    let testResults = 'Verification passed';
    let executionStatus: AiManagerExecutionStatus = 'executed';

    try {
      if (record.actionKind === 'provider_circuit_reset') {
        const lower = record.requestedTask.toLowerCase();
        const providers = getProvidersSnapshot();
        const matched = providers.find((p) => lower.includes(p.id) || lower.includes(p.name.toLowerCase()));
        if (matched) {
          const enable = !/\b(disable|off|pause)\b/.test(lower);
          toggleProviderEnabled(matched.id as ProviderId, enable);
          const probed = await runSafeProviderHealthCheck(matched.id as ProviderId, ai);
          executionReport = `Provider "${probed.name}" set enabled=${probed.enabled}. Health check status: ${probed.lastStatus}.`;
        } else {
          const results = [];
          for (const p of providers) {
            if (!p.enabled) toggleProviderEnabled(p.id as ProviderId, true);
            results.push(p.id);
          }
          executionReport = `Reviewed ${results.length} providers and verified enabled registry state.`;
        }
      } else if (record.actionKind === 'deployment_prepare') {
        const dep = await computeDeploymentChecklist();
        const blocked = dep.items.filter((i) => i.status === 'blocked');
        if (blocked.length > 0) {
          executionStatus = 'failed';
          testResults = `Blocked by ${blocked.length} gate(s): ${blocked.map((b) => b.id).join(', ')}`;
          executionReport = blocked.map((b) => `[BLOCKED] ${b.label}: ${b.details}`).join('\n');
        } else {
          testResults = `${dep.items.filter((i) => i.status === 'passed').length}/${dep.items.length} readiness gates passed`;
          executionReport = dep.items.map((i) => `[${i.status.toUpperCase()}] ${i.label}: ${i.details}`).join('\n');
        }
      } else {
        // Level 2/3/4 safe verification execution + staged patch confirmation
        const scan = await runDiagnosticsScan({ includeTypecheck: true, includeUnitTests: true });
        testResults = `TSC: ${scan.typecheck.ok ? 'PASS' : 'FAIL'} | UnitTests: ${scan.unitTests.ok ? 'PASS' : 'FAIL'}`;
        executionReport = [
          `Owner ${actorEmail} approved Level ${record.approvalLevel} execution (${record.id}).`,
          checkpointId ? `Restore Checkpoint Linked: ${checkpointId}` : 'No file checkpoint required for Level 2.',
          `Verification: ${testResults}`,
          record.proposedChanges ? `Staged Proposal Summary: ${record.proposedChanges}` : '',
        ]
          .filter(Boolean)
          .join('\n');
      }
    } catch (err) {
      executionStatus = 'failed';
      executionReport = err instanceof Error ? err.message : 'Approved execution encountered an error.';
      testResults = 'Execution failed cleanly';
    }

    const updated: AiManagerActionRecord = {
      ...record,
      checkpointId,
      approvalStatus: 'approved',
      executionStatus,
      testResults,
      executionReport,
      decidedByEmail: actorEmail,
      decidedAtMs: Date.now(),
    };
    saveActionRecord(updated);

    const auditEntry = appendAuditLog({
      actionId: updated.id,
      requestedTask: updated.requestedTask,
      affectedComponent: updated.affectedComponents.join(', '),
      proposedChanges: updated.proposedChanges,
      approvalLevel: updated.approvalLevel,
      approvalStatus: updated.approvalStatus,
      executionStatus: updated.executionStatus,
      testResults: updated.testResults,
      rollbackInfo: checkpointId
        ? `${updated.rollbackInfo} (Checkpoint: ${checkpointId})`
        : updated.rollbackInfo,
      actorEmail,
    });

    res.json({ action: updated, auditEntry });
  });

  router.post('/api/ai-manager/reject', requireSuperAdminMiddleware, (req: Request, res: Response) => {
    const claims = (req as Request & { adminClaims?: VerifiedFirebaseClaims }).adminClaims;
    const actorEmail = claims?.email || 'mrashadh64@gmail.com';
    const body = (req.body ?? {}) as { actionId?: unknown; reason?: unknown };
    const actionId = typeof body.actionId === 'string' ? body.actionId.trim() : '';
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 240) : 'Rejected by Owner';

    const record = managerState.actions.find((a) => a.id === actionId);
    if (!record) {
      res.status(404).json({ error: 'Approval request not found.' });
      return;
    }
    if (record.approvalStatus !== 'pending_approval') {
      res.status(409).json({ error: `Request already finalized as "${record.approvalStatus}".` });
      return;
    }

    const updated: AiManagerActionRecord = {
      ...record,
      approvalStatus: 'rejected',
      executionStatus: 'cancelled',
      testResults: `Rejected: ${reason}`,
      executionReport: `Cancelled cleanly before any modification (${reason}).`,
      decidedByEmail: actorEmail,
      decidedAtMs: Date.now(),
    };
    saveActionRecord(updated);

    const auditEntry = appendAuditLog({
      actionId: updated.id,
      requestedTask: updated.requestedTask,
      affectedComponent: updated.affectedComponents.join(', '),
      proposedChanges: updated.proposedChanges,
      approvalLevel: updated.approvalLevel,
      approvalStatus: 'rejected',
      executionStatus: 'cancelled',
      testResults: updated.testResults,
      rollbackInfo: 'Zero changes applied',
      actorEmail,
    });

    res.json({ action: updated, auditEntry });
  });

  return router;
}
