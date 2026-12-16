import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  Layers,
  PenTool,
  Play,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { STUDIO_MEDIA_ASSETS } from '../data';
import type { GraphicDocument, StudioSectionId } from '../types';

export interface ShowcaseEditableProps {
  onNavigate: (section: StudioSectionId) => void;
  onOpenEditableGraphicDoc?: (doc: GraphicDocument) => void;
  isPageEditMode?: boolean;
  customAccentHex?: string;
}

type ChapterId = 'intro' | 'problem' | 'use-case' | 'cta';

interface ChapterSpec {
  id: ChapterId;
  index: string;
  label: string;
  kicker: string;
  headlinePrefix: string;
  headlineHighlight: string;
  summary: string;
  targetSection: StudioSectionId;
  actionLabel: string;
  rulerPercent: number;
  bullets: string[];
  visualAsset: string;
}

const DEFAULT_CHAPTERS: ChapterSpec[] = [
  {
    id: 'intro',
    index: '01',
    label: 'Design Canvas',
    kicker: 'Graphic Design & Posters',
    headlinePrefix: 'Every creation starts with ',
    headlineHighlight: 'editable precision.',
    summary:
      'Design posters, flyers, thumbnails, and certificates with non-destructive layers, blend modes, and clean PDF export.',
    targetSection: 'graphic-design',
    actionLabel: 'Open Graphic Studio',
    rulerPercent: 14,
    bullets: ['11 Template Categories', 'PSD-Style Layer Canvas', '300 DPI Print PDF'],
    visualAsset: STUDIO_MEDIA_ASSETS.heroBackdrop,
  },
  {
    id: 'problem',
    index: '02',
    label: 'Poster AI',
    kicker: 'Reference to Poster',
    headlinePrefix: 'Turn any reference poster into ',
    headlineHighlight: 'movable layers.',
    summary:
      'Upload an inspiration poster or campaign graphic to extract headlines, color palettes, and framing into an editable layout.',
    targetSection: 'poster-editor',
    actionLabel: 'Open Poster Editor',
    rulerPercent: 39,
    bullets: ['Smart OCR Extraction', 'Brand Color Matching', 'One-Click Typography Swap'],
    visualAsset: STUDIO_MEDIA_ASSETS.cyberWorkstation,
  },
  {
    id: 'use-case',
    index: '03',
    label: 'Motion & 4K',
    kicker: 'Timeline & Motion Suite',
    headlinePrefix: 'Animate typography, audio, and ',
    headlineHighlight: '4K timelines fast.',
    summary:
      'Combine multi-track video editing, kinetic type, glowing captions, and multilingual voiceovers in one cohesive dark workspace.',
    targetSection: 'video-editor',
    actionLabel: 'Open Video Editor',
    rulerPercent: 65,
    bullets: ['Kinetic Type & Keyframes', 'Word-Sync Captions', '4K H.264 & 9:16 Reels'],
    visualAsset: STUDIO_MEDIA_ASSETS.avatarFemale,
  },
  {
    id: 'cta',
    index: '04',
    label: 'AI Copilot',
    kicker: 'Claude Studio Intelligence',
    headlinePrefix: 'Critique, generate, and ',
    headlineHighlight: 'ship faster.',
    summary:
      'Collaborate with specialized AI agents in English or Tamil to refine layouts, script scenes, and manage your project library.',
    targetSection: 'ai-assistant',
    actionLabel: 'Open AI Assistant',
    rulerPercent: 90,
    bullets: ['9 Specialized Agents', 'English & Tamil Support', 'Isolated Project Memory'],
    visualAsset: STUDIO_MEDIA_ASSETS.avatarMale,
  },
];

interface AuraModuleSlide {
  indexLabel: string;
  brandTag: string;
  title: string;
  description: string;
  detailCopy: string;
  imageUrl: string;
  videoUrl?: string;
  targetSection: StudioSectionId;
  specPages: Array<{
    cols: Array<{ heading: string; line1: string; line2: string }>;
  }>;
  packageItems: Array<{ num: string; name: string; note: string }>;
  tierPriceLabel: string;
}

