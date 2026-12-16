import { Suspense, lazy, useEffect, useState } from 'react';
import {
  AudioWaveform,
  Bot,
  Captions,
  Clapperboard,
  CreditCard,
  Film,
  FolderKanban,
  Frame,
  History,
  Layers,
  LayoutDashboard,
  LayoutTemplate,
  Library,
  Loader2,
  Mail,
  Menu,
  MessageCircle,
  Mic,
  PanelLeftClose,
  PanelLeftOpen,
  PenTool,
  ScanSearch,
  Scissors,
  Settings,
  Shapes,
  ShieldCheck,
  Sparkles,
  Type,
  UserCheck,
  Video,
  Wand2,
  X,
} from 'lucide-react';
import { useFirebaseAuth } from '../../firebase/FirebaseContext';
import { formatTierBadgeLabel } from '../../firebase/cloudSync';
import {
  DEFAULT_ADMIN_SUPPORT,
  DEFAULT_PROVIDERS,
  DEFAULT_WORKSPACE_PREFS,
  INITIAL_PROJECTS,
  INITIAL_STARTER_MEDIA,
  NAV_SECTIONS,
  PRIMARY_SIDEBAR_SECTIONS,
  STUDIO_MEDIA_ASSETS,
  SUB_TOOL_PARENT_MAP,
  type UnifiedTemplateItem,
} from '../data';
import {
  buildWhatsappChatUrl,
  deleteMediaBlob,
  loadMediaBlob,
  saveMediaBlob,
  storageApi,
} from '../storage';
import type {
  AdminSupportConfig,
  AiProviderConfig,
  ExperienceMode,
  GenerationJobRecord,
  GraphicDocument,
  MediaAssetItem,
  ServerIntegrationSnapshot,
  StudioProject,
  StudioSectionId,
  SubtitleCue,
  VoiceGender,
  VoiceLanguage,
  WorkspacePreferences,
} from '../types';
import { DashboardView } from './DashboardView';
import { TechmanAiAssistantDrawer } from './TechmanAiAssistantDrawer';

const AccountBillingView = lazy(() =>
  import('./AccountBillingView').then((m) => ({ default: m.AccountBillingView }))
);
const AdminPanelView = lazy(() =>
  import('./AdminPanelView').then((m) => ({ default: m.AdminPanelView }))
);
const AiAssistantView = lazy(() =>
  import('./AiAssistantView').then((m) => ({ default: m.AiAssistantView }))
);
const AiManagerView = lazy(() =>
  import('./AiManagerView').then((m) => ({ default: m.AiManagerView }))
);
const AudioStudioView = lazy(() =>
  import('./AudioStudioView').then((m) => ({ default: m.AudioStudioView }))
);
const AvatarVideosView = lazy(() =>
  import('./AvatarVideosView').then((m) => ({ default: m.AvatarVideosView }))
);
const CaptionStudioView = lazy(() =>
  import('./CaptionStudioView').then((m) => ({ default: m.CaptionStudioView }))
);
const GenerationHistoryView = lazy(() =>
  import('./GenerationHistoryView').then((m) => ({ default: m.GenerationHistoryView }))
);
const GraphicDesignStudioView = lazy(() =>
  import('./GraphicDesignStudioView').then((m) => ({ default: m.GraphicDesignStudioView }))
);
const ImageGeneratorView = lazy(() =>
  import('./ImageGeneratorView').then((m) => ({ default: m.ImageGeneratorView }))
);
const ImageToVideoView = lazy(() =>
  import('./ImageToVideoView').then((m) => ({ default: m.ImageToVideoView }))
);
const KineticTypographyView = lazy(() =>
  import('./KineticTypographyView').then((m) => ({ default: m.KineticTypographyView }))
);
const MediaLibraryView = lazy(() =>
  import('./MediaLibraryView').then((m) => ({ default: m.MediaLibraryView }))
);
const MotionGraphicsStudioView = lazy(() =>
  import('./MotionGraphicsStudioView').then((m) => ({ default: m.MotionGraphicsStudioView }))
);
const MyProjectsView = lazy(() =>
  import('./MyProjectsView').then((m) => ({ default: m.MyProjectsView }))
);
const PosterEditorView = lazy(() =>
  import('./PosterEditorView').then((m) => ({ default: m.PosterEditorView }))
);
const ReelsShortsView = lazy(() =>
  import('./ReelsShortsView').then((m) => ({ default: m.ReelsShortsView }))
);
const ReferenceReconstructView = lazy(() =>
  import('./ReferenceReconstructView').then((m) => ({ default: m.ReferenceReconstructView }))
);
const ScriptToVideoView = lazy(() =>
  import('./ScriptToVideoView').then((m) => ({ default: m.ScriptToVideoView }))
);
const SettingsView = lazy(() =>
  import('./SettingsView').then((m) => ({ default: m.SettingsView }))
);
const StoryGeneratorView = lazy(() =>
  import('./StoryGeneratorView').then((m) => ({ default: m.StoryGeneratorView }))
);
const SubtitleGeneratorView = lazy(() =>
  import('./SubtitleGeneratorView').then((m) => ({ default: m.SubtitleGeneratorView }))
);
const TextToVideoView = lazy(() =>
  import('./TextToVideoView').then((m) => ({ default: m.TextToVideoView }))
);
const VideoEditorView = lazy(() =>
  import('./VideoEditorView').then((m) => ({ default: m.VideoEditorView }))
);
const VoiceStudioView = lazy(() =>
  import('./VoiceStudioView').then((m) => ({ default: m.VoiceStudioView }))
);

const SECTION_ICONS: Record<StudioSectionId, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  'image-to-video': Clapperboard,
  'script-to-video': Layers,
  'story-generator': Sparkles,
  'image-generator': Wand2,
  'graphic-design': PenTool,
  'poster-editor': Frame,
  'reference-reconstruct': ScanSearch,
  'text-to-video': Video,
  'kinetic-typography': Type,
  'motion-graphics': Shapes,
  'voice-studio': Mic,
  'audio-studio': AudioWaveform,
  'video-editor': Scissors,
  'avatar-studio': UserCheck,
  'reels-shorts': Film,
  'caption-studio': Captions,
  'subtitle-generator': Captions,
  'ai-assistant': Bot,
  'my-projects': FolderKanban,
  'media-library': Library,
  templates: LayoutTemplate,
  'generation-history': History,
  settings: Settings,
  'account-billing': CreditCard,
  'admin-panel': ShieldCheck,
  'ai-manager': Bot,
};

