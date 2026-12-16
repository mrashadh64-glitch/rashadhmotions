import crypto from 'node:crypto';
import express from 'express';
import type { Request, Response } from 'express';
import {
  CLAUDE_AGENTS,
  CLAUDE_MODELS,
  getClaudeAdminAnalytics,
  getClaudePublicStatus,
  runClaudeAssist,
  runClaudeSmartDesignAnalysis,
  setActiveClaudeModel,
  setClaudeMonthlyTokenBudget,
  validateSupportedAction,
  type ClaudeAgentId,
  type ClaudeLanguage,
  type ClaudeToolName,
} from './claudeService.ts';
import {
  getProvidersSnapshot,
  runSafeProviderHealthCheck,
  toggleProviderEnabled,
} from './providerRegistry.ts';
import {
  getSecurityOverviewSnapshot,
  recordSecurityEvent,
  requireSuperAdminMiddleware,
  requireVerifiedUserMiddleware,
  type VerifiedUserRequestClaims,
} from './securityMiddleware.ts';

interface PendingConfirmationRecord {
  uid: string;
  actionType: string;
  targetId: string;
  expiresAtMs: number;
}

const globalConfirmStore = globalThis as typeof globalThis & {
  __techmanClaudeConfirms?: Map<string, PendingConfirmationRecord>;
};

const pendingConfirmations = (globalConfirmStore.__techmanClaudeConfirms ??= new Map<
  string,
  PendingConfirmationRecord
>());

function issueConfirmationToken(uid: string, actionType: string, targetId: string): string {
  const now = Date.now();
  for (const [k, rec] of pendingConfirmations.entries()) {
    if (rec.expiresAtMs <= now) pendingConfirmations.delete(k);
  }
  while (pendingConfirmations.size >= 500) {
    const oldest = pendingConfirmations.keys().next().value;
    if (!oldest) break;
    pendingConfirmations.delete(oldest);
  }
  const token = `cfm-${crypto.randomBytes(12).toString('hex')}`;
  pendingConfirmations.set(token, {
    uid,
    actionType,
    targetId,
    expiresAtMs: now + 15 * 60_000,
  });
  return token;
}

