import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  FolderPlus,
  ImagePlus,
  Languages,
  Loader2,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { useFirebaseAuth } from '../../firebase/FirebaseContext';
import {
  clearAiProjectContext,
  loadAiProjectContext,
  saveAiProjectContext,
} from '../../firebase/cloudSync';
import {
  applyClaudeDesignPatchToDocument,
  buildStudioProjectFromClaudeDraft,
  type ClaudeDesignPatchPayload,
} from '../claudeDesignPatch';
import type {
  GenerationJobRecord,
  GraphicDocument,
  MediaAssetItem,
  StudioProject,
  StudioSectionId,
} from '../types';

export type ClaudeAgentId =
  | 'design'
  | 'poster_recreation'
  | 'image_analysis'
  | 'motion_graphics'
  | 'video_editing'
  | 'audio'
  | 'project_management'
  | 'technical_support'
  | 'admin_analytics';

interface ClaudeAgentMeta {
  id: ClaudeAgentId;
  name: string;
  tamilName: string;
  description: string;
  adminOnly: boolean;
}

interface ClaudeStatusResponse {
  configured: boolean;
  enabled: boolean;
  activeModel: string;
  lastStatus: string;
  lastError: string | null;
  agents: ClaudeAgentMeta[];
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  agentId: ClaudeAgentId;
  createdAtMs: number;
  usage?: { inputTokens: number; outputTokens: number; estimatedCostUsd: number };
  proposals?: Array<{ type: string; payload: Record<string, unknown> }>;
}