const DEFAULT_AURA_SLIDES: AuraModuleSlide[] = [
  {
    indexLabel: '01',
    brandTag: 'TECHMAN · MOTION SHOWCASE',
    title: 'Creative Suite Workspace',
    description:
      'Precision graphic layers, interactive kinetic motion stages, and real-time 4K video rendering unified under one clean studio interface.',
    detailCopy:
      'Inspired by ultra-minimal hardware and product showcases—every frame, caption, color stop, and layer remains editable across devices.',
    imageUrl: STUDIO_MEDIA_ASSETS.heroBackdrop,
    videoUrl: STUDIO_MEDIA_ASSETS.referenceShowcaseVideo,
    targetSection: 'graphic-design',
    tierPriceLabel: 'Free to LKR 20,000 / mo',
    specPages: [
      {
        cols: [
          { heading: 'Canvas & Posters', line1: 'Poster 4:5 · Flyer A4', line2: '1280×720 · Custom Sizes' },
          { heading: 'Layer Engine', line1: 'Blend modes & masks', line2: 'Lock, group & align' },
          { heading: 'Multilingual Type', line1: 'English · Tamil · Sinhala', line2: 'Condensed & editorial' },
        ],
      },
      {
        cols: [
          { heading: 'Export Formats', line1: 'PNG · JPG · Print PDF', line2: 'MP4 H.264 & WebM' },
          { heading: 'Template Library', line1: '11 studio categories', line2: 'One-click customization' },
          { heading: 'Cloud Sync', line1: 'Firestore auto-save', line2: 'Isolated workspace' },
        ],
      },
    ],
    packageItems: [
      { num: '1', name: 'Graphic & Poster Editor', note: 'Multi-layer posters, flyers & thumbnails.' },
      { num: '2', name: 'Motion & Kinetic Type', note: 'Keyframed reveals, lower thirds & stingers.' },
      { num: '3', name: '4K Timeline & Audio', note: 'Multi-track V1/V2 cuts, DSP EQ & voiceover.' },
    ],
  },
  {
    indexLabel: '02',
    brandTag: 'TECHMAN · POSTER RECONSTRUCT',
    title: 'Reference Studio R2',
    description:
      'Reconstruct inspiration posters or campaign graphics directly into movable headlines, color palettes, and editable photo frames.',
    detailCopy:
      'Skip manual layout guessing—convert static visual references into clean editable TECHMAN layers in seconds.',
    imageUrl: STUDIO_MEDIA_ASSETS.cyberWorkstation,
    targetSection: 'poster-editor',
    tierPriceLabel: 'Starter · LKR 5,000',
    specPages: [
      {
        cols: [
          { heading: 'Layer Detection', line1: 'OCR headline extraction', line2: 'Auto-bounding boxes' },
          { heading: 'Color Sampling', line1: '5-swatch hex matching', line2: 'Instant gradient match' },
          { heading: 'Canvas Handoff', line1: 'Direct open in Editor', line2: 'Fully editable text' },
        ],
      },
      {
        cols: [
          { heading: 'Input Formats', line1: 'PNG · JPG · WebP uploads', line2: 'High-res poster scans' },
          { heading: 'Font Matching', line1: 'Display & body pairing', line2: 'Multilingual fallback' },
          { heading: 'Secure Proxy', line1: 'Server OCR + local mode', line2: 'Zero exposed secrets' },
        ],
      },
    ],
    packageItems: [
      { num: '1', name: 'Reference Reconstructor', note: 'Upload any reference graphic to rebuild.' },
      { num: '2', name: 'Palette Extractor', note: 'Live color swatches synced to canvas.' },
      { num: '3', name: 'Poster Layer Editor', note: 'Fine-tune spacing, masks & blend modes.' },
    ],
  },
  {
    indexLabel: '03',
    brandTag: 'TECHMAN · VIDEO & AUDIO',
    title: 'Motion & 4K Suite M4',
    description:
      'Multi-track video timeline paired with Image-to-Video camera motion, Script-to-Video automation, and studio DSP audio mastering.',
    detailCopy:
      'Switch seamlessly between widescreen 16:9 cinema exports and 9:16 vertical reels with synchronized captions and voice tracks.',
    imageUrl: STUDIO_MEDIA_ASSETS.avatarFemale,
    targetSection: 'video-editor',
    tierPriceLabel: 'Pro · LKR 10,000',
    specPages: [
      {
        cols: [
          { heading: 'Output Quality', line1: '720p · 1080p · 4K UHD', line2: '24 / 30 / 60 FPS' },
          { heading: 'AI Pipelines', line1: 'Image & Script to Video', line2: 'Story & Scene builder' },
          { heading: 'Audio Mastering', line1: 'Voiceover + SFX + EQ', line2: 'Auto music ducking' },
        ],
      },
      {
        cols: [
          { heading: 'Aspect Ratios', line1: '16:9 Cinema · 9:16 Reel', line2: '1:1 Square feed' },
          { heading: 'Multilingual VO', line1: 'Tamil · English · Sinhala', line2: 'Male & female talents' },
          { heading: 'Subtitles', line1: 'Word-sync CaptionKit', line2: 'SRT / VTT exports' },
        ],
      },
    ],
    packageItems: [
      { num: '1', name: 'Multi-Track Video Editor', note: 'Trim, transitions, PiP & overlays.' },
      { num: '2', name: 'Image & Script to Video', note: 'Animate stills or scripts into timelines.' },
      { num: '3', name: 'Audio & Voice Studio', note: 'Multilingual narration, SFX & DSP rack.' },
    ],
  },
];

