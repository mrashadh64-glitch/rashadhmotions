import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Code2,
  Database,
  Download,
  FileText,
  History,
  Lock,
  RefreshCw,
  Rocket,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  XCircle,
} from 'lucide-react';
import { useFirebaseAuth } from '../../firebase/FirebaseContext';
import {
  loadAiManagerAuditLogsFromCloud,
  loadAllPaymentsForAdmin,
  loadAllUsersForAdmin,
  recordAiManagerAuditLogToCloud,
  recordAiManagerCheckpointToCloud,
  saveAiManagerRequestToCloud,
  SUPER_ADMIN_EMAIL,
  type CloudAiManagerAuditLogPayload,
  type SubscriptionPaymentRecord,
  type UserWorkspaceProfile,
} from '../../firebase/cloudSync';
import {
  clearClientTelemetryErrors,
  getClientTelemetryErrors,
  type ClientRuntimeErrorEntry,
} from '../clientTelemetry';
import { downloadTextFile, estimateWorkspaceStorageStats } from '../storage';
import type { GenerationJobRecord, MediaAssetItem, StudioProject } from '../types';

interface AiManagerViewProps {
  projects: StudioProject[];
  media: MediaAssetItem[];
  jobs: GenerationJobRecord[];
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

type ManagerTab =
  | 'command'
  | 'errors'
  | 'approvals'
  | 'integrations'
  | 'deployment'
  | 'audit';

type ApprovalLevel = 1 | 2 | 3 | 4;

interface DiagnosticFinding {
  id: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  component: string;
  title: string;
  details: string;
  suggestedFix: string;
}

interface AiManagerAction {
  id: string;
  timestampMs: number;
  requestedTask: string;
  actionKind: string;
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
  approvalStatus: 'auto_approved_l1' | 'pending_approval' | 'approved' | 'rejected';
  executionStatus: 'awaiting_approval' | 'executed' | 'failed' | 'cancelled';
  testResults: string;
  executionReport: string;
  actorEmail: string;
  decidedByEmail: string | null;
  decidedAtMs: number | null;
}

interface AiManagerCheckpoint {
  id: string;
  createdAtMs: number;
  actorEmail: string;
  label: string;
  digests: Record<string, string>;
}

interface AiManagerAuditLog {
  id: string;
  actionId: string;
  timestampMs: number;
  requestedTask: string;
  affectedComponent: string;
  proposedChanges: string;
  approvalLevel: ApprovalLevel;
  approvalStatus: 'auto_approved_l1' | 'pending_approval' | 'approved' | 'rejected';
  executionStatus: 'awaiting_approval' | 'executed' | 'failed' | 'cancelled';
  testResults: string;
  rollbackInfo: string;
  actorEmail: string;
}

interface OverviewPayload {
  overallHealth: 'healthy' | 'attention_required' | 'degraded';
  runtime: {
    nodeVersion: string;
    uptimeSec: number;
    rssMb: number;
    heapUsedMb: number;
    distBuilt: boolean;
    ffmpegAvailable: boolean;
  };
  aiModels: {
    geminiConfigured: boolean;
    geminiPrimaryModel: string;
    claudeConfigured: boolean;
    claudeModel: string;
    elevenlabsConfigured: boolean;
    providers: Array<{
      id: string;
      name: string;
      vendor: string;
      model: string;
      category: string;
      enabled: boolean;
      configured: boolean;
      lastStatus: string;
      totalRequests: number;
      errorCount: number;
      avgLatencyMs: number;
      estimatedCostUsd: number;
      lastError: string | null;
    }>;
  };
  databases: {
    firestore: {
      configured: boolean;
      projectId: string;
      firestoreDatabaseId: string;
      rulesPresent: boolean;
      blueprintPresent: boolean;
    };
    supabase: {
      configured: boolean;
      status: string;
      note: string;
    };
  };
  paymentsAndOAuth: {
    payhereConfigured: boolean;
    payhereSandbox: boolean;
    stripeConfigured: boolean;
    instagramConfigured: boolean;
    whatsappConfigured: boolean;
    githubConfigured: boolean;
    canonicalPlansCount: number;
    currenciesSupported: string[];
  };
  security: {
    uptimeSec: number;
    counters: {
      totalApiRequests: number;
      rateLimitBlocks: number;
      authRejections: number;
      webhookRejections: number;
      ssrfBlocks: number;
      upstreamErrors: number;
    };
    headersActive: string[];
  };
  clientErrors: ClientRuntimeErrorEntry[];
  recentActions: AiManagerAction[];
  pendingApprovals: AiManagerAction[];
  checkpoints: AiManagerCheckpoint[];
  auditLogs: AiManagerAuditLog[];
}

interface DeploymentChecklistResult {
  readyForApproval: boolean;
  items: Array<{
    id: string;
    label: string;
    status: 'passed' | 'warning' | 'blocked';
    details: string;
  }>;
}

const PRESET_COMMANDS = [
  'Check my website',
  'Find all application errors',
  'Check all API connections',
  'Review database security',
  'Check subscription functionality',
  'Generate a security report',
  'Prepare a new deployment',
];

const LEVEL_POLICY_GUIDE: Array<{ level: ApprovalLevel; label: string; scope: string }> = [
  {
    level: 1,
    label: 'Level 1 · Safe Read-Only',
    scope: 'Inspect website, read logs, analyze errors, check API/DB status, generate reports. Auto-executes safely.',
  },
  {
    level: 2,
    label: 'Level 2 · Low-Risk Changes',
    scope: 'UI adjustments, non-destructive code corrections, docs. Generates patch preview & awaits Owner approval.',
  },
  {
    level: 3,
    label: 'Level 3 · High-Risk Changes',
    scope: 'DB schema/rules, auth, payments, storage permissions, production deploy. Requires approval + checkpoint + rollback.',
  },
  {
    level: 4,
    label: 'Level 4 · Critical Actions',
    scope: 'Deleting user data/accounts/projects, financial transactions, Super Admin permissions. Individual confirmation per action.',
  },
];

function levelTextClass(level: ApprovalLevel): string {
  if (level === 4) return 'text-[#3B82F6]';
  if (level === 3) return 'text-amber-400';
  if (level === 2) return 'text-sky-400';
  return 'text-emerald-400';
}

function severityTextClass(sev: DiagnosticFinding['severity']): string {
  if (sev === 'CRITICAL') return 'text-[#3B82F6]';
  if (sev === 'HIGH') return 'text-amber-400';
  if (sev === 'MEDIUM') return 'text-sky-300';
  return 'text-white/60';
}

function csvCell(v: unknown): string {
  return `"${String(v ?? '').replace(/"/g, '""')}"`;
}

export function AiManagerView({
  projects,
  media,
  jobs,
  onNotify,
}: AiManagerViewProps) {
  const { user, effectiveRole, signInWithGoogle } = useFirebaseAuth();
  const isSuperAdmin = effectiveRole === 'super_admin';

  const [activeTab, setActiveTab] = useState<ManagerTab>('command');
  const [overview, setOverview] = useState<OverviewPayload | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [commandInput, setCommandInput] = useState('');
  const [runningCommand, setRunningCommand] = useState(false);
  const [latestAction, setLatestAction] = useState<AiManagerAction | null>(null);

  const [findings, setFindings] = useState<DiagnosticFinding[]>([]);
  const [scanMeta, setScanMeta] = useState<{
    scannedAtMs: number;
    typecheck: { ran: boolean; ok: boolean; output: string };
    unitTests: { ran: boolean; ok: boolean; output: string };
  } | null>(null);
  const [scanningErrors, setScanningErrors] = useState(false);
  const [scanIncludeTsc, setScanIncludeTsc] = useState(true);
  const [scanIncludeTests, setScanIncludeTests] = useState(true);

  const [inspectPath, setInspectPath] = useState('server/aiManagerRoutes.ts');
  const [inspectResult, setInspectResult] = useState<{
    path: string;
    lineCount: number;
    truncated: boolean;
    content: string;
    suggestedPaths: string[];
  } | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  const [deploymentChecklist, setDeploymentChecklist] = useState<DeploymentChecklistResult | null>(null);
  const [runningDeployCheck, setRunningDeployCheck] = useState(false);

  const [usersList, setUsersList] = useState<UserWorkspaceProfile[]>([]);
  const [paymentsList, setPaymentsList] = useState<SubscriptionPaymentRecord[]>([]);
  const [cloudAuditLogs, setCloudAuditLogs] = useState<CloudAiManagerAuditLogPayload[]>([]);
  const [localStorageStats, setLocalStorageStats] = useState({
    localStorageBytes: 0,
    indexedDbCount: 0,
    indexedDbBytes: 0,
  });

  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [level4Checks, setLevel4Checks] = useState<Record<string, { checked: boolean; phrase: string }>>({});
  const [auditSearch, setAuditSearch] = useState('');
  const [localClientErrors, setLocalClientErrors] = useState<ClientRuntimeErrorEntry[]>(() =>
    getClientTelemetryErrors()
  );

  const getAuthHeaders = async () => {
    if (!user) throw new Error('Sign in as Owner before calling AI Manager.');
    const token = await user.getIdToken();
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };
  };

