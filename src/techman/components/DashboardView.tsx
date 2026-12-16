import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  AudioWaveform,
  Bot,
  Captions,
  Clapperboard,
  Eye,
  EyeOff,
  Film,
  History,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  Mic,
  PenTool,
  RotateCcw,
  ScanSearch,
  Scissors,
  Shapes,
  SlidersHorizontal,
  Sparkles,
  Type,
  UserCheck,
  Video,
  Wand2,
} from 'lucide-react';
import { STUDIO_MEDIA_ASSETS } from '../data';
import { AuraSuiteGalleryBand, InteractiveChapterBand } from './StudioShowcaseBands';
import type {
  ExperienceMode,
  GenerationJobRecord,
  GraphicDocument,
  MediaAssetItem,
  ServerIntegrationSnapshot,
  StudioProject,
  StudioSectionId,
} from '../types';

interface DashboardViewProps {
  projects: StudioProject[];
  media: MediaAssetItem[];
  jobs: GenerationJobRecord[];
  serverSnapshot: ServerIntegrationSnapshot;
  experienceMode: ExperienceMode;
  onToggleMode: (mode: ExperienceMode) => void;
  onNavigate: (section: StudioSectionId) => void;
  onOpenProject: (projectId: string) => void;
  onOpenEditableGraphicDoc?: (doc: GraphicDocument) => void;
}

type ToolCategoryFilter = 'all' | 'design-motion' | 'video-audio';
type FirstPageBlockId = 'hero' | 'aura' | 'chapter' | 'directory' | 'activity';

interface FirstPageLayoutConfig {
  order: FirstPageBlockId[];
  hidden: FirstPageBlockId[];
  heroTitle: string;
  heroKicker: string;
  heroTagline: string;
  accentHex: string;
  heroVisualKey: 'heroBackdrop' | 'cyberWorkstation' | 'avatarFemale' | 'avatarMale';
}

const DEFAULT_LAYOUT_CONFIG: FirstPageLayoutConfig = {
  order: ['hero', 'aura', 'directory', 'chapter', 'activity'],
  hidden: [],
  heroTitle: 'AI Creative Suite for Design, Motion & 4K Video',
  heroKicker: 'TECHMAN PRO STUDIO',
  heroTagline:
    'Design posters, reconstruct layouts, animate kinetic typography, cut 4K video timelines, and synthesize multilingual audio in one workspace.',
  accentHex: '#3B82F6',
  heroVisualKey: 'heroBackdrop',
};

const LAYOUT_STORAGE_KEY = 'techman_firstpage_layout_v2';

const BLOCK_LABELS: Record<FirstPageBlockId, string> = {
  hero: '01 · Studio Hero & Quick Metrics',
  aura: '02 · Studio Showcase & Reel Stage',
  directory: '03 · Creative Studio Tools Grid',
  chapter: '04 · Interactive Workflow Stage',
  activity: '05 · Recent Projects & Activity',
};

function loadSavedLayoutConfig(): FirstPageLayoutConfig {
  try {
    const raw = window.localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (!raw) return DEFAULT_LAYOUT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<FirstPageLayoutConfig>;
    const validIds = new Set<FirstPageBlockId>(['hero', 'aura', 'directory', 'chapter', 'activity']);
    const cleanOrder = Array.isArray(parsed.order)
      ? parsed.order.filter((id): id is FirstPageBlockId => validIds.has(id))
      : DEFAULT_LAYOUT_CONFIG.order;
    for (const id of DEFAULT_LAYOUT_CONFIG.order) {
      if (!cleanOrder.includes(id)) cleanOrder.push(id);
    }
    return {
      order: cleanOrder,
      hidden: Array.isArray(parsed.hidden)
        ? parsed.hidden.filter((id): id is FirstPageBlockId => validIds.has(id))
        : [],
      heroTitle:
        typeof parsed.heroTitle === 'string' && parsed.heroTitle.trim()
          ? parsed.heroTitle
          : DEFAULT_LAYOUT_CONFIG.heroTitle,
      heroKicker:
        typeof parsed.heroKicker === 'string' && parsed.heroKicker.trim()
          ? parsed.heroKicker
          : DEFAULT_LAYOUT_CONFIG.heroKicker,
      heroTagline:
        typeof parsed.heroTagline === 'string' && parsed.heroTagline.trim()
          ? parsed.heroTagline
          : DEFAULT_LAYOUT_CONFIG.heroTagline,
      accentHex:
        typeof parsed.accentHex === 'string' && parsed.accentHex.startsWith('#')
          ? parsed.accentHex
          : DEFAULT_LAYOUT_CONFIG.accentHex,
      heroVisualKey:
        parsed.heroVisualKey &&
        ['heroBackdrop', 'cyberWorkstation', 'avatarFemale', 'avatarMale'].includes(
          parsed.heroVisualKey
        )
          ? parsed.heroVisualKey
          : DEFAULT_LAYOUT_CONFIG.heroVisualKey,
    };
  } catch {
    return DEFAULT_LAYOUT_CONFIG;
  }
}