function buildEditableGraphicFromShowcase(opts: {
  title: string;
  kicker: string;
  headline: string;
  summary: string;
  imageUrl: string;
  accentHex: string;
}): GraphicDocument {
  const now = new Date().toISOString();
  return {
    id: `editable-showcase-${Date.now()}`,
    title: opts.title,
    presetId: 'poster',
    category: 'Poster',
    width: 1080,
    height: 1350,
    backgroundType: 'gradient',
    backgroundColor: '#101114',
    gradientEndColor: '#1E1B3A',
    gradientAngle: 145,
    palette: ['#101114', opts.accentHex, '#8B5CF6', '#FFFFFF'],
    updatedAt: now,
    layers: [
      {
        id: `sh-badge-${Date.now()}`,
        type: 'shape',
        name: 'Top Accent Pill',
        x: 72,
        y: 72,
        width: 360,
        height: 52,
        rotation: 0,
        opacity: 1,
        locked: false,
        hidden: false,
        shapeType: 'pill',
        backgroundColor: opts.accentHex,
        borderRadius: 26,
      },
      {
        id: `sh-kicker-${Date.now()}`,
        type: 'text',
        name: 'Kicker Label',
        x: 84,
        y: 83,
        width: 336,
        height: 34,
        rotation: 0,
        opacity: 1,
        locked: false,
        hidden: false,
        text: opts.kicker.toUpperCase(),
        fontFamily: 'Poppins',
        fontSize: 20,
        fontWeight: '800',
        textAlign: 'center',
        color: '#FFFFFF',
      },
      {
        id: `sh-head-${Date.now()}`,
        type: 'text',
        name: 'Main Headline',
        x: 72,
        y: 158,
        width: 936,
        height: 190,
        rotation: 0,
        opacity: 1,
        locked: false,
        hidden: false,
        text: opts.headline,
        fontFamily: 'Fira Sans Condensed',
        fontSize: 78,
        fontWeight: '800',
        textAlign: 'left',
        color: '#FFFFFF',
      },
      {
        id: `sh-img-${Date.now()}`,
        type: 'image',
        name: 'Showcase Visual',
        x: 72,
        y: 380,
        width: 936,
        height: 560,
        rotation: 0,
        opacity: 1,
        locked: false,
        hidden: false,
        borderRadius: 24,
        imageUrl: opts.imageUrl,
      },
      {
        id: `sh-card-${Date.now()}`,
        type: 'shape',
        name: 'Bottom Editorial Card',
        x: 72,
        y: 975,
        width: 936,
        height: 290,
        rotation: 0,
        opacity: 1,
        locked: false,
        hidden: false,
        shapeType: 'rounded',
        backgroundColor: '#17181C',
        borderColor: opts.accentHex,
        borderWidth: 3,
        borderRadius: 24,
      },
      {
        id: `sh-body-${Date.now()}`,
        type: 'text',
        name: 'Summary Text',
        x: 108,
        y: 1015,
        width: 864,
        height: 210,
        rotation: 0,
        opacity: 1,
        locked: false,
        hidden: false,
        text: opts.summary,
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 30,
        fontWeight: 'normal',
        textAlign: 'left',
        color: '#E5E7EB',
      },
    ],
  };
}