  const syncAuditAndActionToFirestore = async (
    action?: AiManagerAction | null,
    audit?: AiManagerAuditLog | null
  ) => {
    if (!isSuperAdmin || !user) return;
    try {
      if (action) {
        await saveAiManagerRequestToCloud({
          actionId: action.id,
          requestedTask: action.requestedTask,
          actionKind: action.actionKind,
          analysisEngine: action.analysisEngine,
          whatToDo: action.whatToDo,
          affectedComponent: action.affectedComponents.join(', '),
          potentialRisks: action.potentialRisks.join(' | '),
          requiredPermissions: action.requiredPermissions.join(', '),
          approvalLevel: action.approvalLevel,
          expectedOutcome: action.expectedOutcome,
          proposedChanges: action.proposedChanges,
          suggestedPatch: action.suggestedPatch,
          rollbackInfo: action.rollbackInfo,
          checkpointId: action.checkpointId || '',
          approvalStatus: action.approvalStatus,
          executionStatus: action.executionStatus,
          testResults: action.testResults,
          executionReport: action.executionReport,
          actorEmail: action.actorEmail,
          decidedByEmail: action.decidedByEmail || '',
        });
      }
      if (audit) {
        await recordAiManagerAuditLogToCloud({
          id: audit.id,
          actionId: audit.actionId,
          requestedTask: audit.requestedTask,
          affectedComponent: audit.affectedComponent,
          proposedChanges: audit.proposedChanges,
          approvalLevel: audit.approvalLevel,
          approvalStatus: audit.approvalStatus,
          executionStatus: audit.executionStatus,
          testResults: audit.testResults,
          rollbackInfo: audit.rollbackInfo,
          actorEmail: audit.actorEmail,
        });
      }
    } catch {
      // Server remains authoritative even if Firestore write fails cleanly
    }
  };

  const refreshAll = async () => {
    if (!isSuperAdmin || !user) return;
    setLoadingOverview(true);
    setLoadError(null);
    setLocalClientErrors(getClientTelemetryErrors());
    try {
      const headers = await getAuthHeaders();
      const [ovRes, usersRes, paysRes, cloudAudRes, diskStats] = await Promise.allSettled([
        fetch('/api/ai-manager/overview', { headers }),
        loadAllUsersForAdmin(),
        loadAllPaymentsForAdmin(),
        loadAiManagerAuditLogsFromCloud(),
        estimateWorkspaceStorageStats(),
      ]);

      if (ovRes.status === 'fulfilled' && ovRes.value.ok) {
        const data = (await ovRes.value.json()) as OverviewPayload;
        setOverview(data);
        if (!latestAction && data.recentActions.length > 0) {
          setLatestAction(data.recentActions[0]);
        }
      } else {
        setLoadError('Unable to fetch AI Manager overview from server. Confirm Super Admin sign-in.');
      }

      if (usersRes.status === 'fulfilled') setUsersList(usersRes.value);
      if (paysRes.status === 'fulfilled') setPaymentsList(paysRes.value);
      if (cloudAudRes.status === 'fulfilled') setCloudAuditLogs(cloudAudRes.value);
      if (diskStats.status === 'fulfilled') setLocalStorageStats(diskStats.value);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load AI Manager telemetry.');
    } finally {
      setLoadingOverview(false);
    }
  };

  useEffect(() => {
    if (isSuperAdmin && user) {
      void refreshAll();
    }
  }, [isSuperAdmin, user?.uid]);

  const handleRunCommand = async (cmdText?: string) => {
    const command = (cmdText ?? commandInput).trim();
    if (!command || runningCommand) return;
    setRunningCommand(true);
    try {
      const headers = await getAuthHeaders();
      const resp = await fetch('/api/ai-manager/command', {
        method: 'POST',
        headers,
        body: JSON.stringify({ command }),
      });
      const data = (await resp.json()) as {
        action?: AiManagerAction;
        auditEntry?: AiManagerAuditLog;
        error?: string;
      };
      if (!resp.ok || !data.action) {
        throw new Error(data.error || 'Command failed cleanly.');
      }
      setLatestAction(data.action);
      if (!cmdText) setCommandInput('');
      await syncAuditAndActionToFirestore(data.action, data.auditEntry);
      await refreshAll();
      if (data.action.approvalLevel > 1) {
        onNotify(
          `Level ${data.action.approvalLevel} proposal staged cleanly. Explicit Owner approval required before execution.`
        );
      } else {
        onNotify(`Level 1 inspection completed (${data.action.analysisEngine}).`);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'AI Manager command failed.', 'error');
    } finally {
      setRunningCommand(false);
    }
  };