const VALID_SECTION_IDS = new Set<StudioSectionId>(NAV_SECTIONS.map((s) => s.id));

function readInitialSectionFromHash(): StudioSectionId {
  if (typeof window === 'undefined') return 'dashboard';
  const raw = window.location.hash.replace(/^#\/?/, '').trim() as StudioSectionId;
  return VALID_SECTION_IDS.has(raw) ? raw : 'dashboard';
}

export function TechmanVideoStudioApp() {
  const [activeSection, setActiveSection] = useState<StudioSectionId>(() =>
    readInitialSectionFromHash()
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('techman_sidebar_collapsed_v1') === 'true';
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [projects, setProjects] = useState<StudioProject[]>(() =>
    storageApi.loadProjects(INITIAL_PROJECTS)
  );
  const [activeProjectId, setActiveProjectId] = useState<string>(
    () => storageApi.loadProjects(INITIAL_PROJECTS)[0]?.id ?? INITIAL_PROJECTS[0].id
  );
  const [jobs, setJobs] = useState<GenerationJobRecord[]>(() => storageApi.loadJobs([]));
  const [media, setMedia] = useState<MediaAssetItem[]>(() => {
    const saved = storageApi.loadMediaMeta([]);
    if (saved.length === 0) return INITIAL_STARTER_MEDIA;
    const starterIds = new Set(INITIAL_STARTER_MEDIA.map((s) => s.id));
    const userUploads = saved.filter((m) => !starterIds.has(m.id));
    return [...INITIAL_STARTER_MEDIA, ...userUploads];
  });
  const { user, effectiveRole, effectivePlanTier, entitlements } = useFirebaseAuth();
  const [selectedImageForVideo, setSelectedImageForVideo] = useState<MediaAssetItem | null>(null);
  const [pendingGraphicDoc, setPendingGraphicDoc] = useState<GraphicDocument | null>(null);
  const [providers, setProviders] = useState<AiProviderConfig[]>(() =>
    storageApi.loadProviders(DEFAULT_PROVIDERS)
  );
  const [adminConfig, setAdminConfig] = useState<AdminSupportConfig>(() =>
    storageApi.loadAdmin(DEFAULT_ADMIN_SUPPORT)
  );
  const [workspacePrefs, setWorkspacePrefs] = useState<WorkspacePreferences>(() =>
    storageApi.loadPrefs(DEFAULT_WORKSPACE_PREFS)
  );
  const [experienceMode, setExperienceMode] = useState<ExperienceMode>(() =>
    storageApi.loadMode(DEFAULT_WORKSPACE_PREFS.experienceMode ?? 'beginner')
  );
  const [monthlyExports, setMonthlyExports] = useState(() =>
    storageApi.loadMonthlyExportCount()
  );

  const [serverSnapshot, setServerSnapshot] = useState<ServerIntegrationSnapshot>({
    geminiConfigured: false,
    claudeConfigured: false,
    elevenlabsConfigured: false,
    instagramConnected: false,
    whatsappConnected: false,
    githubConnected: false,
    ffmpegAvailable: false,
  });

  const [aiAssistantOpen, setAiAssistantOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: 'info' | 'error' } | null>(null);

  const notify = (message: string, tone: 'info' | 'error' = 'info') => {
    setToast({ message, tone });
    setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 4500);
  };

  const navigateTo = (section: StudioSectionId) => {
    setActiveSection(section);
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined' && window.location.hash !== `#/${section}`) {
      window.location.hash = `#/${section}`;
    }
  };

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('techman_sidebar_collapsed_v1', String(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  };

  // Sync browser back/forward hash navigation
  useEffect(() => {
    const onHashChange = () => {
      const next = readInitialSectionFromHash();
      setActiveSection(next);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Load real server readiness flags + hydrate IndexedDB media blobs
  useEffect(() => {
    let mounted = true;
    void Promise.allSettled([
      fetch('/api/integrations/status').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/export/capabilities').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/github/status').then((r) => (r.ok ? r.json() : null)),
    ]).then(([integRes, capRes, ghRes]) => {
      if (!mounted) return;
      const integ = integRes.status === 'fulfilled' ? integRes.value : null;
      const cap = capRes.status === 'fulfilled' ? capRes.value : null;
      const gh = ghRes.status === 'fulfilled' ? ghRes.value : null;
      setServerSnapshot({
        geminiConfigured: Boolean(integ?.gemini?.configured ?? false),
        claudeConfigured: Boolean(integ?.claude?.configured ?? false),
        elevenlabsConfigured: Boolean(integ?.elevenlabs?.configured),
        instagramConnected: Boolean(integ?.instagram?.connected),
        whatsappConnected: Boolean(integ?.whatsapp?.connected),
        githubConnected: Boolean(gh?.connected),
        ffmpegAvailable: Boolean(cap?.ffmpegAvailable),
      });
    });

    const currentNonStarter = media.filter((m) => !m.isStarter && !m.url);
    if (currentNonStarter.length > 0) {
      void Promise.all(
        currentNonStarter.map(async (item) => {
          const blob = await loadMediaBlob(item.id);
          return blob ? { id: item.id, url: URL.createObjectURL(blob) } : null;
        })
      ).then((hydrated) => {
        if (!mounted) return;
        const urlMap = new Map(
          hydrated.filter((h): h is { id: string; url: string } => Boolean(h)).map((h) => [h.id, h.url])
        );
        if (urlMap.size > 0) {
          setMedia((prev) => prev.map((m) => (urlMap.has(m.id) ? { ...m, url: urlMap.get(m.id)! } : m)));
        }
      });
    }

    return () => {
      mounted = false;
    };
  }, []);

  // Persist workspace state
  useEffect(() => {
    storageApi.saveProjects(projects);
  }, [projects]);

  useEffect(() => {
    storageApi.saveJobs(jobs);
  }, [jobs]);

  useEffect(() => {
    storageApi.saveMediaMeta(media.filter((m) => !m.isStarter));
  }, [media]);

  useEffect(() => {
    storageApi.saveProviders(providers);
  }, [providers]);

  useEffect(() => {
    storageApi.saveAdmin(adminConfig);
  }, [adminConfig]);

  useEffect(() => {
    storageApi.savePrefs(workspacePrefs);
  }, [workspacePrefs]);

  useEffect(() => {
    storageApi.saveMode(experienceMode);
  }, [experienceMode]);

  const tierExportLimit = entitlements.monthlyExports;
  const isUnlimitedPlan = effectiveRole === 'super_admin' || tierExportLimit < 0;

  const checkAndRecordExport = (): boolean => {
    if (!isUnlimitedPlan && tierExportLimit >= 0 && monthlyExports.count >= tierExportLimit) {
      notify(
        `${formatTierBadgeLabel(effectivePlanTier, effectiveRole)} monthly limit reached (${monthlyExports.count}/${tierExportLimit} exports). Upgrade in Account & Billing for higher or unlimited exports.`,
        'error'
      );
      return false;
    }
    const updated = storageApi.incrementMonthlyExportCount();
    setMonthlyExports(updated);
    return true;
  };

  const handleOpenTemplate = (tpl: UnifiedTemplateItem) => {
    if (tpl.targetTool === 'graphic-design' && tpl.graphicDoc) {
      setPendingGraphicDoc({
        ...tpl.graphicDoc,
        id: `tpl-${tpl.id}-${Date.now()}`,
        updatedAt: new Date().toISOString(),
      });
      navigateTo('graphic-design');
      notify(`Opened "${tpl.title}" in Graphic Design Studio.`);
      return;
    }
    if (tpl.targetTool === 'motion-graphics' && tpl.motionConfig) {
      const now = new Date().toISOString();
      const proj: StudioProject = {
        id: `proj-mg-tpl-${Date.now()}`,
        name: tpl.title,
        category: tpl.category,
        aspectRatio: tpl.motionConfig.aspectRatio,
        durationSec: tpl.motionConfig.durationSec,
        thumbnailUrl: STUDIO_MEDIA_ASSETS.heroBackdrop,
        mood: 'Dark Dramatic',
        musicTrack: 'None',
        musicVolumePct: 0,
        voiceLanguage: 'english',
        voiceGender: 'male',
        voiceSpeed: 1,
        scenes: [],
        subtitles: [],
        overlays: [],
        studioTool: 'motion-graphics',
        toolPayload: { ...tpl.motionConfig },
        createdAt: now,
        updatedAt: now,
      };
      upsertProject(proj, true);
      navigateTo('motion-graphics');
      notify(`Opened "${tpl.title}" in Motion Graphics Studio.`);
      return;
    }
    if (tpl.targetTool === 'video-editor' && tpl.videoTemplate) {
      const now = new Date().toISOString();
      const vt = tpl.videoTemplate;
      const proj: StudioProject = {
        id: `proj-vid-tpl-${Date.now()}`,
        name: vt.name,
        category: vt.category,
        aspectRatio: vt.aspectRatio,
        durationSec: 8,
        thumbnailUrl: vt.mediaUrl,
        mood: 'Dark Dramatic',
        musicTrack: 'Cinematic Pulse',
        musicVolumePct: 24,
        voiceLanguage: 'english',
        voiceGender: 'male',
        voiceSpeed: 1,
        scenes: [
          {
            id: `vsc-1-${Date.now()}`,
            index: 1,
            title: 'Opening Hook',
            narration: vt.narration,
            visualPrompt: vt.headline,
            imagePrompt: vt.headline,
            videoPrompt: vt.headline,
            durationSec: 4,
            trimStartSec: 0,
            trimEndSec: 4,
            transition: 'Crossfade',
            effect: 'Vignette',
            mediaUrl: vt.mediaUrl,
            overlayText: vt.headline,
          },
          {
            id: `vsc-2-${Date.now()}`,
            index: 2,
            title: 'Feature Showcase',
            narration: 'Customize transitions, color grade, and Picture-in-Picture overlay.',
            visualPrompt: 'Studio editing showcase',
            imagePrompt: 'Creative editing timeline',
            videoPrompt: 'Slow push in',
            durationSec: 4,
            trimStartSec: 0,
            trimEndSec: 4,
            transition: 'Slide Left',
            effect: 'Cinema Letterbox',
            mediaUrl: STUDIO_MEDIA_ASSETS.cyberWorkstation,
            overlayText: 'TECHMAN PRO TIMELINE',
          },
        ],
        subtitles: [
          { id: 'vsub-1', startSec: 0, endSec: 4, text: vt.narration },
          { id: 'vsub-2', startSec: 4, endSec: 8, text: 'Customize transitions, color grade, and PiP overlay.' },
        ],
        overlays: [],
        createdAt: now,
        updatedAt: now,
      };
      upsertProject(proj, true);
      navigateTo('video-editor');
      notify(`Opened "${tpl.title}" in Video Editor.`);
    }
  };

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? projects[0] ?? INITIAL_PROJECTS[0];

  const logJob = (job: GenerationJobRecord) => {
    setJobs((prev) => [job, ...prev].slice(0, 60));
  };

  const upsertProject = (proj: StudioProject, activate = true) => {
    setProjects((prev) => {
      const exists = prev.some((p) => p.id === proj.id);
      if (exists) return prev.map((p) => (p.id === proj.id ? proj : p));
      return [proj, ...prev];
    });
    if (activate) setActiveProjectId(proj.id);
  };

  const handleSaveAsProject = (proj: StudioProject) => {
    upsertProject(proj, true);
    notify(`Saved project "${proj.name}".`);
  };

  const handleOpenProject = (id: string) => {
    const target = projects.find((p) => p.id === id);
    setActiveProjectId(id);
    if (target?.studioTool && VALID_SECTION_IDS.has(target.studioTool)) {
      navigateTo(target.studioTool);
      return;
    }
    navigateTo('video-editor');
  };

  const handleSendToEditor = (proj: StudioProject) => {
    upsertProject(proj, true);
    navigateTo('video-editor');
    notify(`Loaded "${proj.name}" into AI Video Editor.`);
  };

  const handleSendToScriptPipeline = (proj: StudioProject) => {
    upsertProject(proj, true);
    navigateTo('script-to-video');
    notify(`Loaded "${proj.name}" into Script to Video.`);
  };

  const handleUploadMedia = async (files: FileList) => {
    const added: MediaAssetItem[] = [];
    for (const file of Array.from(files)) {
      const id = `media-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const kind: MediaAssetItem['kind'] = file.type.startsWith('video/')
        ? 'video'
        : file.type.startsWith('audio/')
          ? 'audio'
          : 'image';
      await saveMediaBlob(id, file);
      added.push({
        id,
        name: file.name,
        kind,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        url: URL.createObjectURL(file),
        createdAt: new Date().toISOString(),
      });
    }
    setMedia((prev) => [...added, ...prev]);
    notify(`Added ${added.length} asset${added.length === 1 ? '' : 's'} to Media Library.`);
  };

  const handleSaveGeneratedMedia = async (
    name: string,
    dataUrlOrObjectUrl: string,
    mimeType: string
  ): Promise<MediaAssetItem> => {
    const id = `media-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    let blob: Blob;
    try {
      const fetched = await fetch(dataUrlOrObjectUrl);
      blob = await fetched.blob();
    } catch {
      blob = new Blob([], { type: mimeType });
    }
    await saveMediaBlob(id, blob);
    const localUrl = URL.createObjectURL(blob);
    const asset: MediaAssetItem = {
      id,
      name,
      kind: 'image',
      mimeType,
      sizeBytes: blob.size || 1024,
      url: localUrl || dataUrlOrObjectUrl,
      createdAt: new Date().toISOString(),
    };
    setMedia((prev) => [asset, ...prev]);
    notify(`Saved "${name}" to Media Library.`);
    return asset;
  };

  const handleDeleteMedia = (id: string) => {
    setMedia((prev) => {
      const target = prev.find((m) => m.id === id);
      if (target?.url?.startsWith('blob:')) {
        URL.revokeObjectURL(target.url);
      }
      return prev.filter((m) => m.id !== id);
    });
    void deleteMediaBlob(id);
    notify('Removed media asset.');
  };

  const handleAttachVoice = (
    audioUrl: string,
    language: VoiceLanguage,
    gender: VoiceGender,
    speed: number
  ) => {
    upsertProject(
      {
        ...activeProject,
        voiceAudioUrl: audioUrl,
        voiceLanguage: language,
        voiceGender: gender,
        voiceSpeed: speed,
        updatedAt: new Date().toISOString(),
      },
      true
    );
    navigateTo('video-editor');
    notify('Audio track attached to active project.');
  };

  const handleApplySubtitles = (cues: SubtitleCue[]) => {
    upsertProject(
      {
        ...activeProject,
        subtitles: cues,
        updatedAt: new Date().toISOString(),
      },
      true
    );
    notify('Subtitles synced to active project.');
  };

  const activeNavItem = NAV_SECTIONS.find((n) => n.id === activeSection) ?? NAV_SECTIONS[0];
  const highlightedSidebarId = SUB_TOOL_PARENT_MAP[activeSection] ?? activeSection;
  const whatsappUrl = buildWhatsappChatUrl(
    adminConfig.whatsappNumber,
    'Hello TECHMAN AI Video Studio support, I would like assistance.'
  );

  // Contextual sub-navigation links shown cleanly inside multi-tool workspaces
  const contextualSubTools: Array<{ id: StudioSectionId; label: string }> | null = (() => {
    if (
      activeSection === 'video-editor' ||
      activeSection === 'text-to-video' ||
      activeSection === 'reels-shorts' ||
      activeSection === 'avatar-studio' ||
      activeSection === 'caption-studio' ||
      activeSection === 'subtitle-generator'
    ) {
      return [
        { id: 'video-editor', label: 'Timeline Editor' },
        { id: 'text-to-video', label: 'Text to Video' },
        { id: 'reels-shorts', label: 'Reels & Shorts' },
        { id: 'avatar-studio', label: 'AI Avatar' },
        { id: 'caption-studio', label: 'Caption Studio' },
        { id: 'subtitle-generator', label: 'Subtitles' },
      ];
    }
    if (activeSection === 'motion-graphics' || activeSection === 'kinetic-typography') {
      return [
        { id: 'motion-graphics', label: 'Motion Graphics' },
        { id: 'kinetic-typography', label: 'Kinetic Typography' },
      ];
    }
    if (activeSection === 'audio-studio' || activeSection === 'voice-studio') {
      return [
        { id: 'audio-studio', label: 'Audio & DSP Rack' },
        { id: 'voice-studio', label: 'AI Voice Studio' },
      ];
    }
    if (activeSection === 'my-projects' || activeSection === 'generation-history') {
      return [
        { id: 'my-projects', label: 'My Projects' },
        { id: 'generation-history', label: 'Generation History' },
      ];
    }
    if (
      activeSection === 'settings' ||
      activeSection === 'account-billing' ||
      activeSection === 'admin-panel'
    ) {
      return [
        { id: 'settings', label: 'Studio Settings' },
        { id: 'account-billing', label: 'Account & Plans' },
        { id: 'admin-panel', label: 'Admin Panel' },
      ];
    }
    return null;
  })();

  const renderSidebarNav = (isMobile = false) => {
    const collapsed = !isMobile && sidebarCollapsed;

    return (
      <div className="flex h-full flex-col justify-between bg-[#17181C]">
        <div className="flex flex-col min-h-0 flex-1">
          {/* Sidebar Brand & Collapse Control */}
          <div
            className={`flex h-14 items-center border-b border-white/[0.08] px-3 ${
              collapsed ? 'justify-center' : 'justify-between gap-2'
            }`}
          >
            {!collapsed && (
              <button
                type="button"
                onClick={() => navigateTo('dashboard')}
                className="flex items-center gap-2.5 px-1.5 text-left cursor-pointer group min-w-0"
              >
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#3B82F6] to-[#8B5CF6] text-xs font-extrabold text-white">
                  T
                </span>
                <div className="min-w-0">
                  <span className="block truncate text-sm font-bold tracking-tight text-white group-hover:text-[#60A5FA] transition-colors">
                    TECHMAN PRO
                  </span>
                </div>
              </button>
            )}

            {!isMobile && (
              <button
                type="button"
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                onClick={toggleSidebarCollapsed}
                className="rounded-lg p-1.5 text-[#A1A1AA] hover:bg-[#25262B] hover:text-white transition-colors cursor-pointer shrink-0"
              >
                {collapsed ? (
                  <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            )}
          </div>

          {/* Fixed 15-Item Studio Navigation */}
          <nav
            aria-label={isMobile ? 'Mobile studio navigation' : 'Studio navigation'}
            className="flex-1 space-y-1 overflow-y-auto px-2.5 py-3 techman-scroll"
          >
            {PRIMARY_SIDEBAR_SECTIONS.map((item) => {
              const Icon = SECTION_ICONS[item.id];
              const active = highlightedSidebarId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={collapsed ? item.label : undefined}
                  aria-current={active ? 'page' : undefined}
                  data-testid={isMobile ? `mobile-nav-${item.id}` : `nav-${item.id}`}
                  onClick={() => navigateTo(item.id)}
                  className={`group flex w-full items-center ${
                    collapsed ? 'justify-center px-2' : 'gap-3 px-3'
                  } rounded-xl py-2.5 text-[13px] transition-all duration-150 cursor-pointer ${
                    active
                      ? 'bg-[#25262B] text-white font-semibold'
                      : 'text-[#A1A1AA] font-medium hover:bg-[#25262B]/65 hover:text-white'
                  }`}
                >
                  <Icon
                    className={`h-[18px] w-[18px] shrink-0 transition-colors ${
                      active ? 'text-[#3B82F6]' : 'text-[#A1A1AA] group-hover:text-white'
                    }`}
                    aria-hidden="true"
                  />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Compact Account & Support Footer */}
        <div className="border-t border-white/[0.08] p-2.5 space-y-1.5">
          <button
            type="button"
            onClick={() => navigateTo('account-billing')}
            title={collapsed ? 'Account & Plans' : undefined}
            className={`flex w-full items-center ${
              collapsed ? 'justify-center px-2' : 'justify-between gap-2 px-3'
            } rounded-xl py-2 text-xs text-white hover:bg-[#25262B] transition-colors cursor-pointer`}
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <CreditCard className="h-4 w-4 shrink-0 text-[#8B5CF6]" aria-hidden="true" />
              {!collapsed && (
                <span className="truncate font-medium">
                  {user
                    ? effectiveRole === 'super_admin'
                      ? 'Owner Admin'
                      : formatTierBadgeLabel(effectivePlanTier, effectiveRole)
                    : 'Plans & Sign In'}
                </span>
              )}
            </span>
          </button>

          {!collapsed && (
            <div className="flex items-center justify-between px-3 pt-1 text-[11px] text-[#A1A1AA]">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:text-white transition-colors truncate"
              >
                <MessageCircle className="h-3 w-3 text-[#3B82F6] shrink-0" />
                <span>Support</span>
              </a>
              <button
                type="button"
                onClick={() => navigateTo('admin-panel')}
                className="text-[#8B5CF6] hover:text-white cursor-pointer"
              >
                Admin
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="techman-canvas-bg min-h-screen flex flex-col text-white">
      <div className="flex flex-1 min-w-0">
        {/* Desktop & Tablet Fixed Collapsible Sidebar */}
        <aside
          className={`hidden md:block shrink-0 border-r border-white/[0.08] bg-[#17181C] transition-[width] duration-200 ${
            sidebarCollapsed ? 'w-[72px]' : 'w-[252px]'
          }`}
        >
          <div className="sticky top-0 h-screen">{renderSidebarNav(false)}</div>
        </aside>

        {/* Mobile Slide-Out Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex md:hidden">
            <div
              className="fixed inset-0 bg-black/75 backdrop-blur-sm"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative z-10 w-[272px] max-w-[85vw] bg-[#17181C] border-r border-white/[0.08] h-full shadow-2xl">
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setMobileMenuOpen(false)}
                className="absolute right-3 top-3.5 rounded-lg p-1.5 text-[#A1A1AA] hover:bg-[#25262B] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
              {renderSidebarNav(true)}
            </aside>
          </div>
        )}

        {/* Main Workspace Container */}
        <div className="flex flex-1 flex-col min-w-0">
          {/* Top Header Bar: 3-Zone Contract */}
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-white/[0.08] bg-[#101114]/92 px-4 sm:px-6 backdrop-blur-md">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                aria-label="Open navigation menu"
                onClick={() => setMobileMenuOpen(true)}
                className="md:hidden rounded-lg border border-white/12 bg-[#17181C] p-2 text-white cursor-pointer shrink-0"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="flex items-center gap-2 min-w-0 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => navigateTo('dashboard')}
                  className="text-sm font-bold tracking-tight text-white hover:text-[#3B82F6] transition-colors cursor-pointer shrink-0"
                >
                  TECHMAN PRO STUDIO
                </button>
                <span className="text-[#A1A1AA]/45" aria-hidden="true">/</span>
                <span className="truncate text-xs font-medium text-[#A1A1AA] max-w-[180px] sm:max-w-none">
                  {activeNavItem.label}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                data-testid="open-techman-ai-btn"
                onClick={() => setAiAssistantOpen((open) => !open)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  aiAssistantOpen
                    ? 'border-[#8B5CF6] bg-[#8B5CF6] text-white'
                    : 'border-white/12 bg-[#17181C] text-white hover:bg-[#25262B]'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 text-[#8B5CF6]" />
                <span className="hidden sm:inline">AI Copilot</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  upsertProject({ ...activeProject, updatedAt: new Date().toISOString() }, true);
                  notify(`Saved "${activeProject.name}".`);
                }}
                className="hidden sm:inline-flex rounded-lg border border-white/12 bg-[#17181C] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#25262B] whitespace-nowrap cursor-pointer"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => navigateTo('account-billing')}
                data-testid="header-account-btn"
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#17181C] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#25262B] whitespace-nowrap cursor-pointer"
              >
                <CreditCard className="h-3.5 w-3.5 text-[#3B82F6]" />
                <span className="hidden lg:inline">
                  {user
                    ? effectiveRole === 'super_admin'
                      ? 'Owner Admin'
                      : formatTierBadgeLabel(effectivePlanTier, effectiveRole)
                    : 'Plans & Sign In'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => navigateTo('video-editor')}
                className="inline-flex rounded-lg bg-[#3B82F6] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2563EB] whitespace-nowrap cursor-pointer transition-colors"
              >
                Editor
              </button>
            </div>
          </header>

          {toast && (
            <div
              role="status"
              className={`mx-4 mt-4 rounded-xl border px-4 py-2.5 text-xs sm:mx-6 ${
                toast.tone === 'error'
                  ? 'border-red-500/40 bg-red-950/40 text-red-100'
                  : 'border-[#3B82F6]/40 bg-[#3B82F6]/12 text-white'
              }`}
            >
              {toast.message}
            </div>
          )}

          {/* Dedicated Active Page Viewport */}
          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
            {/* Compact Workspace Bar: Plan Quota + Mode Switch + Contextual Sub-Tools */}
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-3 text-xs">
              <div className="flex flex-wrap items-center gap-3 text-[#A1A1AA]">
                <span>
                  Plan:{' '}
                  <strong className="text-white">
                    {formatTierBadgeLabel(effectivePlanTier, effectiveRole)}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {isUnlimitedPlan
                    ? `Exports: ${monthlyExports.count} (Unlimited)`
                    : `Exports: ${monthlyExports.count} / ${tierExportLimit}`}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {contextualSubTools && (
                  <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-white/[0.08] bg-[#17181C] p-1">
                    {contextualSubTools.map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => navigateTo(sub.id)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                          activeSection === sub.id
                            ? 'bg-[#25262B] text-white'
                            : 'text-[#A1A1AA] hover:text-white'
                        }`}
                      >
                        {sub.label}
                      </button>
                    ))}
                  </div>
                )}

                <div
                  data-testid="experience-mode-toggle"
                  className="inline-flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#17181C] p-1"
                >
                  <button
                    type="button"
                    data-testid="mode-beginner-btn"
                    onClick={() => setExperienceMode('beginner')}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      experienceMode === 'beginner'
                        ? 'bg-[#25262B] text-white'
                        : 'text-[#A1A1AA] hover:text-white'
                    }`}
                  >
                    Beginner
                  </button>
                  <button
                    type="button"
                    data-testid="mode-advanced-btn"
                    onClick={() => setExperienceMode('advanced')}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      experienceMode === 'advanced'
                        ? 'bg-[#3B82F6] text-white'
                        : 'text-[#A1A1AA] hover:text-white'
                    }`}
                  >
                    Advanced
                  </button>
                </div>
              </div>
            </div>

            <Suspense
              fallback={
                <div className="flex min-h-[320px] items-center justify-center rounded-2xl border border-white/[0.08] bg-[#17181C] p-8 text-xs text-[#A1A1AA]">
                  <div className="flex items-center gap-2.5">
                    <Loader2 className="h-4 w-4 animate-spin text-[#3B82F6]" />
                    <span>Loading Studio Module…</span>
                  </div>
                </div>
              }
            >
            {activeSection === 'dashboard' && (
              <DashboardView
                projects={projects}
                media={media}
                jobs={jobs}
                serverSnapshot={serverSnapshot}
                experienceMode={experienceMode}
                onToggleMode={setExperienceMode}
                onNavigate={navigateTo}
                onOpenProject={handleOpenProject}
                onOpenEditableGraphicDoc={(doc) => {
                  setPendingGraphicDoc(doc);
                  navigateTo('graphic-design');
                  notify(`Opened "${doc.title}" as editable layers in Graphic Design Studio.`);
                }}
              />
            )}

            {activeSection === 'graphic-design' && (
              <GraphicDesignStudioView
                activeProject={activeProject}
                initialGraphicDoc={pendingGraphicDoc}
                mediaLibrary={media}
                experienceMode={experienceMode}
                isUnlimitedPlan={!entitlements.watermarkRequired}
                freeWatermarkDefault={entitlements.watermarkRequired || Boolean(workspacePrefs.freeWatermarkEnabled)}
                onCheckExportQuota={checkAndRecordExport}
                onSaveAsProject={handleSaveAsProject}
                onLogJob={logJob}
                onNotify={notify}
              />
            )}

            {activeSection === 'reference-reconstruct' && (
              <ReferenceReconstructView
                geminiConfigured={serverSnapshot.geminiConfigured}
                mediaLibrary={media}
                onOpenInGraphicStudio={(doc) => {
                  setPendingGraphicDoc(doc);
                  navigateTo('graphic-design');
                  notify(`Loaded "${doc.title}" into Graphic Design Studio.`);
                }}
                onSaveAsProject={handleSaveAsProject}
                onLogJob={logJob}
                onNotify={notify}
              />
            )}

            {activeSection === 'text-to-video' && (
              <TextToVideoView
                geminiConfigured={serverSnapshot.geminiConfigured}
                onLogJob={logJob}
                onSaveAsProject={handleSaveAsProject}
                onSendToEditor={handleSendToEditor}
              />
            )}

            {activeSection === 'image-to-video' && (
              <ImageToVideoView
                mediaLibrary={media}
                initialImageAsset={selectedImageForVideo}
                onUploadMedia={handleUploadMedia}
                onLogJob={logJob}
                onSaveAsProject={handleSaveAsProject}
                onSendToEditor={handleSendToEditor}
              />
            )}

            {activeSection === 'script-to-video' && (
              <ScriptToVideoView
                activeProject={activeProject}
                geminiConfigured={serverSnapshot.geminiConfigured}
                onUpdateProject={(proj) => upsertProject(proj, true)}
                onSaveAsProject={handleSaveAsProject}
                onSendToEditor={handleSendToEditor}
                onLogJob={logJob}
              />
            )}

            {activeSection === 'story-generator' && (
              <StoryGeneratorView
                geminiConfigured={serverSnapshot.geminiConfigured}
                onSendToScriptPipeline={handleSendToScriptPipeline}
                onSaveAsProject={handleSaveAsProject}
                onLogJob={logJob}
              />
            )}

            {activeSection === 'image-generator' && (
              <ImageGeneratorView
                geminiConfigured={serverSnapshot.geminiConfigured}
                mediaLibrary={media}
                onSaveToMediaLibrary={handleSaveGeneratedMedia}
                onSendToImageToVideo={(asset) => {
                  setSelectedImageForVideo(asset);
                  navigateTo('image-to-video');
                }}
                onLogJob={logJob}
              />
            )}

            {activeSection === 'kinetic-typography' && (
              <KineticTypographyView
                activeProject={activeProject}
                mediaLibrary={media}
                serverSnapshot={serverSnapshot}
                onSaveAsProject={handleSaveAsProject}
                onSendToEditor={handleSendToEditor}
                onLogJob={logJob}
              />
            )}

            {activeSection === 'motion-graphics' && (
              <MotionGraphicsStudioView
                activeProject={activeProject}
                mediaLibrary={media}
                serverSnapshot={serverSnapshot}
                onSaveAsProject={handleSaveAsProject}
                onSendToEditor={handleSendToEditor}
                onLogJob={logJob}
              />
            )}

            {activeSection === 'voice-studio' && (
              <VoiceStudioView
                serverSnapshot={serverSnapshot}
                onAttachVoiceToProject={handleAttachVoice}
                onLogJob={logJob}
              />
            )}

            {activeSection === 'audio-studio' && (
              <AudioStudioView
                activeProject={activeProject}
                serverSnapshot={serverSnapshot}
                onSaveAsProject={handleSaveAsProject}
                onAttachAudioToEditor={handleAttachVoice}
                onLogJob={logJob}
              />
            )}

            {activeSection === 'video-editor' && (
              <VideoEditorView
                project={activeProject}
                mediaLibrary={media}
                serverSnapshot={serverSnapshot}
                experienceMode={experienceMode}
                isUnlimitedPlan={!entitlements.watermarkRequired}
                maxExportResolution={entitlements.maxResolution}
                onCheckExportQuota={checkAndRecordExport}
                onUpdateProject={(proj) => upsertProject(proj, true)}
                onLogJob={logJob}
              />
            )}

            {activeSection === 'avatar-studio' && (
              <AvatarVideosView
                mediaLibrary={media}
                onSaveAsProject={handleSaveAsProject}
                onSendToEditor={handleSendToEditor}
                onLogJob={logJob}
              />
            )}

            {activeSection === 'reels-shorts' && (
              <ReelsShortsView
                onSaveAsProject={handleSaveAsProject}
                onSendToEditor={handleSendToEditor}
                onNotify={notify}
              />
            )}

            {activeSection === 'caption-studio' && (
              <CaptionStudioView
                activeProject={activeProject}
                mediaLibrary={media}
                serverSnapshot={serverSnapshot}
                onSaveAsProject={handleSaveAsProject}
                onSendToEditor={handleSendToEditor}
                onLogJob={logJob}
              />
            )}

            {activeSection === 'subtitle-generator' && (
              <SubtitleGeneratorView
                project={activeProject}
                serverSnapshot={serverSnapshot}
                onApplySubtitlesToProject={handleApplySubtitles}
              />
            )}

            {activeSection === 'my-projects' && (
              <MyProjectsView
                projects={projects}
                activeProjectId={activeProject.id}
                onSaveCurrentWorkspace={() => {
                  const copy: StudioProject = {
                    ...activeProject,
                    id: `proj-snap-${Date.now()}`,
                    name: `${activeProject.name} Snapshot`,
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString(),
                  };
                  handleSaveAsProject(copy);
                }}
                onOpenProject={handleOpenProject}
                onRenameProject={(id, name) => {
                  setProjects((prev) =>
                    prev.map((p) =>
                      p.id === id ? { ...p, name, updatedAt: new Date().toISOString() } : p
                    )
                  );
                  notify(`Renamed project to "${name}".`);
                }}
                onDuplicateProject={(id) => {
                  const src = projects.find((p) => p.id === id);
                  if (!src) return;
                  const dup: StudioProject = {
                    ...src,
                    id: `proj-dup-${Date.now()}`,
                    name: `${src.name} (Copy)`,
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString(),
                  };
                  setProjects((prev) => [dup, ...prev]);
                  notify(`Duplicated "${src.name}".`);
                }}
                onDeleteProject={(id) => {
                  setProjects((prev) => {
                    const remaining = prev.filter((p) => p.id !== id);
                    if (activeProjectId === id && remaining.length > 0) {
                      setActiveProjectId(remaining[0].id);
                    }
                    return remaining;
                  });
                  notify('Project deleted.');
                }}
                onNavigate={navigateTo}
              />
            )}

            {activeSection === 'poster-editor' && (
              <PosterEditorView
                activeProject={activeProject}
                initialGraphicDoc={pendingGraphicDoc}
                mediaLibrary={media}
                geminiConfigured={serverSnapshot.geminiConfigured}
                experienceMode={experienceMode}
                isUnlimitedPlan={!entitlements.watermarkRequired}
                freeWatermarkDefault={
                  entitlements.watermarkRequired || Boolean(workspacePrefs.freeWatermarkEnabled)
                }
                onCheckExportQuota={checkAndRecordExport}
                onSaveAsProject={handleSaveAsProject}
                onLogJob={logJob}
                onNotify={notify}
              />
            )}

            {(activeSection === 'media-library' || activeSection === 'templates') && (
              <MediaLibraryView
                media={media}
                initialTab={activeSection === 'templates' ? 'templates' : 'media'}
                onUploadMedia={handleUploadMedia}
                onDeleteMedia={handleDeleteMedia}
                onUseInImageToVideo={(asset) => {
                  setSelectedImageForVideo(asset);
                  navigateTo('image-to-video');
                }}
                onUseInGraphicStudio={(asset) => {
                  setPendingGraphicDoc({
                    id: `asset-design-${Date.now()}`,
                    title: `${asset.name.replace(/\.[^.]+$/, '')} Design`,
                    presetId: 'poster',
                    category: 'Poster',
                    width: 1080,
                    height: 1350,
                    backgroundType: 'solid',
                    backgroundColor: '#101114',
                    gradientEndColor: '#1E1B3A',
                    gradientAngle: 135,
                    palette: ['#101114', '#3B82F6', '#8B5CF6', '#FFFFFF'],
                    updatedAt: new Date().toISOString(),
                    layers: [
                      {
                        id: `img-${Date.now()}`,
                        type: 'image',
                        name: asset.name,
                        x: 90,
                        y: 260,
                        width: 900,
                        height: 620,
                        rotation: 0,
                        opacity: 1,
                        locked: false,
                        hidden: false,
                        borderRadius: 20,
                        imageUrl: asset.url,
                      },
                      {
                        id: `txt-${Date.now() + 1}`,
                        type: 'text',
                        name: 'Headline',
                        x: 90,
                        y: 90,
                        width: 900,
                        height: 120,
                        rotation: 0,
                        opacity: 1,
                        locked: false,
                        hidden: false,
                        text: 'TECHMAN STUDIO DESIGN',
                        fontFamily: 'Plus Jakarta Sans',
                        fontSize: 64,
                        fontWeight: '800',
                        textAlign: 'center',
                        color: '#FFFFFF',
                      },
                    ],
                  });
                  navigateTo('graphic-design');
                }}
                onOpenGraphicStudio={() => navigateTo('graphic-design')}
                onOpenAudioStudio={() => navigateTo('audio-studio')}
                onOpenTemplate={handleOpenTemplate}
              />
            )}

            {activeSection === 'generation-history' && (
              <GenerationHistoryView
                jobs={jobs}
                onClearHistory={() => {
                  setJobs([]);
                  notify('Cleared generation history.');
                }}
                onNavigate={navigateTo}
              />
            )}

            {activeSection === 'settings' && (
              <SettingsView
                providers={providers}
                onUpdateProvider={(id, patch) =>
                  setProviders((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)))
                }
                workspacePrefs={workspacePrefs}
                onUpdateWorkspacePrefs={setWorkspacePrefs}
                serverSnapshot={serverSnapshot}
                onNavigate={navigateTo}
                onNotify={notify}
              />
            )}

            {activeSection === 'account-billing' && (
              <AccountBillingView
                onOpenGraphicDoc={(doc) => {
                  setPendingGraphicDoc(doc);
                  navigateTo('graphic-design');
                }}
                onNavigate={navigateTo}
                onNotify={notify}
              />
            )}

            {activeSection === 'admin-panel' && (
              <AdminPanelView
                adminConfig={adminConfig}
                onUpdateAdminConfig={setAdminConfig}
                serverSnapshot={serverSnapshot}
                projects={projects}
                media={media}
                jobs={jobs}
                onNotify={notify}
              />
            )}

            {activeSection === 'ai-assistant' && (
              <AiAssistantView
                activeSection={activeSection}
                activeProject={activeProject}
                projects={projects}
                media={media}
                jobs={jobs}
                activeGraphicDoc={
                  pendingGraphicDoc ??
                  ((activeProject.toolPayload?.graphicDoc as GraphicDocument | undefined) ?? null)
                }
                onOpenGraphicDoc={(doc) => {
                  setPendingGraphicDoc(doc);
                  navigateTo('graphic-design');
                  notify(`Applied Claude design layers to "${doc.title}".`);
                }}
                onCreateOrOpenProject={(proj, targetSection) => {
                  upsertProject(proj, true);
                  navigateTo(targetSection);
                  notify(`Created project "${proj.name}".`);
                }}
                onDeleteProject={(projectId) => {
                  setProjects((prev) => {
                    const remaining = prev.filter((p) => p.id !== projectId);
                    if (activeProjectId === projectId && remaining.length > 0) {
                      setActiveProjectId(remaining[0].id);
                    }
                    return remaining;
                  });
                  notify('Project deleted.');
                }}
                onNavigate={navigateTo}
                onNotify={notify}
              />
            )}

            {activeSection === 'ai-manager' && (
              <AiManagerView
                projects={projects}
                media={media}
                jobs={jobs}
                onNotify={notify}
              />
            )}
            </Suspense>
          </main>

          {/* Clean Studio Footer */}
          <footer
            data-testid="studio-footer"
            className="border-t border-white/[0.08] bg-[#101114] px-4 py-5 sm:px-6"
          >
            <div className="mx-auto flex max-w-[1440px] flex-col gap-3 text-xs text-[#A1A1AA] sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-3">
                <p className="font-semibold text-white">{adminConfig.footerNotice}</p>
                <span className="hidden sm:inline text-white/25" aria-hidden="true">·</span>
                <p>{adminConfig.supportHours}</p>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <a
                  href={`mailto:${adminConfig.adminEmail}`}
                  data-testid="footer-admin-email"
                  className="inline-flex items-center gap-1.5 text-[#A1A1AA] hover:text-white underline decoration-white/20 underline-offset-2"
                >
                  <Mail className="h-3.5 w-3.5 text-[#3B82F6]" />
                  <span>{adminConfig.adminEmail}</span>
                </a>
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="footer-whatsapp-btn"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#17181C] px-3 py-1.5 font-medium text-white hover:bg-[#25262B] transition-colors"
                >
                  <MessageCircle className="h-3.5 w-3.5 text-[#3B82F6]" />
                  <span>WhatsApp {adminConfig.whatsappNumber}</span>
                </a>
                <button
                  type="button"
                  onClick={() => navigateTo('admin-panel')}
                  className="text-[#A1A1AA] hover:text-white font-medium cursor-pointer"
                >
                  Admin Panel
                </button>
              </div>
            </div>
          </footer>
        </div>
      </div>

      <TechmanAiAssistantDrawer
        open={aiAssistantOpen}
        onClose={() => setAiAssistantOpen(false)}
        activeSection={activeSection}
        activeProject={activeProject}
        projects={projects}
        media={media}
        jobs={jobs}
        activeGraphicDoc={
          pendingGraphicDoc ??
          ((activeProject.toolPayload?.graphicDoc as GraphicDocument | undefined) ?? null)
        }
        onOpenGraphicDoc={(doc) => {
          setPendingGraphicDoc(doc);
          navigateTo('graphic-design');
          notify(`Applied Claude design layers to "${doc.title}".`);
        }}
        onCreateOrOpenProject={(proj, targetSection) => {
          upsertProject(proj, true);
          navigateTo(targetSection);
          notify(`Created project "${proj.name}".`);
        }}
        onDeleteProject={(projectId) => {
          setProjects((prev) => {
            const remaining = prev.filter((p) => p.id !== projectId);
            if (activeProjectId === projectId && remaining.length > 0) {
              setActiveProjectId(remaining[0].id);
            }
            return remaining;
          });
          notify('Project deleted.');
        }}
        onNavigate={navigateTo}
        onNotify={notify}
      />
    </div>
  );
}