interface TechmanAiAssistantDrawerProps {
  open: boolean;
  inlineMode?: boolean;
  onClose: () => void;
  activeSection: StudioSectionId;
  activeProject: StudioProject;
  projects: StudioProject[];
  media: MediaAssetItem[];
  jobs: GenerationJobRecord[];
  activeGraphicDoc?: GraphicDocument | null;
  onOpenGraphicDoc: (doc: GraphicDocument) => void;
  onCreateOrOpenProject: (proj: StudioProject, targetSection: StudioSectionId) => void;
  onDeleteProject: (projectId: string) => void;
  onNavigate: (section: StudioSectionId) => void;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

const FALLBACK_AGENTS: ClaudeAgentMeta[] = [
  { id: 'design', name: 'Design Agent', tamilName: 'வடிவமைப்பு முகவர்', description: 'Layout, color & typography critique', adminOnly: false },
  { id: 'poster_recreation', name: 'Poster Recreation Agent', tamilName: 'போஸ்டர் மறுஉருவாக்கம்', description: 'Convert reference poster to layers', adminOnly: false },
  { id: 'image_analysis', name: 'Image Analysis Agent', tamilName: 'பட பகுப்பாய்வு', description: 'Vision & OCR analysis', adminOnly: false },
  { id: 'motion_graphics', name: 'Motion Graphics Agent', tamilName: 'மோஷன் கிராபிக்ஸ்', description: 'Lower thirds & keyframes', adminOnly: false },
  { id: 'video_editing', name: 'Video Editing Assistant', tamilName: 'வீடியோ எடிட்டிங்', description: 'Timeline cuts & pacing', adminOnly: false },
  { id: 'audio', name: 'Audio Assistant', tamilName: 'ஆடியோ உதவியாளர்', description: 'Voiceover & DSP EQ', adminOnly: false },
  { id: 'project_management', name: 'Project Management Agent', tamilName: 'திட்ட மேலாண்மை', description: 'Find & organize projects', adminOnly: false },
  { id: 'technical_support', name: 'Technical Support Agent', tamilName: 'தொழில்நுட்ப உதவி', description: 'Troubleshoot exports & errors', adminOnly: false },
  { id: 'admin_analytics', name: 'Admin Analytics Agent', tamilName: 'நிர்வாக பகுப்பாய்வு', description: 'Super Admin telemetry', adminOnly: true },
];

export function TechmanAiAssistantDrawer({
  open,
  inlineMode = false,
  onClose,
  activeSection,
  activeProject,
  projects,
  media,
  jobs,
  activeGraphicDoc,
  onOpenGraphicDoc,
  onCreateOrOpenProject,
  onDeleteProject,
  onNavigate,
  onNotify,
}: TechmanAiAssistantDrawerProps) {
  const { user, effectiveRole, signInWithGoogle } = useFirebaseAuth();
  const isSuperAdmin = effectiveRole === 'super_admin';

  const [claudeStatus, setClaudeStatus] = useState<ClaudeStatusResponse | null>(null);
  const [language, setLanguage] = useState<'en' | 'ta'>('en');
  const [agentId, setAgentId] = useState<ClaudeAgentId>('design');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [memorySummary, setMemorySummary] = useState('');
  const [approvedDecisions, setApprovedDecisions] = useState<string[]>([]);
  const [inputText, setInputText] = useState('');
  const [attachedImage, setAttachedImage] = useState<{
    name: string;
    mimeType: string;
    base64: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmingToken, setConfirmingToken] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    fetch('/api/claude/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: ClaudeStatusResponse | null) => {
        if (data) setClaudeStatus(data);
      })
      .catch(() => {
        // Ignore network status probe failure
      });
  }, [open]);

  // Load isolated per-user, per-project AI memory from Firestore when project switches
  useEffect(() => {
    if (!open || !user || !user.emailVerified) {
      return;
    }
    let active = true;
    loadAiProjectContext(user, activeProject.id)
      .then((ctx) => {
        if (!active) return;
        if (!ctx) {
          setMessages([]);
          setMemorySummary('');
          setApprovedDecisions([]);
          return;
        }
        setLanguage(ctx.preferredLanguage);
        setMemorySummary(ctx.memorySummary);
        setApprovedDecisions(ctx.approvedDecisions);
        setMessages(
          ctx.recentMessages.map((m, idx) => ({
            id: `ctx-${m.createdAtMs}-${idx}`,
            role: m.role,
            content: m.content,
            agentId: (m.agentId as ClaudeAgentId) || 'design',
            createdAtMs: m.createdAtMs,
          }))
        );
      })
      .catch(() => {
        // Ignore non-fatal memory load failure
      });
    return () => {
      active = false;
    };
  }, [open, user?.uid, activeProject.id]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, busy]);

  const visibleAgents = useMemo(() => {
    const list = claudeStatus?.agents?.length ? claudeStatus.agents : FALLBACK_AGENTS;
    return list.filter((a) => !a.adminOnly || isSuperAdmin);
  }, [claudeStatus, isSuperAdmin]);

  const handleAttachFile = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    if (!file.type.startsWith('image/')) {
      onNotify('Attach a PNG, JPEG, or WebP image (or extracted video frame) for Claude Vision.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const comma = res.indexOf(',');
      if (comma > -1) {
        setAttachedImage({
          name: file.name,
          mimeType: file.type,
          base64: res.slice(comma + 1),
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const persistProjectMemory = async (
    nextMsgs: ChatMessage[],
    nextAgent: ClaudeAgentId,
    nextLang: 'en' | 'ta',
    nextDecisions: string[]
  ) => {
    if (!user || !user.emailVerified) return;
    const compactSummary = nextMsgs
      .slice(-4)
      .map((m) => `${m.role === 'user' ? 'Creator' : 'AI'}: ${m.content.slice(0, 180)}`)
      .join(' | ')
      .slice(0, 1800);
    setMemorySummary(compactSummary);

    try {
      await saveAiProjectContext(user, {
        projectId: activeProject.id,
        projectTitle: activeProject.name,
        preferredLanguage: nextLang,
        activeAgent: nextAgent,
        memorySummary: compactSummary,
        approvedDecisions: nextDecisions,
        recentMessages: nextMsgs.slice(-24).map((m) => ({
          role: m.role,
          content: m.content,
          agentId: m.agentId,
          createdAtMs: m.createdAtMs,
        })),
      });
    } catch {
      // Keep UI responsive if Firestore offline
    }
  };

  const handleClearMemory = async () => {
    setMessages([]);
    setMemorySummary('');
    setApprovedDecisions([]);
    if (user && user.emailVerified) {
      await clearAiProjectContext(user, activeProject.id).catch(() => {});
    }
    onNotify(`Cleared isolated AI memory for "${activeProject.name}".`);
  };

  const sendPrompt = async (customPrompt?: string) => {
    const prompt = (customPrompt ?? inputText).trim();
    if (!prompt || prompt.length < 2) return;

    if (!user) {
      onNotify('Sign in with your verified account to use TECHMAN Claude AI.', 'error');
      return;
    }

    setBusy(true);
    setErrorBanner(null);
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: prompt,
      agentId,
      createdAtMs: Date.now(),
    };
    const nextWithUser = [...messages, userMsg];
    setMessages(nextWithUser);
    if (!customPrompt) setInputText('');

    try {
      const token = await user.getIdToken();
      const graphicDocForSlice =
        activeGraphicDoc ?? (activeProject.toolPayload?.graphicDoc as GraphicDocument | undefined) ?? null;

      // Retrieval-based slice strictly scoped to current user's active project & compact index
      const contextSlice = {
        projectMemorySummary: memorySummary || undefined,
        activeProject: {
          id: activeProject.id,
          name: activeProject.name,
          category: activeProject.category,
          aspectRatio: activeProject.aspectRatio,
          durationSec: activeProject.durationSec,
          studioTool: activeProject.studioTool ?? activeSection,
          sceneCount: activeProject.scenes.length,
          subtitleCount: activeProject.subtitles.length,
          scenesPreview: activeProject.scenes.slice(0, 6).map((s) => ({
            title: s.title,
            durationSec: s.durationSec,
            narration: s.narration.slice(0, 180),
          })),
        },
        projectsIndex: projects.slice(0, 20).map((p) => ({
          id: p.id,
          name: p.name,
          category: p.category,
          studioTool: p.studioTool ?? 'video-editor',
          aspectRatio: p.aspectRatio,
        })),
        activeGraphicDoc: graphicDocForSlice
          ? {
              id: graphicDocForSlice.id,
              title: graphicDocForSlice.title,
              width: graphicDocForSlice.width,
              height: graphicDocForSlice.height,
              backgroundColor: graphicDocForSlice.backgroundColor,
              palette: graphicDocForSlice.palette,
              layers: graphicDocForSlice.layers.slice(0, 20).map((l) => ({
                id: l.id,
                type: l.type,
                name: l.name,
                text: l.text,
                fontFamily: l.fontFamily,
                fontSize: l.fontSize,
                color: l.color,
                backgroundColor: l.backgroundColor,
                x: l.x,
                y: l.y,
                width: l.width,
                height: l.height,
              })),
            }
          : null,
        mediaAssetsIndex: media.slice(0, 15).map((m) => ({
          id: m.id,
          name: m.name,
          kind: m.kind,
        })),
        recentFailedJobs: jobs
          .filter((j) => j.status === 'needs-provider')
          .slice(0, 6)
          .map((j) => ({ title: j.title, kind: j.kind, note: j.note })),
      };

      const resp = await fetch('/api/claude/assist', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          prompt,
          agentId,
          language,
          activeSection,
          history: messages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
          contextSlice,
          images: attachedImage
            ? [
                {
                  mimeType: attachedImage.mimeType,
                  base64: attachedImage.base64,
                  label: attachedImage.name,
                },
              ]
            : [],
        }),
      });

      const data = (await resp.json()) as {
        error?: string;
        reply?: string;
        agentId?: ClaudeAgentId;
        usage?: { inputTokens: number; outputTokens: number; estimatedCostUsd: number };
        proposals?: Array<{ type: string; payload: Record<string, unknown> }>;
      };

      if (!resp.ok || !data.reply) {
        throw new Error(data.error || 'TECHMAN AI request failed.');
      }

      setAttachedImage(null);
      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: data.reply,
        agentId: data.agentId || agentId,
        createdAtMs: Date.now(),
        usage: data.usage,
        proposals: data.proposals,
      };
      const updated = [...nextWithUser, assistantMsg];
      setMessages(updated);
      void persistProjectMemory(updated, agentId, language, approvedDecisions);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach Claude AI service.';
      setErrorBanner(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleApplyDesignPatch = (patch: ClaudeDesignPatchPayload) => {
    const baseDoc =
      activeGraphicDoc ?? (activeProject.toolPayload?.graphicDoc as GraphicDocument | undefined);
    if (!baseDoc) {
      onNotify('Open a template or document in Graphic Design Studio first.', 'error');
      return;
    }
    const nextDoc = applyClaudeDesignPatchToDocument(baseDoc, patch);
    onOpenGraphicDoc(nextDoc);
    const nextDecisions = [...approvedDecisions, `Applied patch: ${patch.summary || 'Design update'}`].slice(-20);
    setApprovedDecisions(nextDecisions);
    void persistProjectMemory(messages, agentId, language, nextDecisions);
  };

  const handleConfirmSensitiveAction = async (payload: Record<string, unknown>) => {
    if (!user) return;
    const token = String(payload.confirmationToken || '');
    const actionType = String(payload.actionType || '');
    const targetId = String(payload.targetId || activeProject.id);
    setConfirmingToken(token);

    try {
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/claude/execute-action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          actionType,
          targetId,
          confirmed: true,
          confirmationToken: token,
          payload,
        }),
      });
      const data = (await resp.json()) as { ok?: boolean; error?: string; executedAction?: string };
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'Confirmation failed.');
      }
      if (actionType === 'delete_project' && targetId) {
        onDeleteProject(targetId);
      }
      onNotify(`Confirmed & executed "${actionType}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Action confirmation failed.', 'error');
    } finally {
      setConfirmingToken(null);
    }
  };

  if (!open && !inlineMode) return null;

  const quickStarters =
    language === 'ta'
      ? [
          { label: 'வடிவமைப்பை ஆய்வு செய்', prompt: 'தற்போதைய வடிவமைப்பில் உள்ள குறைகளை ஆய்வு செய்து எழுத்துரு மற்றும் வண்ணங்களை மேம்படுத்தவும்.' },
          { label: 'Reels ஸ்கிரிப்ட் உருவாக்கு', prompt: 'இந்த திட்டத்திற்கு 30 வினாடி Instagram Reel ஸ்கிரிப்ட் மற்றும் எடிட்டிங் workflow உருவாக்கவும்.' },
          { label: 'பிழைகளை சரிபார்', prompt: 'எனது சமீபத்திய Render அல்லது Export பிழைகளை ஆராய்ந்து தீர்வுகளை கூறவும்.' },
        ]
      : [
          { label: 'Critique Active Design', prompt: 'Audit the active graphic design layout, fix typography hierarchy, and propose editable layer improvements.' },
          { label: 'Build Reel Workflow', prompt: 'Create a high-retention 30s Instagram Reel workflow and export preset for this project.' },
          { label: 'Draft Poster Project', prompt: 'Create an editable 1080x1350 modern studio promotional poster draft in Graphic Design Studio.' },
        ];

  const panelBody = (
    <div
      className={
        inlineMode
          ? 'flex min-h-[640px] h-[calc(100vh-220px)] w-full flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#17181C] text-white'
          : 'flex h-full w-full max-w-[520px] flex-col border-l border-white/[0.08] bg-[#17181C] text-white shadow-2xl'
      }
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#3B82F6]/15 border border-[#3B82F6]/35 text-[#3B82F6] shrink-0">
            <Bot className="h-4 w-4" />
          </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-white truncate">TECHMAN AI</h2>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-mono ${
                    claudeStatus?.configured
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                  }`}
                >
                  {claudeStatus?.configured ? 'Claude Live' : 'Key Unset'}
                </span>
              </div>
              <p className="text-[11px] text-white/55 truncate">
                Project: {activeProject.name} · {claudeStatus?.activeModel || 'claude-sonnet-4-20250514'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setLanguage((l) => (l === 'en' ? 'ta' : 'en'))}
              className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-white/10 cursor-pointer"
              title="Toggle English / Tamil"
            >
              <Languages className="h-3.5 w-3.5 text-[#3B82F6]" />
              <span>{language === 'ta' ? 'தமிழ்' : 'EN'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleClearMemory()}
              className="rounded-lg border border-white/12 bg-white/5 p-1.5 text-white/70 hover:text-white cursor-pointer"
              title="Clear Project AI Context"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
            {!inlineMode && (
              <button
                type="button"
                aria-label="Close TECHMAN AI"
                onClick={onClose}
                className="rounded-lg border border-white/12 bg-white/5 p-1.5 text-white/75 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Agent Selector + Honest Configuration Notice */}
        <div className="border-b border-white/[0.08] bg-[#101114] px-4 py-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="claude-agent-select" className="text-[11px] font-medium text-[#A1A1AA]">
              {language === 'ta' ? 'சிறப்பு AI முகவர்' : 'Specialized Agent'}
            </label>
            <span className="text-[10px] font-mono text-[#A1A1AA]">
              Retrieval-scoped · User Isolated
            </span>
          </div>
          <select
            id="claude-agent-select"
            value={agentId}
            onChange={(e) => setAgentId(e.target.value as ClaudeAgentId)}
            className="w-full rounded-lg border border-white/12 bg-[#17181C] px-3 py-2 text-xs text-white"
          >
            {visibleAgents.map((ag) => (
              <option key={ag.id} value={ag.id}>
                {language === 'ta' ? `${ag.tamilName} (${ag.name})` : `${ag.name} — ${ag.description}`}
              </option>
            ))}
          </select>

          {!user && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              <span>Sign in to use authenticated Claude AI agents & isolated project memory.</span>
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="rounded-md bg-[#3B82F6] px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer shrink-0"
              >
                Sign In
              </button>
            </div>
          )}

          {claudeStatus && !claudeStatus.configured && (
            <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
              <strong>ANTHROPIC_API_KEY</strong> is not configured on the server yet. Add it in Settings &rarr; Secrets to enable live Anthropic Claude responses.
            </div>
          )}
        </div>

        {/* Conversation Feed */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 techman-scroll">
          {messages.length === 0 && (
            <div className="space-y-4 rounded-xl border border-white/[0.08] bg-[#101114] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Sparkles className="h-4 w-4 text-[#8B5CF6]" />
                <span>
                  {language === 'ta'
                    ? 'TECHMAN AI உதவியாளருக்கு வரவேற்கிறோம்'
                    : 'Welcome to TECHMAN AI Central Intelligence'}
                </span>
              </div>
              <p className="text-xs text-[#A1A1AA] leading-relaxed">
                {language === 'ta'
                  ? 'தமிழ் மற்றும் ஆங்கிலத்தில் உங்கள் போஸ்டர் வடிவமைப்பு, மோஷன் கிராபிக்ஸ், வீடியோ எடிட்டிங், ஆடியோ மற்றும் திட்டங்களை மேம்படுத்த உதவும்.'
                  : 'Ask in English or Tamil to critique designs, rebuild posters as editable layers, craft motion/video workflows, analyze images, or inspect errors cleanly.'}
              </p>
              <div className="flex flex-wrap gap-2">
                {quickStarters.map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => void sendPrompt(q.prompt)}
                    className="rounded-lg border border-white/12 bg-[#17181C] px-2.5 py-1.5 text-[11px] font-medium text-white/85 hover:bg-[#25262B] hover:border-[#3B82F6]/50 cursor-pointer text-left"
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`rounded-xl border p-3.5 text-xs space-y-2.5 ${
                msg.role === 'user'
                  ? 'ml-6 border-[#3B82F6]/35 bg-[#3B82F6]/12 text-white'
                  : 'mr-4 border-white/[0.08] bg-[#101114] text-white/90'
              }`}
            >
              <div className="flex items-center justify-between text-[10px] text-white/50">
                <span className="font-semibold uppercase tracking-wider">
                  {msg.role === 'user' ? 'Creator' : `Claude (${msg.agentId})`}
                </span>
                {msg.usage && (
                  <span className="font-mono tabular-nums">
                    {msg.usage.inputTokens + msg.usage.outputTokens} tok · ${msg.usage.estimatedCostUsd.toFixed(4)}
                  </span>
                )}
              </div>

              <div className="whitespace-pre-wrap leading-relaxed">{msg.content}</div>

              {Array.isArray(msg.proposals) &&
                msg.proposals.map((prop, pIdx) => {
                  if (prop.type === 'propose_editable_design_patch') {
                    const patch = prop.payload as ClaudeDesignPatchPayload;
                    return (
                      <div
                        key={pIdx}
                        className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-3 space-y-2"
                      >
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
                          <Wand2 className="h-3.5 w-3.5" />
                          <span>Editable Design Patch Ready</span>
                        </div>
                        <p className="text-[11px] text-white/80">{patch.summary}</p>
                        <button
                          type="button"
                          onClick={() => handleApplyDesignPatch(patch)}
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                        >
                          Apply Editable Layers to Design Studio
                        </button>
                      </div>
                    );
                  }

                  if (prop.type === 'create_studio_project_draft') {
                    const draft = prop.payload as Parameters<typeof buildStudioProjectFromClaudeDraft>[0];
                    return (
                      <div
                        key={pIdx}
                        className="rounded-lg border border-[#7C3AED]/40 bg-[#7C3AED]/10 p-3 space-y-2"
                      >
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#C4B5FD]">
                          <FolderPlus className="h-3.5 w-3.5" />
                          <span>Studio Project Draft: {draft.name}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const built = buildStudioProjectFromClaudeDraft(draft);
                            if (built.graphicDoc) {
                              onOpenGraphicDoc(built.graphicDoc);
                            }
                            onCreateOrOpenProject(built.project, built.targetSection);
                          }}
                          className="rounded-lg bg-[#7C3AED] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#6D28D9] cursor-pointer"
                        >
                          Create &amp; Open in {draft.studioTool || 'Studio'}
                        </button>
                      </div>
                    );
                  }

                  if (prop.type === 'create_editing_workflow') {
                    const steps = Array.isArray(prop.payload.steps)
                      ? (prop.payload.steps as Array<{ stage?: string; instruction?: string }>)
                      : [];
                    return (
                      <div
                        key={pIdx}
                        className="rounded-lg border border-sky-500/35 bg-sky-500/10 p-3 space-y-2"
                      >
                        <p className="text-[11px] font-semibold text-sky-300">
                          Workflow: {String(prop.payload.title || 'Production Plan')}
                        </p>
                        <ul className="space-y-1 text-[11px] text-white/80 list-disc pl-4">
                          {steps.slice(0, 6).map((s, si) => (
                            <li key={si}>
                              <strong>{s.stage}:</strong> {s.instruction}
                            </li>
                          ))}
                        </ul>
                        <button
                          type="button"
                          onClick={() => onNavigate('video-editor')}
                          className="rounded-lg border border-sky-400/40 bg-sky-500/20 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                        >
                          Open Video Editor
                        </button>
                      </div>
                    );
                  }

                  if (prop.type === 'request_confirmed_action') {
                    const token = String(prop.payload.confirmationToken || '');
                    return (
                      <div
                        key={pIdx}
                        className="rounded-lg border border-red-500/45 bg-red-950/35 p-3 space-y-2"
                      >
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-red-300">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>{String(prop.payload.title || 'Explicit Confirmation Required')}</span>
                        </div>
                        <p className="text-[11px] text-white/80">
                          {String(prop.payload.warningSummary || '')}
                        </p>
                        <button
                          type="button"
                          disabled={confirmingToken === token}
                          onClick={() => void handleConfirmSensitiveAction(prop.payload)}
                          className="rounded-lg bg-[#3B82F6] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#2563EB] disabled:opacity-50 cursor-pointer"
                        >
                          {confirmingToken === token ? 'Executing...' : 'Confirm & Execute Action'}
                        </button>
                      </div>
                    );
                  }

                  return null;
                })}
            </div>
          ))}

          {busy && (
            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#10121A] p-3 text-xs text-white/70">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#3B82F6]" />
              <span>{language === 'ta' ? 'Claude சிந்திக்கிறது...' : 'Claude is analyzing your project...'}</span>
            </div>
          )}

          {errorBanner && (
            <div className="rounded-xl border border-red-500/40 bg-red-950/40 p-3 text-xs text-red-200">
              {errorBanner}
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {/* Input Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendPrompt();
          }}
          className="border-t border-white/[0.08] bg-[#101114] p-3.5 space-y-2.5"
        >
          {attachedImage && (
            <div className="flex items-center justify-between rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] text-white/85">
              <span className="inline-flex items-center gap-1.5 truncate">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <span className="truncate">{attachedImage.name}</span>
              </span>
              <button
                type="button"
                onClick={() => setAttachedImage(null)}
                className="text-white/60 hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="flex items-end gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={(e) => handleAttachFile(e.target.files)}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Attach image or video frame for Claude Vision"
              className="rounded-xl border border-white/12 bg-white/5 p-2.5 text-white/75 hover:text-white cursor-pointer shrink-0"
            >
              <ImagePlus className="h-4 w-4" />
            </button>
            <textarea
              rows={2}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void sendPrompt();
                }
              }}
              placeholder={
                language === 'ta'
                  ? 'தமிழில் அல்லது English-ல் உங்கள் கோரிக்கையை எழுதுங்கள்...'
                  : 'Ask TECHMAN AI (English or தமிழ்) to critique, generate layers, or fix workflows...'
              }
              className="flex-1 resize-none rounded-xl border border-white/12 bg-[#17181C] px-3 py-2 text-xs text-white placeholder:text-white/40 focus:border-[#3B82F6]/60 focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy || !inputText.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#3B82F6] px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-[#2563EB] disabled:opacity-45 cursor-pointer shrink-0"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex items-center justify-between text-[10px] text-[#A1A1AA]">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3 w-3 text-emerald-400" />
              <span>Isolated per-project memory · Zero exposed secrets</span>
            </span>
            <span>Enter to send</span>
          </div>
        </form>
      </div>
  );

  if (inlineMode) {
    return panelBody;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-label="TECHMAN AI Assistant"
    >
      {panelBody}
    </div>
  );
}