  const handleScanErrors = async () => {
    setScanningErrors(true);
    try {
      const headers = await getAuthHeaders();
      const resp = await fetch('/api/ai-manager/scan-errors', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          includeTypecheck: scanIncludeTsc,
          includeUnitTests: scanIncludeTests,
        }),
      });
      const data = (await resp.json()) as {
        findings?: DiagnosticFinding[];
        scannedAtMs?: number;
        typecheck?: { ran: boolean; ok: boolean; output: string };
        unitTests?: { ran: boolean; ok: boolean; output: string };
        error?: string;
      };
      if (!resp.ok) throw new Error(data.error || 'Diagnostic error scan failed.');
      setFindings(data.findings ?? []);
      if (data.typecheck && data.unitTests) {
        setScanMeta({
          scannedAtMs: data.scannedAtMs || Date.now(),
          typecheck: data.typecheck,
          unitTests: data.unitTests,
        });
      }
      await refreshAll();
      onNotify(`Diagnostic scan finished: ${(data.findings ?? []).length} finding(s) classified.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error scan failed.', 'error');
    } finally {
      setScanningErrors(false);
    }
  };

  const handleInspectFile = async (pathOverride?: string) => {
    const target = (pathOverride ?? inspectPath).trim();
    if (!target) return;
    setInspectLoading(true);
    try {
      const headers = await getAuthHeaders();
      const resp = await fetch(
        `/api/ai-manager/inspect-file?path=${encodeURIComponent(target)}`,
        { headers }
      );
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Unable to inspect workspace file.');
      setInspectPath(data.path);
      setInspectResult(data);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'File inspection blocked.', 'error');
    } finally {
      setInspectLoading(false);
    }
  };

  const handleCreateCheckpoint = async (label?: string) => {
    try {
      const headers = await getAuthHeaders();
      const resp = await fetch('/api/ai-manager/checkpoint', {
        method: 'POST',
        headers,
        body: JSON.stringify({ label: label || 'Owner Pre-Change Checkpoint' }),
      });
      const data = (await resp.json()) as {
        checkpoint?: AiManagerCheckpoint;
        error?: string;
      };
      if (!resp.ok || !data.checkpoint) throw new Error(data.error || 'Checkpoint creation failed.');
      await recordAiManagerCheckpointToCloud({
        checkpointId: data.checkpoint.id,
        label: data.checkpoint.label,
        actorEmail: data.checkpoint.actorEmail,
        digestsSummary: JSON.stringify(data.checkpoint.digests),
      }).catch(() => {});
      await refreshAll();
      onNotify(`Restore checkpoint ${data.checkpoint.id} saved cleanly.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create checkpoint.', 'error');
    }
  };

  const handleApproveAction = async (action: AiManagerAction) => {
    setBusyActionId(action.id);
    try {
      const l4 = level4Checks[action.id];
      if (action.approvalLevel === 4) {
        if (!l4?.checked || l4.phrase.trim() !== `CONFIRM-${action.id}`) {
          onNotify(
            `Level 4 requires checking the confirmation box and typing CONFIRM-${action.id} exactly.`,
            'error'
          );
          return;
        }
      }

      const headers = await getAuthHeaders();
      const resp = await fetch('/api/ai-manager/approve', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          actionId: action.id,
          createCheckpointFirst: true,
          explicitPerActionConfirm: action.approvalLevel === 4 ? Boolean(l4?.checked) : false,
          confirmedActionId: action.approvalLevel === 4 ? action.id : '',
          confirmationPhrase: action.approvalLevel === 4 ? l4?.phrase.trim() || '' : '',
        }),
      });
      const data = (await resp.json()) as {
        action?: AiManagerAction;
        auditEntry?: AiManagerAuditLog;
        error?: string;
      };
      if (!resp.ok || !data.action) {
        throw new Error(data.error || 'Approval execution rejected.');
      }
      setLatestAction(data.action);
      await syncAuditAndActionToFirestore(data.action, data.auditEntry);
      await refreshAll();
      onNotify(`Approved & logged ${data.action.id} (${data.action.executionStatus}).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to approve action.', 'error');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleRejectAction = async (action: AiManagerAction) => {
    setBusyActionId(action.id);
    try {
      const headers = await getAuthHeaders();
      const resp = await fetch('/api/ai-manager/reject', {
        method: 'POST',
        headers,
        body: JSON.stringify({ actionId: action.id, reason: 'Rejected by Super Admin' }),
      });
      const data = (await resp.json()) as {
        action?: AiManagerAction;
        auditEntry?: AiManagerAuditLog;
        error?: string;
      };
      if (!resp.ok || !data.action) throw new Error(data.error || 'Reject action failed.');
      setLatestAction(data.action);
      await syncAuditAndActionToFirestore(data.action, data.auditEntry);
      await refreshAll();
      onNotify(`Rejected request ${data.action.id}. Zero changes applied.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Reject failed.', 'error');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleRunDeploymentCheck = async () => {
    setRunningDeployCheck(true);
    try {
      const headers = await getAuthHeaders();
      const resp = await fetch('/api/ai-manager/deployment-check', {
        method: 'POST',
        headers,
      });
      const data = (await resp.json()) as DeploymentChecklistResult & { error?: string };
      if (!resp.ok) throw new Error(data.error || 'Deployment readiness check failed.');
      setDeploymentChecklist(data);
      await refreshAll();
      onNotify('Completed 8-point Pre-Deployment Safety Checklist.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Deployment check failed.', 'error');
    } finally {
      setRunningDeployCheck(false);
    }
  };

  const mergedAuditLogs = useMemo(() => {
    const byId = new Map<string, AiManagerAuditLog>();
    for (const row of overview?.auditLogs ?? []) {
      byId.set(row.id, row);
    }
    for (const cloudRow of cloudAuditLogs) {
      if (!byId.has(cloudRow.id)) {
        byId.set(cloudRow.id, {
          id: cloudRow.id,
          actionId: cloudRow.actionId,
          timestampMs: cloudRow.createdAtMs || Date.now(),
          requestedTask: cloudRow.requestedTask,
          affectedComponent: cloudRow.affectedComponent,
          proposedChanges: cloudRow.proposedChanges,
          approvalLevel: cloudRow.approvalLevel,
          approvalStatus: cloudRow.approvalStatus,
          executionStatus: cloudRow.executionStatus,
          testResults: cloudRow.testResults,
          rollbackInfo: cloudRow.rollbackInfo,
          actorEmail: cloudRow.actorEmail,
        });
      }
    }
    const q = auditSearch.trim().toLowerCase();
    return Array.from(byId.values())
      .sort((a, b) => b.timestampMs - a.timestampMs)
      .filter((item) => {
        if (!q) return true;
        return (
          item.requestedTask.toLowerCase().includes(q) ||
          item.affectedComponent.toLowerCase().includes(q) ||
          item.actionId.toLowerCase().includes(q) ||
          item.approvalStatus.toLowerCase().includes(q)
        );
      });
  }, [overview?.auditLogs, cloudAuditLogs, auditSearch]);

  const paidSubscribersCount = useMemo(
    () =>
      usersList.filter(
        (u) => u.subscriptionStatus === 'active' && u.role !== 'super_admin' && u.planTier !== 'free'
      ).length,
    [usersList]
  );

  const pendingPaymentsCount = useMemo(
    () => paymentsList.filter((p) => p.status === 'pending_verification').length,
    [paymentsList]
  );

  const combinedClientErrors = useMemo(() => {
    const map = new Map<string, ClientRuntimeErrorEntry>();
    for (const c of localClientErrors) map.set(c.id, c);
    for (const s of overview?.clientErrors ?? []) map.set(s.id, s);
    return Array.from(map.values()).sort((a, b) => b.timestampMs - a.timestampMs);
  }, [localClientErrors, overview?.clientErrors]);

  if (!user || !isSuperAdmin) {
    return (
      <div className="mx-auto max-w-2xl rounded-xl border border-white/10 bg-[#17181C] p-6 sm:p-8 space-y-4">
        <div className="flex items-center gap-3">
          <Lock className="h-5 w-5 text-[#3B82F6]" />
          <h1 className="text-xl font-bold text-white">AI Management Command Center</h1>
        </div>
        <p className="text-sm text-white/70">
          This autonomous system management console is strictly restricted to the verified TECHMAN PRO STUDIO Owner ({SUPER_ADMIN_EMAIL}). No non-admin user can inspect logs, execute system commands, or view pending approvals.
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-2">
          {!user ? (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB] cursor-pointer"
            >
              Sign In as Owner ({SUPER_ADMIN_EMAIL})
            </button>
          ) : (
            <p className="text-xs font-mono text-white/55">
              Signed in as {user.email} · Super Admin verification required.
            </p>
          )}
        </div>
      </div>
    );
  }

  const activeApisCount =
    overview?.aiModels.providers.filter((p) => p.configured && p.enabled).length ?? 0;
  const totalApisCount = overview?.aiModels.providers.length ?? 12;
  const pendingCount = overview?.pendingApprovals.length ?? 0;

  return (
    <div className="space-y-6" data-testid="ai-manager-command-center">
      {/* Command Center Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <Bot className="h-5 w-5 text-[#3B82F6]" />
            <h1 className="text-xl font-bold tracking-tight text-white">
              AI Management Command Center
            </h1>
          </div>
          <p className="text-xs text-white/55">
            TECHMAN PRO STUDIO · Owner {SUPER_ADMIN_EMAIL} · 4-Level Approval Governance Active
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCreateCheckpoint('Manual Command Center Checkpoint')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-white hover:bg-white/10 cursor-pointer whitespace-nowrap"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            <span>Create Checkpoint</span>
          </button>
          <button
            type="button"
            onClick={() => void refreshAll()}
            disabled={loadingOverview}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2563EB] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingOverview ? 'animate-spin' : ''}`} />
            <span>Refresh Telemetry</span>
          </button>
        </div>
      </div>

      {loadError && (
        <div className="rounded-lg border border-red-500/35 bg-red-950/30 px-4 py-3 text-xs text-red-200">
          {loadError}
        </div>
      )}

      {/* High-Density KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-lg border border-white/10 bg-[#17181C] p-3.5 space-y-1">
          <p className="text-[11px] uppercase tracking-wider text-white/50">App Health</p>
          <p
            className={`text-sm font-bold uppercase tabular-nums ${
              overview?.overallHealth === 'healthy'
                ? 'text-emerald-400'
                : overview?.overallHealth === 'attention_required'
                  ? 'text-amber-400'
                  : 'text-[#3B82F6]'
            }`}
          >
            {overview?.overallHealth.replace('_', ' ') ?? 'Loading…'}
          </p>
          <p className="text-[11px] text-white/45 font-mono tabular-nums">
            Uptime {overview?.runtime.uptimeSec ?? 0}s
          </p>
        </div>

        <div className="rounded-lg border border-white/10 bg-[#17181C] p-3.5 space-y-1">
          <p className="text-[11px] uppercase tracking-wider text-white/50">API Connections</p>
          <p className="text-sm font-bold text-white font-mono tabular-nums">
            {activeApisCount} / {totalApisCount}
          </p>
          <p className="text-[11px] text-white/45">
            Gemini {overview?.aiModels.geminiConfigured ? 'On' : 'Off'} · Claude{' '}
            {overview?.aiModels.claudeConfigured ? 'On' : 'Off'}
          </p>
        </div>

        <div className="rounded-lg border border-white/10 bg-[#17181C] p-3.5 space-y-1">
          <p className="text-[11px] uppercase tracking-wider text-white/50">Databases</p>
          <p className="text-sm font-bold text-emerald-400">
            {overview?.databases.firestore.configured ? 'Firestore Active' : 'Check Config'}
          </p>
          <p className="text-[11px] text-white/45 truncate">
            Supabase: {overview?.databases.supabase.configured ? 'Ready' : 'Not Provisioned'}
          </p>
        </div>

        <div className="rounded-lg border border-white/10 bg-[#17181C] p-3.5 space-y-1">
          <p className="text-[11px] uppercase tracking-wider text-white/50">Users & Billing</p>
          <p className="text-sm font-bold text-white font-mono tabular-nums">
            {usersList.length} Users · {paidSubscribersCount} Paid
          </p>
          <p className="text-[11px] text-white/45 font-mono tabular-nums">
            {pendingPaymentsCount} Pending Review
          </p>
        </div>

        <div className="rounded-lg border border-white/10 bg-[#17181C] p-3.5 space-y-1">
          <p className="text-[11px] uppercase tracking-wider text-white/50">Errors & Security</p>
          <p className="text-sm font-bold text-white font-mono tabular-nums">
            {combinedClientErrors.length} JS · {overview?.security.counters.upstreamErrors ?? 0} Srv
          </p>
          <p className="text-[11px] text-white/45 font-mono tabular-nums">
            {overview?.security.counters.authRejections ?? 0} Auth ·{' '}
            {overview?.security.counters.ssrfBlocks ?? 0} SSRF
          </p>
        </div>

        <div className="rounded-lg border border-white/10 bg-[#17181C] p-3.5 space-y-1">
          <p className="text-[11px] uppercase tracking-wider text-white/50">Pending Approvals</p>
          <p
            className={`text-sm font-bold font-mono tabular-nums ${
              pendingCount > 0 ? 'text-amber-400' : 'text-emerald-400'
            }`}
          >
            {pendingCount} Queued
          </p>
          <p className="text-[11px] text-white/45 font-mono tabular-nums">
            {mergedAuditLogs.length} Audit Logs
          </p>
        </div>
      </div>

      {/* Section Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-1 border-b border-white/10 pb-2 text-xs">
        {(
          [
            { id: 'command', label: 'Command Execution', icon: Terminal },
            { id: 'errors', label: `Error Detector & Code (${findings.length + combinedClientErrors.length})`, icon: ShieldAlert },
            { id: 'approvals', label: `Approvals L1-L4 (${pendingCount})`, icon: ShieldCheck },
            { id: 'integrations', label: 'AI Models, DB & Billing', icon: Database },
            { id: 'deployment', label: 'Deployment Gate', icon: Rocket },
            { id: 'audit', label: `Audit Log (${mergedAuditLogs.length})`, icon: History },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#3B82F6] text-white'
                  : 'text-white/65 hover:bg-white/5 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: NATURAL-LANGUAGE COMMAND EXECUTION */}
      {activeTab === 'command' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <div className="rounded-lg border border-white/10 bg-[#17181C] p-4 space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-white">Natural-Language AI Manager Command</h2>
                <p className="text-xs text-white/55">
                  Commands are automatically classified into Approval Levels 1–4. Level 1 runs safely; Levels 2–4 stage structured proposals with risk, patch preview, and rollback plan before execution.
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleRunCommand();
                }}
                className="flex flex-col gap-2 sm:flex-row"
              >
                <input
                  type="text"
                  value={commandInput}
                  onChange={(e) => setCommandInput(e.target.value)}
                  placeholder="Ask AI Manager: e.g. 'Check my website' or 'Prepare a new deployment'..."
                  className="flex-1 rounded-lg border border-white/15 bg-[#101114] px-3.5 py-2.5 text-xs text-white placeholder:text-white/35 focus:border-[#3B82F6] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={runningCommand || commandInput.trim().length < 3}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#3B82F6] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#2563EB] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{runningCommand ? 'Analyzing…' : 'Execute / Analyze'}</span>
                </button>
              </form>

              <div className="space-y-1.5">
                <p className="text-[11px] uppercase tracking-wider text-white/45">Quick Diagnostic Commands</p>
                <div className="flex flex-wrap gap-2">
                  {PRESET_COMMANDS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={runningCommand}
                      onClick={() => void handleRunCommand(preset)}
                      className="rounded-md border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] text-white/80 hover:border-[#3B82F6]/60 hover:text-white cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {latestAction ? (
              <div className="rounded-lg border border-white/10 bg-[#17181C] p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <div>
                    <p className="text-xs font-mono text-white/45">
                      {latestAction.id} · {latestAction.analysisEngine}
                    </p>
                    <h3 className="text-sm font-semibold text-white mt-0.5">
                      {latestAction.requestedTask}
                    </h3>
                  </div>
                  <div className="text-right">
                    <p className={`text-xs font-bold ${levelTextClass(latestAction.approvalLevel)}`}>
                      Level {latestAction.approvalLevel}
                    </p>
                    <p className="text-[11px] font-mono text-white/55">
                      {latestAction.approvalStatus} · {latestAction.executionStatus}
                    </p>
                  </div>
                </div>

                <dl className="grid gap-3 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-[11px] uppercase tracking-wider text-white/45">1. What Needs To Be Done</dt>
                    <dd className="mt-1 text-white/85">{latestAction.whatToDo}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] uppercase tracking-wider text-white/45">2. Affected Components</dt>
                    <dd className="mt-1 text-white/85">{latestAction.affectedComponents.join(' · ')}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] uppercase tracking-wider text-white/45">3. Potential Risks</dt>
                    <dd className="mt-1 text-white/80">{latestAction.potentialRisks.join(' · ')}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] uppercase tracking-wider text-white/45">4. Required Permissions & Level</dt>
                    <dd className="mt-1 text-white/85">
                      Level {latestAction.approvalLevel} · {latestAction.requiredPermissions.join(', ')}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-[11px] uppercase tracking-wider text-white/45">5. Expected Outcome</dt>
                    <dd className="mt-1 text-white/85">{latestAction.expectedOutcome}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-[11px] uppercase tracking-wider text-white/45">Rollback Plan</dt>
                    <dd className="mt-1 font-mono text-[11px] text-white/70">{latestAction.rollbackInfo}</dd>
                  </div>
                </dl>

                {latestAction.suggestedPatch && (
                  <div className="space-y-1">
                    <p className="text-[11px] uppercase tracking-wider text-white/45">Suggested Change Preview</p>
                    <pre className="overflow-x-auto rounded-md border border-white/10 bg-[#101114] p-3 text-[11px] font-mono text-white/80 whitespace-pre-wrap">
                      {latestAction.suggestedPatch}
                    </pre>
                  </div>
                )}

                {latestAction.executionReport && (
                  <div className="space-y-1">
                    <p className="text-[11px] uppercase tracking-wider text-white/45">Diagnostic / Execution Report</p>
                    <pre className="overflow-x-auto rounded-md border border-white/10 bg-[#101114] p-3 text-[11px] font-mono text-emerald-200/90 whitespace-pre-wrap">
                      {latestAction.executionReport}
                    </pre>
                  </div>
                )}

                {latestAction.approvalStatus === 'pending_approval' && (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
                    <p className="text-xs text-amber-300">
                      This Level {latestAction.approvalLevel} action requires your explicit review before execution.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('approvals')}
                      className="rounded-lg bg-[#3B82F6] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2563EB] cursor-pointer"
                    >
                      Review in Approval Queue
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-lg border border-white/10 bg-[#17181C] p-6 text-center space-y-2">
                <p className="text-xs text-white/60">
                  No AI Manager commands executed in this session yet. Click a quick command or enter any management instruction above.
                </p>
              </div>
            )}
          </div>

          {/* Right Column: Governance Rules + Storage Snapshot */}
          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-lg border border-white/10 bg-[#17181C] p-4 space-y-3">
              <h2 className="text-sm font-semibold text-white">4-Level Approval Control Policy</h2>
              <div className="divide-y divide-white/10">
                {LEVEL_POLICY_GUIDE.map((item) => (
                  <div key={item.level} className="py-2.5 first:pt-0 last:pb-0 space-y-0.5">
                    <p className={`text-xs font-semibold ${levelTextClass(item.level)}`}>{item.label}</p>
                    <p className="text-[11px] text-white/60">{item.scope}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-white/10 bg-[#17181C] p-4 space-y-3">
              <h2 className="text-sm font-semibold text-white">Runtime & Storage Footprint</h2>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <p className="text-white/45 text-[11px]">Server Heap / RSS</p>
                  <p className="font-mono tabular-nums text-white">
                    {overview?.runtime.heapUsedMb ?? 0} / {overview?.runtime.rssMb ?? 0} MB
                  </p>
                </div>
                <div>
                  <p className="text-white/45 text-[11px]">Workspace Projects / Media</p>
                  <p className="font-mono tabular-nums text-white">
                    {projects.length} proj · {media.length} media · {jobs.length} jobs
                  </p>
                </div>
                <div>
                  <p className="text-white/45 text-[11px]">IndexedDB Blobs</p>
                  <p className="font-mono tabular-nums text-white">
                    {localStorageStats.indexedDbCount} files ({(localStorageStats.indexedDbBytes / (1024 * 1024)).toFixed(2)} MB)
                  </p>
                </div>
                <div>
                  <p className="text-white/45 text-[11px]">LocalStorage Cache</p>
                  <p className="font-mono tabular-nums text-white">
                    {(localStorageStats.localStorageBytes / 1024).toFixed(1)} KB
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: AUTONOMOUS ERROR DETECTOR & SAFE READ-ONLY CODE INSPECTOR */}
      {activeTab === 'errors' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <div className="rounded-lg border border-white/10 bg-[#17181C] p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-white">Autonomous Full-Stack Error Detector</h2>
                  <p className="text-xs text-white/55">
                    Scans providers, server security alerts, browser JS errors, TypeScript types, and payment/security tests.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleScanErrors()}
                  disabled={scanningErrors}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2563EB] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Activity className={`h-3.5 w-3.5 ${scanningErrors ? 'animate-spin' : ''}`} />
                  <span>{scanningErrors ? 'Scanning…' : 'Run Diagnostic Scan'}</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-white/75">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={scanIncludeTsc}
                    onChange={(e) => setScanIncludeTsc(e.target.checked)}
                    className="accent-[#3B82F6]"
                  />
                  <span>Run TypeScript check (tsc --noEmit)</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={scanIncludeTests}
                    onChange={(e) => setScanIncludeTests(e.target.checked)}
                    className="accent-[#3B82F6]"
                  />
                  <span>Run Security & Payment tests</span>
                </label>
              </div>

              {scanMeta && (
                <div className="grid gap-2 border-t border-white/10 pt-3 text-xs sm:grid-cols-2">
                  <div className="rounded-md border border-white/10 bg-[#101114] p-2.5">
                    <p className="font-semibold text-white">
                      TypeScript:{' '}
                      <span className={scanMeta.typecheck.ok ? 'text-emerald-400' : 'text-[#3B82F6]'}>
                        {scanMeta.typecheck.ran ? (scanMeta.typecheck.ok ? 'PASS' : 'FAIL') : 'Skipped'}
                      </span>
                    </p>
                    <p className="mt-1 text-[11px] font-mono text-white/55 truncate">
                      {scanMeta.typecheck.output}
                    </p>
                  </div>
                  <div className="rounded-md border border-white/10 bg-[#101114] p-2.5">
                    <p className="font-semibold text-white">
                      Unit Tests:{' '}
                      <span className={scanMeta.unitTests.ok ? 'text-emerald-400' : 'text-[#3B82F6]'}>
                        {scanMeta.unitTests.ran ? (scanMeta.unitTests.ok ? 'PASS' : 'FAIL') : 'Skipped'}
                      </span>
                    </p>
                    <p className="mt-1 text-[11px] font-mono text-white/55 truncate">
                      {scanMeta.unitTests.output}
                    </p>
                  </div>
                </div>
              )}

              <div className="divide-y divide-white/10">
                {findings.length === 0 ? (
                  <p className="py-4 text-xs text-white/55">
                    Click "Run Diagnostic Scan" to evaluate live server, TypeScript, test suite, and configuration findings.
                  </p>
                ) : (
                  findings.map((f) => (
                    <div key={f.id} className="py-3 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className={`font-bold font-mono ${severityTextClass(f.severity)}`}>
                          {f.severity} · {f.component}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-white">{f.title}</p>
                      <p className="text-[11px] text-white/65">{f.details}</p>
                      <p className="text-[11px] text-emerald-300/85">Fix: {f.suggestedFix}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Browser Runtime Error Telemetry */}
            <div className="rounded-lg border border-white/10 bg-[#17181C] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-white">
                  Captured Browser Runtime Errors ({combinedClientErrors.length})
                </h3>
                {combinedClientErrors.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      clearClientTelemetryErrors();
                      setLocalClientErrors([]);
                    }}
                    className="text-[11px] text-white/60 hover:text-white cursor-pointer"
                  >
                    Clear Local Buffer
                  </button>
                )}
              </div>
              {combinedClientErrors.length === 0 ? (
                <p className="text-xs text-emerald-400/90">
                  Zero uncaught client JavaScript errors or unhandled rejections recorded.
                </p>
              ) : (
                <div className="divide-y divide-white/10 text-xs">
                  {combinedClientErrors.map((ce) => (
                    <div key={ce.id} className="py-2.5 space-y-0.5">
                      <p className="font-mono text-[11px] text-amber-300">
                        {ce.kind} · {ce.routeHash} · {new Date(ce.timestampMs).toLocaleTimeString()}
                      </p>
                      <p className="text-white">{ce.message}</p>
                      <p className="text-[11px] font-mono text-white/45">{ce.source}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Safe Read-Only Workspace File Inspector */}
          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-lg border border-white/10 bg-[#17181C] p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Code2 className="h-4 w-4 text-[#3B82F6]" />
                <h2 className="text-sm font-semibold text-white">Read-Only Codebase Inspector</h2>
              </div>
              <p className="text-[11px] text-white/55">
                Level 1 read-only source browser confined safely to workspace code & rules (`.env*` and secret files strictly blocked).
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleInspectFile();
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={inspectPath}
                  onChange={(e) => setInspectPath(e.target.value)}
                  className="flex-1 rounded-lg border border-white/15 bg-[#101114] px-3 py-1.5 text-xs font-mono text-white focus:border-[#3B82F6] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={inspectLoading}
                  className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10 cursor-pointer"
                >
                  {inspectLoading ? 'Reading…' : 'Inspect'}
                </button>
              </form>

              <div className="flex flex-wrap gap-1.5">
                {[
                  'server.ts',
                  'server/aiManagerRoutes.ts',
                  'server/paymentsRoutes.ts',
                  'firestore.rules',
                  'firebase-blueprint.json',
                  'src/firebase/cloudSync.ts',
                ].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => void handleInspectFile(p)}
                    className="rounded border border-white/10 bg-white/5 px-2 py-1 text-[10px] font-mono text-white/75 hover:border-[#3B82F6] hover:text-white cursor-pointer"
                  >
                    {p}
                  </button>
                ))}
              </div>

              {inspectResult && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-mono text-white/55">
                    {inspectResult.path} · {inspectResult.lineCount} lines
                    {inspectResult.truncated ? ' (showing first 400 lines)' : ''}
                  </p>
                  <pre className="max-h-[460px] overflow-auto rounded-md border border-white/10 bg-[#101114] p-3 text-[11px] font-mono text-white/80 whitespace-pre">
                    {inspectResult.content}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: 4-LEVEL APPROVAL QUEUE */}
      {activeTab === 'approvals' && (
        <div className="space-y-4">
          <div className="rounded-lg border border-white/10 bg-[#17181C] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-white">Pending & Historical Approval Requests</h2>
                <p className="text-xs text-white/55">
                  Level 2 requires approval · Level 3 requires approval + restore checkpoint + rollback · Level 4 requires explicit individual confirmation per action.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleRunCommand('Update footer notice copy cleanly')}
                className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-white/80 hover:bg-white/10 cursor-pointer"
              >
                Test Stage Level 2 Proposal
              </button>
            </div>

            {!overview?.recentActions.length ? (
              <p className="text-xs text-white/55 py-4">
                No AI Manager requests queued yet. Run a command in Command Execution to inspect or stage changes.
              </p>
            ) : (
              <div className="divide-y divide-white/10">
                {overview.recentActions.map((act) => {
                  const l4State = level4Checks[act.id] ?? { checked: false, phrase: '' };
                  const isPending = act.approvalStatus === 'pending_approval';

                  return (
                    <div key={act.id} className="py-4 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <p className="text-[11px] font-mono text-white/45">
                            {act.id} · {new Date(act.timestampMs).toLocaleString()} · {act.analysisEngine}
                          </p>
                          <p className="text-sm font-semibold text-white">{act.requestedTask}</p>
                          <p className="text-xs text-white/70">{act.whatToDo}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className={`text-xs font-bold ${levelTextClass(act.approvalLevel)}`}>
                            Level {act.approvalLevel}
                          </p>
                          <p className="text-[11px] font-mono text-white/55">
                            {act.approvalStatus} · {act.executionStatus}
                          </p>
                        </div>
                      </div>

                      <div className="grid gap-2 text-[11px] text-white/65 sm:grid-cols-3">
                        <p>
                          <strong className="text-white/85">Components:</strong>{' '}
                          {act.affectedComponents.join(', ')}
                        </p>
                        <p>
                          <strong className="text-white/85">Risks:</strong>{' '}
                          {act.potentialRisks.join('; ')}
                        </p>
                        <p>
                          <strong className="text-white/85">Rollback:</strong> {act.rollbackInfo}
                        </p>
                      </div>

                      {act.suggestedPatch && (
                        <pre className="overflow-x-auto rounded border border-white/10 bg-[#101114] p-2.5 text-[11px] font-mono text-white/75 whitespace-pre-wrap">
                          {act.suggestedPatch}
                        </pre>
                      )}

                      {act.approvalLevel === 4 && isPending && (
                        <div className="rounded-md border border-[#3B82F6]/40 bg-[#3B82F6]/10 p-3 space-y-2 text-xs">
                          <p className="font-semibold text-[#3B82F6]">
                            Level 4 Critical Action — Individual Per-Action Confirmation Required
                          </p>
                          <label className="flex items-center gap-2 text-white/85 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={l4State.checked}
                              onChange={(e) =>
                                setLevel4Checks((prev) => ({
                                  ...prev,
                                  [act.id]: { ...l4State, checked: e.target.checked },
                                }))
                              }
                              className="accent-[#3B82F6]"
                            />
                            <span>
                              I individually confirm execution of critical action {act.id} after verifying restore checkpoint.
                            </span>
                          </label>
                          <input
                            type="text"
                            value={l4State.phrase}
                            onChange={(e) =>
                              setLevel4Checks((prev) => ({
                                ...prev,
                                [act.id]: { ...l4State, phrase: e.target.value },
                              }))
                            }
                            placeholder={`Type CONFIRM-${act.id} to unlock approval`}
                            className="w-full rounded border border-white/20 bg-[#101114] px-3 py-1.5 text-xs font-mono text-white"
                          />
                        </div>
                      )}

                      {isPending ? (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            disabled={busyActionId === act.id}
                            onClick={() => void handleApproveAction(act)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>
                              {act.requiresCheckpoint
                                ? 'Create Checkpoint & Approve'
                                : 'Approve & Execute'}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={busyActionId === act.id}
                            onClick={() => void handleRejectAction(act)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-white/10 disabled:opacity-50 cursor-pointer"
                          >
                            <XCircle className="h-3.5 w-3.5 text-[#3B82F6]" />
                            <span>Reject</span>
                          </button>
                        </div>
                      ) : (
                        <p className="text-[11px] font-mono text-white/50">
                          Result: {act.testResults || act.executionReport}
                          {act.checkpointId ? ` · Checkpoint: ${act.checkpointId}` : ''}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: AI MODELS, DATABASES & SUBSCRIPTIONS (HONEST STATUS) */}
      {activeTab === 'integrations' && (
        <div className="space-y-6">
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Honest AI Engines & Databases Matrix */}
            <div className="rounded-lg border border-white/10 bg-[#17181C] p-4 space-y-3">
              <h2 className="text-sm font-semibold text-white">AI Engines & Database Reality Check</h2>
              <div className="divide-y divide-white/10 text-xs">
                <div className="flex items-center justify-between py-2">
                  <div>
                    <p className="font-semibold text-white">Google Gemini API (Primary)</p>
                    <p className="text-[11px] text-white/50">Model: gemini-4-hydrogen · Interactions API</p>
                  </div>
                  <span
                    className={`font-mono font-semibold ${
                      overview?.aiModels.geminiConfigured ? 'text-emerald-400' : 'text-[#3B82F6]'
                    }`}
                  >
                    {overview?.aiModels.geminiConfigured ? 'Configured' : 'Missing Key'}
                  </span>
                </div>

                <div className="flex items-center justify-between py-2">
                  <div>
                    <p className="font-semibold text-white">Anthropic Claude API (Optional)</p>
                    <p className="text-[11px] text-white/50">{overview?.aiModels.claudeModel}</p>
                  </div>
                  <span
                    className={`font-mono font-semibold ${
                      overview?.aiModels.claudeConfigured ? 'text-emerald-400' : 'text-amber-300'
                    }`}
                  >
                    {overview?.aiModels.claudeConfigured ? 'Configured' : 'Not Configured'}
                  </span>
                </div>

                <div className="flex items-center justify-between py-2">
                  <div>
                    <p className="font-semibold text-white">Firebase Firestore (Primary DB)</p>
                    <p className="text-[11px] font-mono text-white/50">
                      {overview?.databases.firestore.projectId} · {overview?.databases.firestore.firestoreDatabaseId}
                    </p>
                  </div>
                  <span className="font-mono font-semibold text-emerald-400">
                    {overview?.databases.firestore.configured ? 'Active' : 'Missing'}
                  </span>
                </div>

                <div className="flex items-center justify-between py-2">
                  <div>
                    <p className="font-semibold text-white">Supabase</p>
                    <p className="text-[11px] text-white/50">{overview?.databases.supabase.note}</p>
                  </div>
                  <span
                    className={`font-mono font-semibold ${
                      overview?.databases.supabase.configured ? 'text-emerald-400' : 'text-white/55'
                    }`}
                  >
                    {overview?.databases.supabase.configured ? 'Configured' : 'Not Provisioned'}
                  </span>
                </div>
              </div>
            </div>

            {/* Subscriptions, Payments & OAuth */}
            <div className="rounded-lg border border-white/10 bg-[#17181C] p-4 space-y-3">
              <h2 className="text-sm font-semibold text-white">Subscriptions, Payment Gateways & OAuth</h2>
              <div className="divide-y divide-white/10 text-xs">
                <div className="flex items-center justify-between py-2">
                  <div>
                    <p className="font-semibold text-white">Subscription Plans (30-Day Billing)</p>
                    <p className="text-[11px] text-white/50">Free (0) · Starter (LKR 5,000) · Pro (LKR 10,000) · Business (LKR 20,000)</p>
                  </div>
                  <span className="font-mono font-semibold text-emerald-400">4 Canonical Plans</span>
                </div>

                <div className="flex items-center justify-between py-2">
                  <div>
                    <p className="font-semibold text-white">PayHere Sri Lanka Gateway</p>
                    <p className="text-[11px] text-white/50">
                      Mode: {overview?.paymentsAndOAuth.payhereSandbox ? 'Sandbox' : 'Live'} · MD5 signature guard
                    </p>
                  </div>
                  <span className="font-mono font-semibold text-white/80">
                    {overview?.paymentsAndOAuth.payhereConfigured ? 'Configured' : 'Manual Mode'}
                  </span>
                </div>

                <div className="flex items-center justify-between py-2">
                  <div>
                    <p className="font-semibold text-white">Stripe Gateway</p>
                    <p className="text-[11px] text-white/50">HMAC v1 webhook verification + replay protection</p>
                  </div>
                  <span className="font-mono font-semibold text-white/80">
                    {overview?.paymentsAndOAuth.stripeConfigured ? 'Configured' : 'Manual Mode'}
                  </span>
                </div>

                <div className="flex items-center justify-between py-2">
                  <div>
                    <p className="font-semibold text-white">OAuth & Media Connectors</p>
                    <p className="text-[11px] text-white/50">
                      GitHub ({overview?.paymentsAndOAuth.githubConfigured ? 'On' : 'Off'}) · Instagram (
                      {overview?.paymentsAndOAuth.instagramConfigured ? 'On' : 'Off'}) · WhatsApp (
                      {overview?.paymentsAndOAuth.whatsappConfigured ? 'On' : 'Off'})
                    </p>
                  </div>
                  <span className="font-mono text-white/65">
                    FFmpeg {overview?.runtime.ffmpegAvailable ? 'Ready' : 'Browser Fallback'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 12 Provider Monitoring Table */}
          <div className="rounded-lg border border-white/10 bg-[#17181C] p-4 space-y-3">
            <h2 className="text-sm font-semibold text-white">Registered AI & Media Provider Metrics</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-white/45">
                    <th className="py-2 pr-3">Provider</th>
                    <th className="py-2 pr-3">Model</th>
                    <th className="py-2 pr-3">Config</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3 text-right">Requests</th>
                    <th className="py-2 pr-3 text-right">Errors</th>
                    <th className="py-2 pr-3 text-right">Avg ms</th>
                    <th className="py-2 text-right">Est. USD</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {(overview?.aiModels.providers ?? []).map((p) => (
                    <tr key={p.id} className="hover:bg-white/[0.02]">
                      <td className="py-2 pr-3 font-medium text-white">{p.name}</td>
                      <td className="py-2 pr-3 font-mono text-[11px] text-white/60">{p.model}</td>
                      <td className="py-2 pr-3 font-mono text-[11px]">
                        <span className={p.configured ? 'text-emerald-400' : 'text-white/45'}>
                          {p.configured ? 'Configured' : 'Unset'}
                        </span>
                      </td>
                      <td className="py-2 pr-3 font-mono text-[11px] text-white/75">{p.lastStatus}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums text-white">
                        {p.totalRequests}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums text-white/75">
                        {p.errorCount}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums text-white/75">
                        {p.avgLatencyMs}
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums text-white/75">
                        ${p.estimatedCostUsd.toFixed(4)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: PRE-DEPLOYMENT SAFETY CHECKLIST & GATE */}
      {activeTab === 'deployment' && (
        <div className="space-y-4">
          <div className="rounded-lg border border-white/10 bg-[#17181C] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-white">8-Point Pre-Deployment Safety Gate</h2>
                <p className="text-xs text-white/55">
                  Verifies automated tests, TypeScript build types, security rules, secrets, database readiness, restore checkpoint, and explicit Owner sign-off.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleRunDeploymentCheck()}
                  disabled={runningDeployCheck}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2563EB] disabled:opacity-50 cursor-pointer"
                >
                  <Rocket className={`h-3.5 w-3.5 ${runningDeployCheck ? 'animate-spin' : ''}`} />
                  <span>{runningDeployCheck ? 'Running 8-Point Gate…' : 'Run Deployment Readiness Check'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleRunCommand('Prepare a new deployment')}
                  className="rounded-lg border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/10 cursor-pointer"
                >
                  Stage Level 3 Release Approval
                </button>
              </div>
            </div>

            {deploymentChecklist ? (
              <div className="divide-y divide-white/10">
                {deploymentChecklist.items.map((item) => (
                  <div key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-3 text-xs">
                    <div className="space-y-0.5">
                      <p className="font-semibold text-white">{item.label}</p>
                      <p className="text-[11px] font-mono text-white/60">{item.details}</p>
                    </div>
                    <span
                      className={`font-mono font-bold uppercase shrink-0 ${
                        item.status === 'passed'
                          ? 'text-emerald-400'
                          : item.status === 'warning'
                            ? 'text-amber-400'
                            : 'text-[#3B82F6]'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-white/55 py-4">
                Click "Run Deployment Readiness Check" to execute live verification across all 8 safety gates.
              </p>
            )}
          </div>

          <div className="rounded-lg border border-white/10 bg-[#17181C] p-4 space-y-3">
            <h3 className="text-sm font-semibold text-white">
              Verified Restore Checkpoints ({overview?.checkpoints.length ?? 0})
            </h3>
            {!overview?.checkpoints.length ? (
              <p className="text-xs text-white/55">
                No checkpoints captured in this session yet. Click "Create Checkpoint" in the header before Level 3 or Level 4 changes.
              </p>
            ) : (
              <div className="divide-y divide-white/10 text-xs">
                {overview.checkpoints.map((cp) => (
                  <div key={cp.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-white">{cp.label}</p>
                      <p className="text-[11px] font-mono text-white/50">
                        {cp.id} · {new Date(cp.createdAtMs).toLocaleString()} · {cp.actorEmail}
                      </p>
                    </div>
                    <p className="text-[11px] font-mono text-emerald-400">
                      {Object.keys(cp.digests).length} file SHA-256 digests
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: IMMUTABLE AUDIT LOG */}
      {activeTab === 'audit' && (
        <div className="rounded-lg border border-white/10 bg-[#17181C] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-white">Immutable AI Manager Audit Log</h2>
              <p className="text-xs text-white/55">
                Append-only operational ledger persisted in server state and Super-Admin-locked Firestore (`update, delete: if false`).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-white/40" />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Filter audit log…"
                  className="rounded-lg border border-white/15 bg-[#101114] pl-8 pr-3 py-1.5 text-xs text-white focus:border-[#3B82F6] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  const header = [
                    'Log ID',
                    'Action ID',
                    'Timestamp',
                    'Requested Task',
                    'Component',
                    'Proposed Changes',
                    'Level',
                    'Approval Status',
                    'Execution Status',
                    'Test Results',
                    'Rollback Info',
                    'Actor',
                  ].map(csvCell).join(',');
                  const rows = mergedAuditLogs.map((r) =>
                    [
                      r.id,
                      r.actionId,
                      new Date(r.timestampMs).toISOString(),
                      r.requestedTask,
                      r.affectedComponent,
                      r.proposedChanges,
                      `L${r.approvalLevel}`,
                      r.approvalStatus,
                      r.executionStatus,
                      r.testResults,
                      r.rollbackInfo,
                      r.actorEmail,
                    ]
                      .map(csvCell)
                      .join(',')
                  );
                  downloadTextFile(
                    `techman-ai-manager-audit-${Date.now()}.csv`,
                    [header, ...rows].join('\n'),
                    'text/csv'
                  );
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    `techman-ai-manager-audit-${Date.now()}.json`,
                    JSON.stringify(mergedAuditLogs, null, 2),
                    'application/json'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10 cursor-pointer"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>JSON</span>
              </button>
            </div>
          </div>

          {mergedAuditLogs.length === 0 ? (
            <p className="py-6 text-center text-xs text-white/55">
              No audit log records yet. Run any inspection or approval command to populate the immutable ledger.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-white/45">
                    <th className="py-2 pr-3">Time</th>
                    <th className="py-2 pr-3">Task & Action ID</th>
                    <th className="py-2 pr-3">Component</th>
                    <th className="py-2 pr-3">Lvl</th>
                    <th className="py-2 pr-3">Approval</th>
                    <th className="py-2 pr-3">Execution</th>
                    <th className="py-2">Tests / Rollback</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {mergedAuditLogs.map((log) => (
                    <tr key={log.id} className="align-top hover:bg-white/[0.02]">
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-white/55 whitespace-nowrap">
                        {new Date(log.timestampMs).toLocaleTimeString()}
                      </td>
                      <td className="py-2.5 pr-3">
                        <p className="font-medium text-white">{log.requestedTask}</p>
                        <p className="text-[10px] font-mono text-white/45">{log.actionId}</p>
                      </td>
                      <td className="py-2.5 pr-3 text-white/75">{log.affectedComponent}</td>
                      <td className={`py-2.5 pr-3 font-mono font-bold ${levelTextClass(log.approvalLevel)}`}>
                        L{log.approvalLevel}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-white/80">
                        {log.approvalStatus}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-white/80">
                        {log.executionStatus}
                      </td>
                      <td className="py-2.5 text-[11px] text-white/60">
                        <p>{log.testResults}</p>
                        <p className="text-[10px] text-white/40">{log.rollbackInfo}</p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