export function InteractiveChapterBand({
  onNavigate,
  onOpenEditableGraphicDoc,
  isPageEditMode = false,
  customAccentHex = '#3B82F6',
}: ShowcaseEditableProps) {
  const [chapters, setChapters] = useState<ChapterSpec[]>(DEFAULT_CHAPTERS);
  const [activeChapterIdx, setActiveChapterIdx] = useState(0);

  const activeChapter = chapters[activeChapterIdx];

  useEffect(() => {
    if (isPageEditMode) return;
    const timer = window.setInterval(() => {
      setActiveChapterIdx((prev) => (prev + 1) % chapters.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [isPageEditMode, chapters.length]);

  const updateChapterField = (
    field: 'kicker' | 'headlinePrefix' | 'headlineHighlight' | 'summary',
    value: string
  ) => {
    setChapters((prev) =>
      prev.map((ch, idx) => (idx === activeChapterIdx ? { ...ch, [field]: value } : ch))
    );
  };

  return (
    <section
      aria-label="Interactive workflow walkthrough"
      className="sleeko-stage-surround overflow-hidden rounded-2xl p-5 sm:p-7"
    >
      <div className="mb-4 flex items-center justify-between text-xs text-[#A1A1AA]">
        <div className="inline-flex items-center gap-2 font-medium text-white">
          <Layers className="h-4 w-4 text-[#8B5CF6]" aria-hidden="true" />
          <span>Interactive Studio Workflow</span>
        </div>
        <span className="font-mono text-xs tabular-nums text-[#A1A1AA]">
          {activeChapter.index} / 04 · {activeChapter.label}
        </span>
      </div>

      <div className="sleeko-white-mist relative overflow-hidden rounded-xl border border-white/[0.08] p-5 sm:p-7 text-white">
        <div className="grid grid-cols-1 items-center gap-7 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-[#8B5CF6]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {isPageEditMode ? (
                <input
                  type="text"
                  aria-label="Edit chapter kicker"
                  value={activeChapter.kicker}
                  onChange={(e) => updateChapterField('kicker', e.target.value)}
                  className="rounded-md border border-white/15 bg-[#101114] px-2.5 py-1 text-xs font-medium text-white"
                />
              ) : (
                <span>{activeChapter.kicker}</span>
              )}
            </div>

            {isPageEditMode ? (
              <div className="space-y-2">
                <input
                  type="text"
                  aria-label="Edit chapter headline prefix"
                  value={activeChapter.headlinePrefix}
                  onChange={(e) => updateChapterField('headlinePrefix', e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[#101114] px-3 py-1.5 text-lg font-semibold text-white"
                />
                <input
                  type="text"
                  aria-label="Edit chapter highlight text"
                  value={activeChapter.headlineHighlight}
                  onChange={(e) => updateChapterField('headlineHighlight', e.target.value)}
                  className="w-full rounded-lg border border-[#3B82F6]/40 bg-[#101114] px-3 py-1.5 text-lg font-semibold text-[#60A5FA]"
                />
              </div>
            ) : (
              <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl [text-wrap:balance]">
                {activeChapter.headlinePrefix}
                <span className="text-[#60A5FA]">{activeChapter.headlineHighlight}</span>
                <span
                  aria-hidden="true"
                  className="sleeko-caret ml-1 inline-block h-[0.9em] w-[2px] translate-y-[2px] bg-[#3B82F6]"
                />
              </h2>
            )}

            {isPageEditMode ? (
              <textarea
                rows={2}
                aria-label="Edit chapter summary"
                value={activeChapter.summary}
                onChange={(e) => updateChapterField('summary', e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#101114] px-3 py-2 text-sm text-[#A1A1AA]"
              />
            ) : (
              <p className="max-w-xl text-sm leading-relaxed text-[#A1A1AA]">
                {activeChapter.summary}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-white/85">
              {activeChapter.bullets.map((item) => (
                <span key={item} className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-[#3B82F6]" aria-hidden="true" />
                  <span>{item}</span>
                </span>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onNavigate(activeChapter.targetSection)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#2563EB] cursor-pointer whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                <span>{activeChapter.actionLabel}</span>
              </button>
              {onOpenEditableGraphicDoc && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenEditableGraphicDoc(
                      buildEditableGraphicFromShowcase({
                        title: `Editable · ${activeChapter.kicker}`,
                        kicker: activeChapter.kicker,
                        headline: `${activeChapter.headlinePrefix}${activeChapter.headlineHighlight}`,
                        summary: activeChapter.summary,
                        imageUrl: activeChapter.visualAsset,
                        accentHex: customAccentHex,
                      })
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#17181C] px-4 py-2 text-xs font-medium text-white hover:bg-[#25262B] cursor-pointer whitespace-nowrap"
                >
                  <PenTool className="h-3.5 w-3.5 text-[#8B5CF6]" aria-hidden="true" />
                  <span>Edit Layers</span>
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="relative overflow-hidden rounded-xl border border-white/[0.08] bg-[#101114] p-2">
              <div className="relative aspect-[16/10] overflow-hidden rounded-lg">
                <img
                  src={activeChapter.visualAsset}
                  alt={activeChapter.kicker}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#101114]/85 via-transparent to-transparent"
                />
                <div className="absolute inset-x-3 bottom-3 flex items-center justify-between text-xs text-white">
                  <span className="font-medium">{activeChapter.kicker}</span>
                  <span className="font-mono text-[11px] text-[#A1A1AA]">
                    {activeChapter.index} · Ready
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 4-Tab Chapter Bar with Illuminated Beam */}
      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {chapters.map((chap, idx) => {
          const isActive = idx === activeChapterIdx;
          return (
            <button
              key={chap.id}
              type="button"
              onClick={() => setActiveChapterIdx(idx)}
              className={`relative overflow-hidden rounded-xl px-4 py-2.5 text-center text-xs font-medium transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#25262B] text-white border border-[#3B82F6]/40'
                  : 'bg-[#101114] text-[#A1A1AA] border border-white/[0.06] hover:bg-[#25262B]/60 hover:text-white'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="sleeko-beam-glow pointer-events-none absolute inset-x-0 bottom-0 h-[2px]"
                />
              )}
              <span className="relative z-10">{chap.label}</span>
            </button>
          );
        })}
      </div>

      {/* Subtle Scrub Tick-Ruler Bar */}
      <div className="mt-3 relative h-4 flex items-center" aria-hidden="true">
        <div className="flex w-full items-center justify-between px-1">
          {Array.from({ length: 36 }).map((_, i) => (
            <span
              key={i}
              className={`block w-px ${i % 6 === 0 ? 'h-2.5 bg-white/35' : 'h-1.5 bg-white/12'}`}
            />
          ))}
        </div>
        <span
          className="sleeko-beam-core absolute top-0 bottom-0 w-[2.5px] rounded-full transition-all duration-500"
          style={{ left: `${activeChapter.rulerPercent}%` }}
        />
      </div>
    </section>
  );
}

export function AuraSuiteGalleryBand({
  onNavigate,
  onOpenEditableGraphicDoc,
  isPageEditMode = false,
  customAccentHex = '#3B82F6',
}: ShowcaseEditableProps) {
  const [slides, setSlides] = useState<AuraModuleSlide[]>(DEFAULT_AURA_SLIDES);
  const [auraSlideIdx, setAuraSlideIdx] = useState(0);
  const [auraViewMode, setAuraViewMode] = useState<'gallery' | 'specs' | 'package'>('gallery');
  const [specPageIdx, setSpecPageIdx] = useState(0);
  const [glideClass, setGlideClass] = useState('glide-chassis');

  const activeSlide = slides[auraSlideIdx];
  const activeSpecPage = activeSlide.specPages[specPageIdx % activeSlide.specPages.length];

  const updateSlideField = (field: 'brandTag' | 'title' | 'description', value: string) => {
    setSlides((prev) =>
      prev.map((sl, idx) => (idx === auraSlideIdx ? { ...sl, [field]: value } : sl))
    );
  };

  const cycleAuraSlide = (direction: 1 | -1) => {
    setGlideClass('glide-chassis-exit');
    window.setTimeout(() => {
      setAuraSlideIdx((prev) => (prev + direction + slides.length) % slides.length);
      setSpecPageIdx(0);
      setGlideClass('glide-chassis-enter-start');
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setGlideClass('glide-chassis');
        });
      });
    }, 200);
  };

  return (
    <section
      aria-label="Studio module showcase gallery"
      className="studio-reference-halo relative overflow-hidden rounded-2xl px-5 py-6 text-white sm:px-8 sm:py-7"
    >
      {/* Clean Minimal Top Rail matching Reference Showcase Structure */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4 text-xs">
        <div className="flex items-center gap-2 font-semibold text-white">
          <PenTool className="h-4 w-4 text-[#3B82F6]" aria-hidden="true" />
          <span>TECHMAN Studio Architecture</span>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-[#A1A1AA]">
          {(
            [
              { id: 'gallery', label: 'Overview' },
              { id: 'specs', label: 'Specifications' },
              { id: 'package', label: 'Suite Includes' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setAuraViewMode(item.id)}
              className={`pb-0.5 transition-colors cursor-pointer whitespace-nowrap ${
                auraViewMode === item.id
                  ? 'font-semibold text-white border-b-2 border-[#3B82F6]'
                  : 'hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Mode 1: Horizontal Glide Gallery View */}
      {auraViewMode === 'gallery' && (
        <div className="mt-6 grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5 glide-copy">
            {isPageEditMode ? (
              <input
                type="text"
                aria-label="Edit gallery brand tag"
                value={activeSlide.brandTag}
                onChange={(e) => updateSlideField('brandTag', e.target.value)}
                className="rounded border border-[#8B5CF6]/40 bg-[#101114] px-2.5 py-1 font-mono text-xs text-[#A78BFA]"
              />
            ) : (
              <p className="font-mono text-xs font-medium text-[#8B5CF6]">{activeSlide.brandTag}</p>
            )}

            {isPageEditMode ? (
              <input
                type="text"
                aria-label="Edit gallery title"
                value={activeSlide.title}
                onChange={(e) => updateSlideField('title', e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#101114] px-3 py-1.5 text-2xl font-bold text-white"
              />
            ) : (
              <h3 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                {activeSlide.title}
              </h3>
            )}

            {isPageEditMode ? (
              <textarea
                rows={3}
                aria-label="Edit gallery description"
                value={activeSlide.description}
                onChange={(e) => updateSlideField('description', e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#101114] px-3 py-2 text-sm text-[#A1A1AA]"
              />
            ) : (
              <p className="text-sm leading-relaxed text-[#A1A1AA]">{activeSlide.description}</p>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigate(activeSlide.targetSection)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Open Module</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setAuraViewMode('specs')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#101114] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#25262B] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Explore Specs</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-[#A1A1AA]" aria-hidden="true" />
              </button>
              {onOpenEditableGraphicDoc && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenEditableGraphicDoc(
                      buildEditableGraphicFromShowcase({
                        title: `Editable · ${activeSlide.title}`,
                        kicker: activeSlide.brandTag,
                        headline: activeSlide.title,
                        summary: activeSlide.description,
                        imageUrl: activeSlide.imageUrl,
                        accentHex: customAccentHex,
                      })
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#101114] px-3.5 py-2 text-xs font-medium text-[#A1A1AA] hover:text-white hover:bg-[#25262B] cursor-pointer whitespace-nowrap"
                >
                  <PenTool className="h-3 w-3 text-[#8B5CF6]" aria-hidden="true" />
                  <span>Edit Layers</span>
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col items-end">
            <div className="relative w-full overflow-hidden rounded-xl border border-white/[0.08] bg-[#101114] p-2.5">
              <div className={glideClass}>
                {activeSlide.videoUrl ? (
                  <video
                    src={activeSlide.videoUrl}
                    poster={activeSlide.imageUrl}
                    autoPlay
                    loop
                    muted
                    playsInline
                    className="aspect-[16/9] w-full rounded-lg object-cover"
                  />
                ) : (
                  <img
                    src={activeSlide.imageUrl}
                    alt={activeSlide.title}
                    referrerPolicy="no-referrer"
                    className="aspect-[16/9] w-full rounded-lg object-cover"
                  />
                )}
              </div>
            </div>

            <div className="mt-4 flex w-full items-center justify-between">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Previous studio suite"
                  onClick={() => cycleAuraSlide(-1)}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-[#101114] text-white hover:bg-[#25262B] transition-colors cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Next studio suite"
                  onClick={() => cycleAuraSlide(1)}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-[#101114] text-white hover:bg-[#25262B] transition-colors cursor-pointer"
                >
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="font-mono text-xs font-semibold tabular-nums text-white">
                <span>{activeSlide.indexLabel}</span>
                <span className="text-[#A1A1AA]"> / 03</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mode 2: Minimalist 3-Column Spec Inspector */}
      {auraViewMode === 'specs' && (
        <div className="mt-6 grid grid-cols-1 items-center gap-8 lg:grid-cols-12 aura-stage-enter">
          <div className="lg:col-span-4">
            <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#101114] p-2">
              <img
                src={activeSlide.imageUrl}
                alt={activeSlide.title}
                referrerPolicy="no-referrer"
                className="aspect-[4/3] w-full rounded-lg object-cover"
              />
            </div>
          </div>

          <div className="space-y-5 lg:col-span-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="font-mono text-xs text-[#8B5CF6]">{activeSlide.brandTag}</p>
                <h3 className="text-2xl font-bold text-white">{activeSlide.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setAuraViewMode('package')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#60A5FA] hover:text-white cursor-pointer"
              >
                <span>Suite Includes</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <p className="text-sm leading-relaxed text-[#A1A1AA]">{activeSlide.detailCopy}</p>

            <div className="grid grid-cols-1 gap-4 border-t border-white/[0.08] pt-5 sm:grid-cols-4 items-center">
              {activeSpecPage.cols.map((col) => (
                <div key={col.heading} className="space-y-1">
                  <p className="text-xs font-semibold text-white">{col.heading}</p>
                  <p className="text-xs text-[#A1A1AA]">{col.line1}</p>
                  <p className="text-[11px] text-[#A1A1AA]/75">{col.line2}</p>
                </div>
              ))}
              <div className="flex justify-start sm:justify-end">
                <button
                  type="button"
                  aria-label="Next specification group"
                  onClick={() => setSpecPageIdx((p) => p + 1)}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-white/12 bg-[#101114] text-white hover:bg-[#3B82F6] hover:border-[#3B82F6] transition-colors cursor-pointer"
                >
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mode 3: Set Includes & Membership Access */}
      {auraViewMode === 'package' && (
        <div className="mt-6 grid grid-cols-1 items-center gap-8 lg:grid-cols-12 aura-stage-enter">
          <div className="space-y-4 lg:col-span-5">
            <p className="font-mono text-xs text-[#8B5CF6]">INCLUDED WORKSPACE</p>
            <h3 className="text-2xl font-bold text-white">Suite Includes</h3>
            <div className="space-y-3 pt-1">
              {activeSlide.packageItems.map((pkg) => (
                <div key={pkg.num} className="flex items-start gap-3">
                  <span className="font-mono text-xs font-semibold text-[#3B82F6] tabular-nums">
                    {pkg.num}.
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-white">{pkg.name}</p>
                    <p className="text-xs text-[#A1A1AA]">{pkg.note}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col items-stretch sm:items-end space-y-4">
            <div className="w-full overflow-hidden rounded-xl border border-white/[0.08] bg-[#101114] p-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {activeSlide.packageItems.map((pkg, i) => (
                  <div
                    key={pkg.num}
                    className="rounded-lg border border-white/[0.06] bg-[#17181C] p-3 space-y-1.5"
                  >
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#25262B] font-mono text-xs font-semibold text-white tabular-nums">
                      {i + 1}
                    </span>
                    <p className="text-xs font-semibold text-white">{pkg.name}</p>
                    <p className="text-[11px] text-[#A1A1AA]">{pkg.note}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex w-full flex-wrap items-center justify-between gap-4 pt-1">
              <button
                type="button"
                onClick={() => setAuraViewMode('gallery')}
                className="text-xs font-medium text-[#A1A1AA] hover:text-white cursor-pointer"
              >
                ← Back to Overview
              </button>
              <div className="flex items-center gap-4">
                <span className="text-xs font-mono tabular-nums text-[#A1A1AA]">
                  {activeSlide.tierPriceLabel}
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('account-billing')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>View Plans</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export function StudioShowcaseBands(props: ShowcaseEditableProps) {
  return (
    <div className="mt-6 space-y-6">
      <InteractiveChapterBand {...props} />
      <AuraSuiteGalleryBand {...props} />
    </div>
  );
}