export function createClaudeRouter() {
  const router = express.Router();

  // Safe public capability summary — never exposes keys or user data
  router.get('/api/claude/status', (_req: Request, res: Response) => {
    res.json(getClaudePublicStatus());
  });

  // Central TECHMAN AI Assistant (9 specialized agents, English + Tamil, tool-calling)
  router.post('/api/claude/assist', requireVerifiedUserMiddleware, async (req: Request, res: Response) => {
    const claims = (req as Request & { userClaims?: VerifiedUserRequestClaims }).userClaims;
    if (!claims) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const body = (req.body ?? {}) as {
      prompt?: unknown;
      agentId?: unknown;
      language?: unknown;
      model?: unknown;
      activeSection?: unknown;
      history?: unknown;
      contextSlice?: unknown;
      images?: unknown;
    };

    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    if (!prompt || prompt.length < 2) {
      res.status(400).json({ error: 'Please enter a prompt for TECHMAN AI (at least 2 characters).' });
      return;
    }
    if (prompt.length > 4000) {
      res.status(400).json({ error: 'Prompt must be 4,000 characters or fewer.' });
      return;
    }

    const rawAgentId = typeof body.agentId === 'string' ? body.agentId.trim() : 'design';
    const agentId: ClaudeAgentId = CLAUDE_AGENTS.some((a) => a.id === rawAgentId)
      ? (rawAgentId as ClaudeAgentId)
      : 'design';
    const language: ClaudeLanguage = body.language === 'ta' ? 'ta' : 'en';

    const rawSlice =
      body.contextSlice && typeof body.contextSlice === 'object'
        ? (body.contextSlice as Record<string, unknown>)
        : {};

    const projectsIndex = Array.isArray(rawSlice.projectsIndex)
      ? (rawSlice.projectsIndex as Array<Record<string, unknown>>).slice(0, 20)
      : [];
    const mediaAssetsIndex = Array.isArray(rawSlice.mediaAssetsIndex)
      ? (rawSlice.mediaAssetsIndex as Array<Record<string, unknown>>).slice(0, 20)
      : [];
    const recentFailedJobs = Array.isArray(rawSlice.recentFailedJobs)
      ? (rawSlice.recentFailedJobs as Array<Record<string, unknown>>).slice(0, 10)
      : [];
    const activeProject =
      rawSlice.activeProject && typeof rawSlice.activeProject === 'object'
        ? (rawSlice.activeProject as Record<string, unknown>)
        : null;
    const activeGraphicDoc =
      rawSlice.activeGraphicDoc && typeof rawSlice.activeGraphicDoc === 'object'
        ? (rawSlice.activeGraphicDoc as Record<string, unknown>)
        : null;
    const projectMemorySummary =
      typeof rawSlice.projectMemorySummary === 'string' ? rawSlice.projectMemorySummary : undefined;

    const history = Array.isArray(body.history)
      ? (body.history as Array<{ role: 'user' | 'assistant'; content: string }>)
      : [];
    const images = Array.isArray(body.images)
      ? (body.images as Array<{ mimeType: string; base64: string; label?: string }>)
      : [];

    try {
      const result = await runClaudeAssist({
        userUid: claims.uid,
        userEmail: claims.email,
        isSuperAdmin: claims.isSuperAdmin,
        prompt,
        agentId,
        language,
        model: typeof body.model === 'string' ? body.model : undefined,
        activeSection: typeof body.activeSection === 'string' ? body.activeSection : undefined,
        history,
        contextSlice: {
          activeProject,
          projectsIndex,
          activeGraphicDoc,
          mediaAssetsIndex,
          recentFailedJobs,
          projectMemorySummary,
        },
        images,
        executeTool: async (toolName: ClaudeToolName, input: Record<string, unknown>) => {
          if (toolName === 'search_user_projects') {
            const q = String(input.query || '').trim().toLowerCase();
            const cat = String(input.category || '').trim().toLowerCase();
            const matches = projectsIndex.filter((p) => {
              const name = String(p.name || p.title || '').toLowerCase();
              const category = String(p.category || '').toLowerCase();
              const tool = String(p.studioTool || '').toLowerCase();
              const qMatch = !q || name.includes(q) || category.includes(q) || tool.includes(q);
              const cMatch = !cat || category.includes(cat) || tool.includes(cat);
              return qMatch && cMatch;
            });
            return { output: { count: matches.length, matches: matches.slice(0, 8) } };
          }

          if (toolName === 'inspect_active_design') {
            return {
              output: activeGraphicDoc ?? { message: 'No active graphic document selected.' },
            };
          }

          if (toolName === 'propose_editable_design_patch') {
            return {
              output: { staged: true, summary: String(input.summary || 'Design patch prepared.') },
              uiProposal: input,
            };
          }

          if (toolName === 'create_studio_project_draft') {
            return {
              output: { staged: true, projectName: String(input.name || 'Claude Studio Draft') },
              uiProposal: input,
            };
          }

          if (toolName === 'create_editing_workflow') {
            return {
              output: { staged: true, workflowTitle: String(input.title || 'Editing Workflow') },
              uiProposal: input,
            };
          }

          if (toolName === 'generate_error_report') {
            return {
              output: { generated: true, report: input },
              uiProposal: input,
            };
          }

          if (toolName === 'inspect_admin_telemetry') {
            if (!claims.isSuperAdmin) {
              return { output: { error: 'Forbidden: Super Admin privilege required.' } };
            }
            const sec = String(input.section || 'all');
            return {
              output: {
                ...(sec === 'all' || sec === 'claude' ? { claude: getClaudeAdminAnalytics() } : {}),
                ...(sec === 'all' || sec === 'providers'
                  ? {
                      providers: getProvidersSnapshot().map((p) => ({
                        id: p.id,
                        name: p.name,
                        model: p.model,
                        enabled: p.enabled,
                        configured: p.configured,
                        lastStatus: p.lastStatus,
                        totalRequests: p.totalRequests,
                        errorCount: p.errorCount,
                        lastError: p.lastError,
                      })),
                    }
                  : {}),
                ...(sec === 'all' || sec === 'security' ? { security: getSecurityOverviewSnapshot() } : {}),
              },
            };
          }

          if (toolName === 'request_confirmed_action') {
            const actionType = String(input.actionType || 'delete_project');
            const targetId = String(input.targetId || '');
            const confirmationToken = issueConfirmationToken(claims.uid, actionType, targetId);
            const payload = {
              actionType,
              targetId,
              title: String(input.title || 'Confirm Sensitive Action'),
              warningSummary: String(
                input.warningSummary || 'This action requires your explicit confirmation.'
              ),
              confirmationToken,
            };
            return {
              output: { awaitingConfirmation: true, actionType, confirmationToken },
              uiProposal: payload,
            };
          }

          return { output: { ok: false } };
        },
      });

      res.json(result);
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode ?? 500;
      const message = err instanceof Error ? err.message : 'Claude request failed.';
      res.status(status).json({ error: message });
    }
  });

  // Smart Design Assistant — analyzes GraphicDocument + optional canvas image preview
  router.post(
    '/api/claude/analyze-design',
    requireVerifiedUserMiddleware,
    async (req: Request, res: Response) => {
      const claims = (req as Request & { userClaims?: VerifiedUserRequestClaims }).userClaims;
      if (!claims) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }

      const body = (req.body ?? {}) as {
        graphicDoc?: unknown;
        language?: unknown;
        goal?: unknown;
        previewImageBase64?: unknown;
        previewImageMime?: unknown;
      };

      if (!body.graphicDoc || typeof body.graphicDoc !== 'object') {
        res.status(400).json({ error: 'A valid graphic design document is required for analysis.' });
        return;
      }

      const language: ClaudeLanguage = body.language === 'ta' ? 'ta' : 'en';
      try {
        const result = await runClaudeSmartDesignAnalysis({
          userUid: claims.uid,
          userEmail: claims.email,
          isSuperAdmin: claims.isSuperAdmin,
          language,
          goal: typeof body.goal === 'string' ? body.goal : undefined,
          graphicDoc: body.graphicDoc as Record<string, unknown>,
          previewImageBase64:
            typeof body.previewImageBase64 === 'string' ? body.previewImageBase64 : undefined,
          previewImageMime:
            typeof body.previewImageMime === 'string' ? body.previewImageMime : undefined,
        });
        res.json(result);
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode ?? 500;
        res.status(status).json({ error: err instanceof Error ? err.message : 'Design analysis failed.' });
      }
    }
  );

  // Image & Video Frame/Metadata Analysis
  router.post(
    '/api/claude/analyze-media',
    requireVerifiedUserMiddleware,
    async (req: Request, res: Response) => {
      const claims = (req as Request & { userClaims?: VerifiedUserRequestClaims }).userClaims;
      if (!claims) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }

      const body = (req.body ?? {}) as {
        mediaKind?: unknown;
        title?: unknown;
        language?: unknown;
        prompt?: unknown;
        frames?: unknown;
        scriptOrSubtitles?: unknown;
        durationSec?: unknown;
      };

      const mediaKind = body.mediaKind === 'video' ? 'video' : 'image';
      const language: ClaudeLanguage = body.language === 'ta' ? 'ta' : 'en';
      const frames = Array.isArray(body.frames)
        ? (body.frames as Array<{ mimeType: string; base64: string; label?: string }>).slice(0, 4)
        : [];

      if (frames.length === 0 && typeof body.scriptOrSubtitles !== 'string') {
        res.status(400).json({
          error: 'Upload an image, extract video frames, or supply script/subtitle text to analyze.',
        });
        return;
      }

      const userPrompt = [
        `Media Type: ${mediaKind} (${typeof body.title === 'string' ? body.title.slice(0, 120) : 'Untitled'})`,
        body.durationSec ? `Duration: ${Number(body.durationSec)}s` : '',
        body.scriptOrSubtitles
          ? `Script / Subtitle Transcript:\n${String(body.scriptOrSubtitles).slice(0, 2500)}`
          : '',
        typeof body.prompt === 'string' && body.prompt.trim()
          ? `Analysis Request: ${body.prompt.trim()}`
          : mediaKind === 'video'
            ? 'Describe key scenes, pacing strengths/weaknesses, subtitle improvements, and motion graphics ideas. Note clearly when MP4 rendering uses the studio FFmpeg/Canvas pipeline.'
            : 'Describe visual composition, extract any visible text, check contrast/readability, and suggest design or editing improvements.',
      ]
        .filter(Boolean)
        .join('\n\n');

      try {
        const result = await runClaudeAssist({
          userUid: claims.uid,
          userEmail: claims.email,
          isSuperAdmin: claims.isSuperAdmin,
          agentId: mediaKind === 'video' ? 'video_editing' : 'image_analysis',
          language,
          prompt: userPrompt,
          activeSection: mediaKind === 'video' ? 'video-editor' : 'media-library',
          images: frames,
          executeTool: async (toolName, input) => ({ output: { ok: true, toolName }, uiProposal: input }),
        });
        res.json(result);
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode ?? 500;
        res.status(status).json({ error: err instanceof Error ? err.message : 'Media analysis failed.' });
      }
    }
  );

  // Explicit Approved Action Gate
  router.post(
    '/api/claude/execute-action',
    requireVerifiedUserMiddleware,
    (req: Request, res: Response) => {
      const claims = (req as Request & { userClaims?: VerifiedUserRequestClaims }).userClaims;
      if (!claims) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }

      const body = (req.body ?? {}) as {
        actionType?: unknown;
        targetId?: unknown;
        confirmed?: unknown;
        confirmationToken?: unknown;
        payload?: unknown;
      };

      const rawToken = typeof body.confirmationToken === 'string' ? body.confirmationToken.trim() : '';
      const storedTokenRec = rawToken ? pendingConfirmations.get(rawToken) : undefined;
      if (rawToken && storedTokenRec && storedTokenRec.uid !== claims.uid) {
        recordSecurityEvent(
          'critical',
          'auth',
          'Cross-user confirmation token reuse attempted',
          '/api/claude/execute-action'
        );
        res.status(403).json({ error: 'Confirmation token belongs to another user session.' });
        return;
      }

      const check = validateSupportedAction({
        actionType: body.actionType,
        confirmed: body.confirmed,
        confirmationToken: rawToken,
        expectedToken: storedTokenRec ? rawToken : undefined,
      });

      if (!check.ok) {
        res.status(check.status).json({ error: check.error });
        return;
      }

      if (check.requiresConfirmation) {
        if (!storedTokenRec || storedTokenRec.expiresAtMs <= Date.now() || storedTokenRec.actionType !== check.actionType) {
          res.status(409).json({
            error: 'Confirmation token missing or expired. Re-request confirmation from TECHMAN AI.',
          });
          return;
        }
        pendingConfirmations.delete(rawToken);
      }

      recordSecurityEvent(
        'info',
        'admin',
        `User executed verified Claude action "${check.actionType}"`,
        '/api/claude/execute-action'
      );

      res.json({
        ok: true,
        executedAction: check.actionType,
        targetId: typeof body.targetId === 'string' ? body.targetId.slice(0, 120) : '',
        executedAtMs: Date.now(),
        payload: body.payload && typeof body.payload === 'object' ? body.payload : {},
      });
    }
  );

  // --- Super Admin Claude AI Diagnostics & Configuration ---
  router.get('/api/claude/admin/analytics', requireSuperAdminMiddleware, (_req: Request, res: Response) => {
    res.json({
      ...getClaudeAdminAnalytics(),
      models: CLAUDE_MODELS,
    });
  });

  router.post('/api/claude/admin/config', requireSuperAdminMiddleware, (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      activeModel?: unknown;
      enabled?: unknown;
      monthlyTokenBudget?: unknown;
    };

    if (typeof body.activeModel === 'string') {
      const updated = setActiveClaudeModel(body.activeModel);
      if (!updated) {
        res.status(400).json({ error: 'Selected Claude model is not in the supported allowlist.' });
        return;
      }
    }

    if (typeof body.enabled === 'boolean') {
      toggleProviderEnabled('anthropic_claude', body.enabled);
    }

    if (typeof body.monthlyTokenBudget === 'number' && Number.isFinite(body.monthlyTokenBudget)) {
      setClaudeMonthlyTokenBudget(body.monthlyTokenBudget);
    }

    res.json({
      ...getClaudeAdminAnalytics(),
      models: CLAUDE_MODELS,
    });
  });

  router.post(
    '/api/claude/admin/health-check',
    requireSuperAdminMiddleware,
    async (_req: Request, res: Response) => {
      try {
        const provider = await runSafeProviderHealthCheck('anthropic_claude');
        res.json({ provider });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Claude health check failed.',
        });
      }
    }
  );

  return router;
}