export function DashboardView({
  projects,
  media,
  jobs,
  serverSnapshot,
  experienceMode,
  onToggleMode,
  onNavigate,
  onOpenProject,
  onOpenEditableGraphicDoc,
}: DashboardViewProps) {
  const [toolFilter, setToolFilter] = useState<ToolCategoryFilter>('all');
  const [isEditingLayout, setIsEditingLayout] = useState(false);
  const [layoutConfig, setLayoutConfig] = useState<FirstPageLayoutConfig>(() =>
    loadSavedLayoutConfig()
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(layoutConfig));
    } catch {
      // Ignore storage quota errors
    }
  }, [layoutConfig]);

  const moveBlock = (id: FirstPageBlockId, delta: -1 | 1) => {
    setLayoutConfig((prev) => {
      const idx = prev.order.indexOf(id);
      const nextIdx = idx + delta;
      if (idx < 0 || nextIdx < 0 || nextIdx >= prev.order.length) return prev;
      const nextOrder = [...prev.order];
      const [item] = nextOrder.splice(idx, 1);
      nextOrder.splice(nextIdx, 0, item);
      return { ...prev, order: nextOrder };
    });
  };

  const pinBlockToTop = (id: FirstPageBlockId) => {
    setLayoutConfig((prev) => ({
      ...prev,
      order: [id, ...prev.order.filter((item) => item !== id)],
      hidden: prev.hidden.filter((item) => item !== id),
    }));
  };

  const toggleBlockVisibility = (id: FirstPageBlockId) => {
    setLayoutConfig((prev) => {
      const isHidden = prev.hidden.includes(id);
      if (!isHidden && prev.order.length - prev.hidden.length <= 1) return prev;
      return {
        ...prev,
        hidden: isHidden
          ? prev.hidden.filter((item) => item !== id)
          : [...prev.hidden, id],
      };
    });
  };

  const resetLayout = () => {
    setLayoutConfig(DEFAULT_LAYOUT_CONFIG);
  };

  const generatedVideoCount = jobs.filter(
    (j) =>
      j.kind === 'text-to-video' ||
      j.kind === 'image-to-video' ||
      j.kind === 'script-to-video' ||
      j.kind === 'avatar' ||
      j.kind === 'reel' ||
      j.kind === 'export'
  ).length;

  const connectedProviderCount = [
    serverSnapshot.claudeConfigured,
    serverSnapshot.geminiConfigured,
    serverSnapshot.elevenlabsConfigured,
    serverSnapshot.instagramConnected,
    serverSnapshot.whatsappConnected,
    serverSnapshot.githubConnected,
  ].filter(Boolean).length;

  const quickTools: Array<{
    id: StudioSectionId;
    title: string;
    detail: string;
    group: 'design-motion' | 'video-audio';
    indexLabel: string;
    Icon: typeof Video;
  }> = [
    {
      id: 'image-to-video',
      title: 'Image to Video',
      detail: 'Animate still images with camera paths, parallax, and depth motion.',
      group: 'video-audio',
      indexLabel: '01',
      Icon: Clapperboard,
    },
    {
      id: 'script-to-video',
      title: 'Script to Video',
      detail: '7-step guided workflow from narration script to subtitled export.',
      group: 'video-audio',
      indexLabel: '02',
      Icon: Layers,
    },
    {
      id: 'story-generator',
      title: 'AI Story Generator',
      detail: 'Generate structured short films, educational reels, ads & documentaries.',
      group: 'video-audio',
      indexLabel: '03',
      Icon: Sparkles,
    },
    {
      id: 'image-generator',
      title: 'AI Image Generator',
      detail: 'Create production stills, keyframes, and editable vector assets.',
      group: 'design-motion',
      indexLabel: '04',
      Icon: Wand2,
    },
    {
      id: 'graphic-design',
      title: 'Graphic Design Studio',
      detail: 'Full canvas editor for posters, thumbnails, flyers & print PDF export.',
      group: 'design-motion',
      indexLabel: '05',
      Icon: PenTool,
    },
    {
      id: 'poster-editor',
      title: 'Poster Editor & Reference AI',
      detail: 'Edit poster templates or reconstruct any reference image into layers.',
      group: 'design-motion',
      indexLabel: '06',
      Icon: ScanSearch,
    },
    {
      id: 'motion-graphics',
      title: 'Motion Graphics',
      detail: 'Lower thirds, logo stingers, intros, presets & animated keyframes.',
      group: 'design-motion',
      indexLabel: '07',
      Icon: Shapes,
    },
    {
      id: 'video-editor',
      title: 'Video Editor',
      detail: 'Multi-track V1/V2 clips, PiP overlays, transitions & 4K export.',
      group: 'video-audio',
      indexLabel: '08',
      Icon: Scissors,
    },
    {
      id: 'audio-studio',
      title: 'Audio Studio',
      detail: 'SFX synthesis, music beds, multi-channel mixer & DSP EQ rack.',
      group: 'video-audio',
      indexLabel: '09',
      Icon: AudioWaveform,
    },
    {
      id: 'ai-assistant',
      title: 'AI Assistant',
      detail: 'Claude bilingual design critique, vision analysis & AI Manager.',
      group: 'design-motion',
      indexLabel: '10',
      Icon: Bot,
    },
    {
      id: 'kinetic-typography',
      title: 'Kinetic Typography',
      detail: 'Word and letter animations with typewriter, slam, glitch & bounce.',
      group: 'design-motion',
      indexLabel: '11',
      Icon: Type,
    },
    {
      id: 'reels-shorts',
      title: 'Reels & Shorts Creator',
      detail: 'Vertical 9:16 templates & rapid social kinetic reel composer.',
      group: 'video-audio',
      indexLabel: '12',
      Icon: Film,
    },
    {
      id: 'caption-studio',
      title: 'Caption Studio',
      detail: 'Word-by-word highlighted captions, gradients & SRT/VTT export.',
      group: 'video-audio',
      indexLabel: '13',
      Icon: Captions,
    },
    {
      id: 'voice-studio',
      title: 'AI Voice Studio',
      detail: 'Natural Tamil, English & Sinhala male/female narration.',
      group: 'video-audio',
      indexLabel: '14',
      Icon: Mic,
    },
    {
      id: 'avatar-studio',
      title: 'AI Avatar Studio',
      detail: 'Presenter studio stage with synchronized speech preview.',
      group: 'video-audio',
      indexLabel: '15',
      Icon: UserCheck,
    },
    {
      id: 'templates',
      title: 'Templates Browser',
      detail: 'Browse 11 poster, flyer, thumbnail, certificate & motion categories.',
      group: 'design-motion',
      indexLabel: '16',
      Icon: LayoutTemplate,
    },
  ];

  const filteredTools =
    toolFilter === 'all'
      ? quickTools
      : quickTools.filter((item) => item.group === toolFilter);

  const heroImageUrl = STUDIO_MEDIA_ASSETS[layoutConfig.heroVisualKey];

  const handleOpenHeroAsEditableLayers = () => {
    if (!onOpenEditableGraphicDoc) {
      onNavigate('graphic-design');
      return;
    }
    const now = new Date().toISOString();
    onOpenEditableGraphicDoc({
      id: `hero-editable-${Date.now()}`,
      title: 'TECHMAN Studio Hero Poster',
      presetId: 'poster',
      category: 'Poster',
      width: 1080,
      height: 1350,
      backgroundType: 'gradient',
      backgroundColor: '#101114',
      gradientEndColor: '#1E1B3A',
      gradientAngle: 145,
      palette: ['#101114', layoutConfig.accentHex, '#8B5CF6', '#FFFFFF'],
      updatedAt: now,
      layers: [
        {
          id: `hr-tag-${Date.now()}`,
          type: 'text',
          name: 'Suite Kicker',
          x: 80,
          y: 72,
          width: 920,
          height: 44,
          rotation: 0,
          opacity: 1,
          locked: false,
          hidden: false,
          text: layoutConfig.heroKicker,
          fontFamily: 'Poppins',
          fontSize: 24,
          fontWeight: '800',
          textAlign: 'center',
          color: layoutConfig.accentHex,
        },
        {
          id: `hr-title-${Date.now()}`,
          type: 'text',
          name: 'Hero Display Title',
          x: 64,
          y: 130,
          width: 952,
          height: 200,
          rotation: 0,
          opacity: 1,
          locked: false,
          hidden: false,
          text: layoutConfig.heroTitle,
          fontFamily: 'Plus Jakarta Sans',
          fontSize: 72,
          fontWeight: '800',
          textAlign: 'center',
          color: '#FFFFFF',
        },
        {
          id: `hr-frame-${Date.now()}`,
          type: 'shape',
          name: 'Accent Border Card',
          x: 90,
          y: 360,
          width: 900,
          height: 590,
          rotation: 0,
          opacity: 1,
          locked: false,
          hidden: false,
          shapeType: 'rounded',
          backgroundColor: '#17181C',
          borderColor: layoutConfig.accentHex,
          borderWidth: 4,
          borderRadius: 24,
        },
        {
          id: `hr-img-${Date.now()}`,
          type: 'image',
          name: 'Hero Centerpiece Image',
          x: 112,
          y: 382,
          width: 856,
          height: 546,
          rotation: 0,
          opacity: 1,
          locked: false,
          hidden: false,
          borderRadius: 18,
          imageUrl: heroImageUrl,
        },
        {
          id: `hr-sub-${Date.now()}`,
          type: 'text',
          name: 'Studio Summary',
          x: 90,
          y: 1005,
          width: 900,
          height: 180,
          rotation: 0,
          opacity: 0.92,
          locked: false,
          hidden: false,
          text: layoutConfig.heroTagline,
          fontFamily: 'Plus Jakarta Sans',
          fontSize: 30,
          fontWeight: 'normal',
          textAlign: 'center',
          color: '#E5E7EB',
        },
      ],
    });
  };

  const renderSection = (blockId: FirstPageBlockId) => {
    if (layoutConfig.hidden.includes(blockId)) return null;

    if (blockId === 'hero') {
      return (
        <div key="hero" className="space-y-5">
          {/* Primary Hero Stage: Inspired by the luminous halo showcase on #17181C */}
          <section className="studio-reference-halo relative overflow-hidden rounded-2xl px-6 py-7 sm:px-9 sm:py-9">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 right-10 h-72 w-72 rounded-full blur-3xl opacity-25"
              style={{ background: layoutConfig.accentHex }}
            />

            <div className="relative z-10 grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
              {/* Left Column: Clean Typographic Command & Primary CTAs */}
              <div className="flex flex-col justify-between gap-6 lg:col-span-6">
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#A1A1AA]">
                    <span style={{ color: layoutConfig.accentHex }} className="font-semibold">
                      {layoutConfig.heroKicker}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{experienceMode === 'beginner' ? 'Guided Workspace' : 'Pro Layer Mode'}</span>
                  </div>

                  <h1 className="techman-editorial-display text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-[2.65rem]">
                    {layoutConfig.heroTitle}
                  </h1>

                  <p className="max-w-xl text-sm leading-relaxed text-[#A1A1AA] sm:text-base">
                    {layoutConfig.heroTagline}
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onNavigate('video-editor')}
                      style={{ backgroundColor: layoutConfig.accentHex }}
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap cursor-pointer"
                    >
                      <span>Open Video Editor</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('graphic-design')}
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-white/12 bg-[#25262B] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#2E3038] whitespace-nowrap cursor-pointer"
                    >
                      <PenTool className="h-3.5 w-3.5 text-[#8B5CF6]" aria-hidden="true" />
                      <span>Graphic Studio</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('poster-editor')}
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-white/12 bg-[#101114] px-4 py-2 text-xs font-medium text-[#A1A1AA] transition-colors hover:bg-[#25262B] hover:text-white whitespace-nowrap cursor-pointer"
                    >
                      <ScanSearch className="h-3.5 w-3.5 text-[#3B82F6]" aria-hidden="true" />
                      <span>Poster Editor</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenHeroAsEditableLayers}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/12 bg-transparent px-3.5 py-2 text-xs font-medium text-[#A1A1AA] transition-colors hover:bg-[#25262B] hover:text-white whitespace-nowrap cursor-pointer"
                    >
                      <span>Edit as Layers</span>
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Clean quick workflow pills replaced with crisp borderless action rail */}
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/[0.08] pt-3.5 text-xs text-[#A1A1AA]">
                    <button
                      type="button"
                      onClick={() => onNavigate('image-to-video')}
                      className="hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Image to Video
                    </button>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => onNavigate('script-to-video')}
                      className="hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Script to Video
                    </button>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => onNavigate('image-generator')}
                      className="hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                    >
                      AI Image Generator
                    </button>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => onNavigate('ai-assistant')}
                      className="text-[#8B5CF6] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Ask AI Assistant
                    </button>
                  </div>
                </div>
              </div>

              {/* Right Column: Reference-Inspired Showcase Preview Frame */}
              <div className="lg:col-span-6 flex flex-col justify-between">
                <div className="relative h-full overflow-hidden rounded-xl border border-white/[0.08] bg-[#101114] p-2.5 flex flex-col justify-between">
                  <div className="relative aspect-[16/9] w-full overflow-hidden rounded-lg bg-[#101114]">
                    <video
                      src={STUDIO_MEDIA_ASSETS.referenceShowcaseVideo}
                      poster={heroImageUrl}
                      autoPlay
                      loop
                      muted
                      playsInline
                      className="h-full w-full object-cover"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#101114]/85 via-transparent to-transparent"
                    />
                    <div className="absolute inset-x-4 bottom-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-white">Studio Motion &amp; Layout Reel</p>
                        <p className="text-[11px] text-[#A1A1AA]">
                          11 Template Categories · 4K Export Pipeline
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate('templates')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#25262B]/90 border border-white/12 px-3 py-1.5 text-xs font-medium text-white hover:bg-[#3B82F6] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <span>Explore Templates</span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 4-Column KPI & Quick Jump Strip */}
          <section
            aria-label="Studio workspace summary"
            className="grid grid-cols-2 gap-3 lg:grid-cols-4"
          >
            <button
              type="button"
              onClick={() => onNavigate('my-projects')}
              className="group rounded-xl border border-white/[0.08] bg-[#17181C] px-4 py-3.5 text-left transition-colors hover:bg-[#25262B] cursor-pointer"
            >
              <p className="text-xs text-[#A1A1AA]">Saved Projects</p>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="font-mono text-2xl font-bold tabular-nums text-white">
                  {projects.length}
                </span>
                <span className="text-xs text-[#3B82F6] group-hover:translate-x-0.5 transition-transform">
                  Open →
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('generation-history')}
              className="group rounded-xl border border-white/[0.08] bg-[#17181C] px-4 py-3.5 text-left transition-colors hover:bg-[#25262B] cursor-pointer"
            >
              <p className="text-xs text-[#A1A1AA]">Video Renders</p>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="font-mono text-2xl font-bold tabular-nums text-white">
                  {generatedVideoCount}
                </span>
                <span className="text-xs text-[#8B5CF6] group-hover:translate-x-0.5 transition-transform">
                  History →
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('media-library')}
              className="group rounded-xl border border-white/[0.08] bg-[#17181C] px-4 py-3.5 text-left transition-colors hover:bg-[#25262B] cursor-pointer"
            >
              <p className="text-xs text-[#A1A1AA]">Asset Library</p>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="font-mono text-2xl font-bold tabular-nums text-white">
                  {media.length}
                </span>
                <span className="text-xs text-[#A1A1AA] group-hover:text-white transition-colors">
                  Browse →
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="group rounded-xl border border-white/[0.08] bg-[#17181C] px-4 py-3.5 text-left transition-colors hover:bg-[#25262B] cursor-pointer"
            >
              <p className="text-xs text-[#A1A1AA]">Connected Engines</p>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="font-mono text-2xl font-bold tabular-nums text-white">
                  {connectedProviderCount} / 6
                </span>
                <span className="text-xs text-[#A1A1AA] group-hover:text-white transition-colors">
                  Configure →
                </span>
              </div>
            </button>
          </section>
        </div>
      );
    }

    if (blockId === 'chapter') {
      return (
        <InteractiveChapterBand
          key="chapter"
          onNavigate={onNavigate}
          onOpenEditableGraphicDoc={onOpenEditableGraphicDoc}
          isPageEditMode={isEditingLayout}
          customAccentHex={layoutConfig.accentHex}
        />
      );
    }

    if (blockId === 'aura') {
      return (
        <AuraSuiteGalleryBand
          key="aura"
          onNavigate={onNavigate}
          onOpenEditableGraphicDoc={onOpenEditableGraphicDoc}
          isPageEditMode={isEditingLayout}
          customAccentHex={layoutConfig.accentHex}
        />
      );
    }

    if (blockId === 'directory') {
      return (
        <section
          key="directory"
          className="rounded-2xl border border-white/[0.08] bg-[#17181C] px-5 py-6 sm:px-7 sm:py-7 space-y-5"
        >
          <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-1">
              <p className="font-mono text-xs text-[#8B5CF6]">Studio Tools</p>
              <h2 className="text-xl font-bold text-white">All 16 Creative Modules</h2>
              <p className="text-xs text-[#A1A1AA]">
                Launch any AI generation, graphic layout, motion stage, or audio mastering tool directly.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-white/[0.08] bg-[#101114] p-1">
                {(
                  [
                    { id: 'all', label: 'All (16)' },
                    { id: 'design-motion', label: 'Design & Motion' },
                    { id: 'video-audio', label: 'Video & Audio' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setToolFilter(tab.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      toolFilter === tab.id
                        ? 'bg-[#25262B] text-white'
                        : 'text-[#A1A1AA] hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => onToggleMode(experienceMode === 'beginner' ? 'advanced' : 'beginner')}
                className="rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs font-medium text-[#A1A1AA] hover:bg-[#25262B] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                {experienceMode === 'beginner' ? 'Switch to Advanced' : 'Switch to Beginner'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {filteredTools.map(({ id, title, detail, indexLabel, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => onNavigate(id)}
                className="group flex flex-col justify-between rounded-xl border border-white/[0.06] bg-[#101114] p-4 text-left transition-all duration-150 hover:border-[#3B82F6]/45 hover:bg-[#25262B] cursor-pointer"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#17181C] border border-white/[0.08] text-[#3B82F6] transition-colors group-hover:bg-[#3B82F6] group-hover:text-white">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <span className="font-mono text-xs tabular-nums text-[#A1A1AA]">
                    {indexLabel}
                  </span>
                </div>
                <div className="mt-4 space-y-1">
                  <p className="text-sm font-semibold text-white group-hover:text-[#60A5FA] transition-colors">
                    {title}
                  </p>
                  <p className="text-xs leading-relaxed text-[#A1A1AA]">{detail}</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      );
    }

    return (
      <section key="activity" className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Recent Projects */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#17181C] p-5 sm:p-6 lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] pb-3">
            <div>
              <p className="font-mono text-xs text-[#A1A1AA]">Workspace Files</p>
              <h2 className="text-base font-bold text-white">Recent Projects</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('my-projects')}
              className="text-xs font-semibold text-[#3B82F6] hover:text-white cursor-pointer whitespace-nowrap"
            >
              View all projects
            </button>
          </div>
          {projects.length === 0 ? (
            <p className="text-xs text-[#A1A1AA]">
              No saved projects yet. Save a composition from any studio workflow.
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {projects.slice(0, 4).map((proj) => (
                <div
                  key={proj.id}
                  className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {proj.thumbnailUrl ? (
                      <img
                        src={proj.thumbnailUrl}
                        alt={proj.name}
                        referrerPolicy="no-referrer"
                        className="h-11 w-16 shrink-0 rounded-lg object-cover border border-white/[0.08]"
                      />
                    ) : (
                      <div className="flex h-11 w-16 shrink-0 items-center justify-center rounded-lg bg-[#101114] border border-white/[0.08] text-xs text-[#A1A1AA] font-mono">
                        {proj.aspectRatio}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">{proj.name}</p>
                      <p className="text-xs text-[#A1A1AA] font-mono tabular-nums">
                        {proj.category} · {proj.aspectRatio} · {proj.durationSec}s
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenProject(proj.id)}
                    className="rounded-lg border border-white/12 bg-[#25262B] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#3B82F6] hover:border-[#3B82F6] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  >
                    Open
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Activity */}
        <div
          data-testid="dashboard-activity-card"
          className="rounded-2xl border border-white/[0.08] bg-[#17181C] p-5 sm:p-6 lg:col-span-5 flex flex-col justify-between space-y-4"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-[#8B5CF6]" aria-hidden="true" />
                <h2 className="text-base font-bold text-white">Recent Activity</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('generation-history')}
                className="text-xs font-medium text-[#A1A1AA] hover:text-white cursor-pointer whitespace-nowrap"
              >
                Full history
              </button>
            </div>

            {jobs.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/12 bg-[#101114] p-6 text-center space-y-2">
                <ImageIcon className="mx-auto h-6 w-6 text-[#A1A1AA]" aria-hidden="true" />
                <p className="text-xs font-semibold text-white">No recent studio activity</p>
                <p className="text-xs text-[#A1A1AA]">
                  Your design, voice, motion, and 4K export jobs will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {jobs.slice(0, 5).map((job) => (
                  <div
                    key={job.id}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-white">{job.title}</p>
                      <p className="text-[11px] text-[#A1A1AA]">
                        {job.kind} · {job.model}
                      </p>
                    </div>
                    <span className="font-mono text-xs text-[#A1A1AA] shrink-0">
                      {job.isDemo ? 'Demo' : job.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-white/[0.08] pt-3 text-xs text-[#A1A1AA]">
            <span>Manage users, plans &amp; security</span>
            <button
              type="button"
              onClick={() => onNavigate('admin-panel')}
              className="font-semibold text-[#3B82F6] hover:text-white cursor-pointer"
            >
              Open Admin Panel
            </button>
          </div>
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-6">
      {/* Editable First-Page Spotlight & Layout Bar */}
      <div
        data-testid="firstpage-layout-bar"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#17181C] px-4 py-2.5"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-[#A1A1AA] mr-1">Top Section:</span>
          {(
            [
              { id: 'hero', label: 'Studio Hero' },
              { id: 'aura', label: 'Showcase Reel' },
              { id: 'directory', label: 'Tools Grid' },
              { id: 'chapter', label: 'Workflow' },
            ] as const
          ).map((btn) => {
            const isTop = layoutConfig.order[0] === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => pinBlockToTop(btn.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  isTop
                    ? 'bg-[#25262B] text-white border border-[#3B82F6]/40'
                    : 'text-[#A1A1AA] hover:bg-[#25262B]/60 hover:text-white'
                }`}
              >
                {btn.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleOpenHeroAsEditableLayers}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#101114] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#25262B] cursor-pointer whitespace-nowrap"
          >
            <PenTool className="h-3.5 w-3.5 text-[#3B82F6]" aria-hidden="true" />
            <span>Open in Layer Editor</span>
          </button>
          <button
            type="button"
            data-testid="edit-firstpage-layout-btn"
            onClick={() => setIsEditingLayout((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              isEditingLayout
                ? 'bg-white text-[#101114]'
                : 'bg-[#8B5CF6] text-white hover:bg-[#7C3AED]'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isEditingLayout ? 'Done Customizing' : 'Customize Layout'}</span>
          </button>
        </div>
      </div>

      {/* Inline Editable Layout Customizer Drawer */}
      {isEditingLayout && (
        <div
          data-testid="firstpage-layout-editor"
          className="rounded-2xl border border-[#8B5CF6]/40 bg-[#17181C] p-5 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
            <div>
              <p className="font-mono text-xs text-[#8B5CF6]">Live Dashboard Customizer</p>
              <h2 className="text-sm font-bold text-white">
                Reorder sections, toggle visibility, or update studio hero text and accent color
              </h2>
            </div>
            <button
              type="button"
              onClick={resetLayout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#101114] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#25262B] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset Default</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Section Order & Show/Hide Controls */}
            <div className="space-y-2 lg:col-span-6">
              <p className="text-xs font-semibold text-[#A1A1AA]">Section Order &amp; Visibility</p>
              <div className="space-y-2">
                {layoutConfig.order.map((blockId, idx) => {
                  const isHidden = layoutConfig.hidden.includes(blockId);
                  return (
                    <div
                      key={blockId}
                      className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#101114] px-3.5 py-2.5 text-xs"
                    >
                      <span
                        className={
                          isHidden ? 'text-[#A1A1AA]/50 line-through' : 'font-semibold text-white'
                        }
                      >
                        {BLOCK_LABELS[blockId]}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label={`Move ${blockId} up`}
                          disabled={idx === 0}
                          onClick={() => moveBlock(blockId, -1)}
                          className="rounded-md border border-white/12 p-1.5 text-white/80 hover:bg-[#25262B] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Move ${blockId} down`}
                          disabled={idx === layoutConfig.order.length - 1}
                          onClick={() => moveBlock(blockId, 1)}
                          className="rounded-md border border-white/12 p-1.5 text-white/80 hover:bg-[#25262B] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Toggle ${blockId} visibility`}
                          onClick={() => toggleBlockVisibility(blockId)}
                          className={`rounded-md border px-2 py-1.5 text-xs font-medium cursor-pointer ${
                            isHidden
                              ? 'border-white/12 text-[#A1A1AA]'
                              : 'border-[#3B82F6]/40 bg-[#3B82F6]/15 text-[#60A5FA]'
                          }`}
                        >
                          {isHidden ? (
                            <EyeOff className="h-3.5 w-3.5" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Live Brand Copy, Accent Color & Hero Image Controls */}
            <div className="space-y-3 lg:col-span-6">
              <p className="text-xs font-semibold text-[#A1A1AA]">
                Studio Hero Text &amp; Accent Color
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-xs">
                  <span className="text-[#A1A1AA]">Brand Kicker</span>
                  <input
                    type="text"
                    value={layoutConfig.heroKicker}
                    onChange={(e) =>
                      setLayoutConfig((prev) => ({ ...prev, heroKicker: e.target.value }))
                    }
                    className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-[#A1A1AA]">Hero Title</span>
                  <input
                    type="text"
                    value={layoutConfig.heroTitle}
                    onChange={(e) =>
                      setLayoutConfig((prev) => ({ ...prev, heroTitle: e.target.value }))
                    }
                    className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
                  />
                </label>
              </div>
              <label className="block space-y-1 text-xs">
                <span className="text-[#A1A1AA]">Hero Description</span>
                <textarea
                  rows={2}
                  value={layoutConfig.heroTagline}
                  onChange={(e) =>
                    setLayoutConfig((prev) => ({ ...prev, heroTagline: e.target.value }))
                  }
                  className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[#A1A1AA]">Accent:</span>
                  {['#3B82F6', '#8B5CF6', '#6366F1', '#10B981'].map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Set accent color ${hex}`}
                      onClick={() => setLayoutConfig((prev) => ({ ...prev, accentHex: hex }))}
                      className={`h-6 w-6 rounded-full border-2 cursor-pointer ${
                        layoutConfig.accentHex === hex ? 'border-white scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>

                <label className="flex items-center gap-2 text-xs">
                  <span className="text-[#A1A1AA]">Poster Visual:</span>
                  <select
                    value={layoutConfig.heroVisualKey}
                    onChange={(e) =>
                      setLayoutConfig((prev) => ({
                        ...prev,
                        heroVisualKey: e.target.value as FirstPageLayoutConfig['heroVisualKey'],
                      }))
                    }
                    className="rounded-lg border border-white/12 bg-[#101114] px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="heroBackdrop">Cinema Stage Backdrop</option>
                    <option value="cyberWorkstation">Studio Workstation</option>
                    <option value="avatarFemale">Educator Portrait</option>
                    <option value="avatarMale">Host Portrait</option>
                  </select>
                </label>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Render Sections in User's Custom Order */}
      <div className="space-y-6">{layoutConfig.order.map((blockId) => renderSection(blockId))}</div>
    </div>
  );
}
