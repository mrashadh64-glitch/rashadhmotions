import { getLineOutputWindow, sanitizePlainText } from './rules.ts';
import type {
  AssetTag,
  BgKeyMode,
  CutoutMotionType,
  MediaAssetMeta,
  ReelProject,
  SceneTransitionType,
  ScriptLine,
  StylePresetId,
} from './types.ts';

export interface CreatorReferenceStyle {
  id: StylePresetId;
  assetId: string;
  name: string;
  shortLabel: string;
  tagline: string;
  videoUrl: string;
  sizeBytes: number;
  defaultCutoutMotion: CutoutMotionType;
  defaultTransition: SceneTransitionType;
  accent: string;
  swatches: [string, string, string];
  matchKeywords: string[];
}

export interface CreatorPackImageSpec {
  id: string;
  name: string;
  url: string;
  width: number;
  height: number;
  tag: AssetTag;
  bgKeyMode: BgKeyMode;
  description: string;
  matchKeywords: string[];
  preferAutoPair?: boolean;
}

export const SIGNATURE_MOTION_PRESET_IDS = new Set<StylePresetId>([
  'paper-grid',
  'film-green',
  'cream-void',
  'teal-vsl',
  'collage-sun',
]);

export const CREATOR_REFERENCE_STYLES: CreatorReferenceStyle[] = [
  {
    id: 'paper-grid',
    assetId: 'pack-vid-paper-grid',
    name: 'Paper Grid Editorial',
    shortLabel: 'Paper Grid',
    tagline: 'Graph-paper desk, cobalt disc, dashed cutout orbit',
    videoUrl: '/assets/aistudio/From_Klickpin.com-_1110770695658236765-pin-id-1110770695658236765_8b45d0d6.mp4',
    sizeBytes: 5_588_000,
    defaultCutoutMotion: 'orbit',
    defaultTransition: 'whoosh',
    accent: '#1B4BFF',
    swatches: ['#F3F4F0', '#1B4BFF', '#D91E2A'],
    matchKeywords: ['editorial', 'paper', 'grid', 'strategy', 'orbit', 'website', 'reel'],
  },
  {
    id: 'film-green',
    assetId: 'pack-vid-film-green',
    name: 'Film Strip Psychology',
    shortLabel: 'Film Green',
    tagline: 'Sprocket margin ticks, emerald serif, crosshair disc',
    videoUrl: '/assets/aistudio/From_Klickpin.com-_900016306801573756-pin-id-900016306801573756_97edd18b.mp4',
    sizeBytes: 2_202_000,
    defaultCutoutMotion: 'float',
    defaultTransition: 'whoosh',
    accent: '#129A3E',
    swatches: ['#F7F6F1', '#129A3E', '#0A0C0B'],
    matchKeywords: ['film', 'psychology', 'mind', 'ai', 'green', 'story'],
  },
  {
    id: 'cream-void',
    assetId: 'pack-vid-cream-void',
    name: 'Cream & Void Impact',
    shortLabel: 'Cream Void',
    tagline: 'Alternating cream and black beats with crimson punch',
    videoUrl: '/assets/aistudio/From_Klickpin.com-_933230354044179376-pin-id-933230354044179376_d6b4eddc.mp4',
    sizeBytes: 1_227_000,
    defaultCutoutMotion: 'pop',
    defaultTransition: 'circle-wipe',
    accent: '#E51924',
    swatches: ['#F8F4EC', '#08080A', '#E51924'],
    matchKeywords: ['bold', 'impact', 'hook', 'contrast', 'red', 'cream'],
  },
  {
    id: 'teal-vsl',
    assetId: 'pack-vid-teal-vsl',
    name: 'Dark Teal VSL Glass',
    shortLabel: 'Teal VSL',
    tagline: 'Obsidian teal glow, dot matrix, frosted glass frame',
    videoUrl: '/assets/aistudio/From_Klickpin.com-_1021472759253920215-pin-id-1021472759253920215_e624ef98.mp4',
    sizeBytes: 4_121_000,
    defaultCutoutMotion: 'float',
    defaultTransition: 'circle-wipe',
    accent: '#2BE3C6',
    swatches: ['#061818', '#0D3434', '#2BE3C6'],
    matchKeywords: ['tech', 'vsl', 'saas', 'pos', 'billing', 'automation', 'coding'],
  },
  {
    id: 'collage-sun',
    assetId: 'pack-vid-collage-sun',
    name: 'Collage Sun Grid',
    shortLabel: 'Collage Sun',
    tagline: 'Tile sky, teal horizon, rising ochre sun, slice assembly',
    videoUrl: '/assets/aistudio/From_Klickpin.com-_186969822023272415-pin-id-186969822023272415_f61b5501.mp4',
    sizeBytes: 4_268_000,
    defaultCutoutMotion: 'slice-assemble',
    defaultTransition: 'whoosh',
    accent: '#0D7366',
    swatches: ['#F5F6F4', '#F0B429', '#0D7366'],
    matchKeywords: ['collage', 'sun', 'slice', 'foundation', 'growth', 'design'],
  },
];

export const CREATOR_PACK_IMAGES: CreatorPackImageSpec[] = [
  {
    id: 'pack-img-clock-exec',
    name: 'Clock Head Executive',
    url: '/assets/aistudio/image_525d7dba.webp',
    width: 1152,
    height: 2048,
    tag: 'person-photo',
    bgKeyMode: 'grey',
    description: 'Cutout executive figure with oversized clock face for time and urgency hooks',
    matchKeywords: ['time', 'hook', 'urgent', 'deadline', 'schedule', 'fast', 'slow', 'clock', 'busy', 'speed', 'manual', 'wait', 'late', 'hour'],
    preferAutoPair: true,
  },
  {
    id: 'pack-img-brain-green',
    name: 'Brain Between Hands (Clean Key)',
    url: '/assets/aistudio/image_10c628df.webp',
    width: 1152,
    height: 2048,
    tag: 'avatar',
    bgKeyMode: 'green',
    description: 'Clean green-screen cutout of hands holding a bright brain visual for AI and thinking points',
    matchKeywords: ['ai', 'mind', 'brain', 'idea', 'psychology', 'prompt', 'strategy', 'learn', 'smart', 'think', 'skill', 'course', 'plan', 'concept'],
    preferAutoPair: true,
  },
  {
    id: 'pack-img-laptop-statue',
    name: 'Marble Philosopher on Laptop',
    url: '/assets/aistudio/image_5d4925da.webp',
    width: 736,
    height: 736,
    tag: 'person-photo',
    bgKeyMode: 'white',
    description: 'Classical sculpture working on a laptop for coding, editing, and study beats',
    matchKeywords: ['website', 'web', 'coding', 'laptop', 'work', 'video', 'editing', 'study', 'research', 'developer', 'software', 'build', 'app', 'project', 'tool'],
    preferAutoPair: true,
  },
  {
    id: 'pack-img-cash-sack',
    name: 'Cash Sack Revenue Cutout',
    url: '/assets/aistudio/image_8f7322e4.webp',
    width: 564,
    height: 557,
    tag: 'avatar',
    bgKeyMode: 'checker',
    description: 'Cutout cash bundle visual for POS billing, revenue, shop sales, and freelance income topics',
    matchKeywords: ['pos', 'billing', 'bill', 'cash', 'sales', 'profit', 'invoice', 'shop', 'store', 'stock', 'money', 'pricing', 'income', 'gst', 'business', 'report'],
    preferAutoPair: true,
  },
  {
    id: 'pack-img-handshake-yellow',
    name: 'Yellow Spotlight Handshake',
    url: '/assets/aistudio/image_2a235694.webp',
    width: 1152,
    height: 2048,
    tag: 'person-photo',
    bgKeyMode: 'white',
    description: 'Editorial handshake cutout framed with warm accent circle for trust, clients, and hiring',
    matchKeywords: ['client', 'deal', 'trust', 'freelance', 'freelancing', 'partnership', 'hire', 'agreement', 'close', 'service', 'customer', 'portfolio'],
    preferAutoPair: true,
  },
  {
    id: 'pack-img-open-hands',
    name: 'Open Reaching Hands',
    url: '/assets/aistudio/image_071885b6.webp',
    width: 563,
    height: 329,
    tag: 'person-photo',
    bgKeyMode: 'checker',
    description: 'Cutout reaching hands ideal for comment-keyword CTA, free roadmap, save, and share frames',
    matchKeywords: ['cta', 'save', 'share', 'comment', 'offer', 'guide', 'receive', 'free', 'grab', 'hand', 'roadmap', 'send', 'dm'],
    preferAutoPair: true,
  },
  {
    id: 'pack-img-puppet-strings',
    name: 'Puppet Master Strings',
    url: '/assets/aistudio/image_7569d258.webp',
    width: 693,
    height: 980,
    tag: 'avatar',
    bgKeyMode: 'white',
    description: 'Monochrome puppet control cutout for mistakes, algorithm traps, and manual friction',
    matchKeywords: ['algorithm', 'noise', 'problem', 'trap', 'mistake', 'manual', 'control', 'stop', 'error', 'confuse', 'stuck', 'wrong'],
    preferAutoPair: true,
  },
  {
    id: 'pack-img-chrome-suit',
    name: 'Chrome Mask Suit Figure',
    url: '/assets/aistudio/image_eebd3e9b.webp',
    width: 664,
    height: 996,
    tag: 'person-photo',
    bgKeyMode: 'white',
    description: 'Futuristic chrome-masked suited portrait for robotics, automation, and faceless creators',
    matchKeywords: ['robotics', 'robot', 'sensor', 'automation', 'future', 'tech', 'faceless', 'creator', 'identity', 'modern', 'machine', 'system'],
    preferAutoPair: true,
  },
  {
    id: 'pack-img-suit-present',
    name: 'Suit Presenting Gesture',
    url: '/assets/aistudio/image_e208eae2.webp',
    width: 500,
    height: 500,
    tag: 'person-photo',
    bgKeyMode: 'white',
    description: 'Presenting cutout figure useful for explainers, numbered tips, and coaching steps',
    matchKeywords: ['explain', 'step', 'tip', 'mentor', 'coach', 'present', 'pitch', 'showcase', 'demo', 'guide', 'solution', 'result'],
    preferAutoPair: true,
  },
  {
    id: 'pack-img-marble-column',
    name: 'Classical Marble Column',
    url: '/assets/aistudio/image_37a83b28.webp',
    width: 564,
    height: 1003,
    tag: 'avatar',
    bgKeyMode: 'checker',
    description: 'Architectural column cutout for structure, core pillars, CSS layout, and collage slice builds',
    matchKeywords: ['foundation', 'structure', 'base', 'pillar', 'system', 'architecture', 'css', 'html', 'layout', 'design', 'grid', 'framework'],
    preferAutoPair: true,
  },
  {
    id: 'pack-img-duo-handshake',
    name: 'Minimal Duo Handshake',
    url: '/assets/aistudio/image_404575bd.webp',
    width: 735,
    height: 1027,
    tag: 'avatar',
    bgKeyMode: 'white',
    description: 'Two-person dark cutout greeting for B2B, agency teams, and collaboration points',
    matchKeywords: ['b2b', 'team', 'agency', 'network', 'meeting', 'corporate', 'collab', 'community', 'batch'],
    preferAutoPair: true,
  },
  {
    id: 'pack-img-crosswalk-blur',
    name: 'Crosswalk Focus Blur',
    url: '/assets/aistudio/image_a59c22d5.webp',
    width: 960,
    height: 1200,
    tag: 'background',
    bgKeyMode: 'none',
    description: 'Full-frame street photograph of a still skateboarder centered in motion-blurred crosswalk traffic',
    matchKeywords: ['focus', 'stand', 'crowd', 'street', 'brand', 'creator', 'reel', 'attention', 'story', 'different'],
    preferAutoPair: true,
  },
  {
    id: 'pack-img-designer-poster',
    name: 'Graphic Designer Statue Poster',
    url: '/assets/aistudio/image_973401ae.webp',
    width: 736,
    height: 920,
    tag: 'poster',
    bgKeyMode: 'none',
    description: 'Full-frame purple editorial graphic design showcase artwork',
    matchKeywords: ['graphic', 'poster', 'layout', 'photoshop', 'statue', 'purple', 'color', 'typography', 'branding'],
    preferAutoPair: true,
  },
  {
    id: 'pack-img-brain-alt',
    name: 'Brain Between Hands (Alt)',
    url: '/assets/aistudio/image_03bfb90f.webp',
    width: 1152,
    height: 2048,
    tag: 'avatar',
    bgKeyMode: 'checker',
    description: 'Alternate brain cutout with checkerboard keying',
    matchKeywords: ['mindset', 'thinking', 'memory', 'focus'],
    preferAutoPair: false,
  },
];

export function getDefaultCutoutMotionForPreset(presetId: StylePresetId, isFullFramePhoto: boolean): CutoutMotionType {
  if (isFullFramePhoto) return 'ken-burns';
  const match = CREATOR_REFERENCE_STYLES.find((style) => style.id === presetId);
  return match?.defaultCutoutMotion ?? 'pop';
}

export function buildCreatorPackAssets(): MediaAssetMeta[] {
  const createdAt = '2026-12-11T00:00:00.000Z';
  const imageAssets: MediaAssetMeta[] = CREATOR_PACK_IMAGES.map((item) => ({
    id: item.id,
    name: sanitizePlainText(item.name),
    mimeType: 'image/png',
    kind: 'image',
    tag: item.tag,
    sizeBytes: 0,
    width: item.width,
    height: item.height,
    thumbnailDataUrl: item.url,
    sourceUrl: item.url,
    crop: { id: `${item.id}-crop`, x: 0, y: 0, w: 1, h: 1 },
    masks: [],
    posterText: '',
    flagDateManually: false,
    isCutoutPng: item.bgKeyMode !== 'none',
    bgKeyMode: item.bgKeyMode,
    bundledPack: true,
    matchKeywords: [...item.matchKeywords],
    description: sanitizePlainText(item.description),
    referenceFrames: [],
    createdAt,
  }));

  const videoAssets: MediaAssetMeta[] = CREATOR_REFERENCE_STYLES.map((style) => ({
    id: style.assetId,
    name: sanitizePlainText(`${style.name} Ref Clip`),
    mimeType: 'video/mp4',
    kind: 'video',
    tag: 'reference-video',
    sizeBytes: style.sizeBytes,
    width: 720,
    height: 1280,
    thumbnailDataUrl: '',
    sourceUrl: style.videoUrl,
    crop: { id: `${style.assetId}-crop`, x: 0, y: 0, w: 1, h: 1 },
    masks: [],
    posterText: '',
    flagDateManually: false,
    isCutoutPng: false,
    bgKeyMode: 'none',
    bundledPack: true,
    referenceStyleId: style.id,
    matchKeywords: [...style.matchKeywords],
    description: sanitizePlainText(style.tagline),
    referenceFrames: [],
    createdAt,
  }));

  return [...imageAssets, ...videoAssets];
}

export function mergeCreatorPackAssets(project: ReelProject): {
  project: ReelProject;
  addedCount: number;
} {
  const pack = buildCreatorPackAssets();
  const existingIds = new Set(project.assets.map((a) => a.id));
  const existingUrls = new Set(project.assets.map((a) => a.sourceUrl).filter(Boolean));
  const missing = pack.filter(
    (item) => !existingIds.has(item.id) && (!item.sourceUrl || !existingUrls.has(item.sourceUrl))
  );
  if (missing.length === 0 && project.creatorPackLoaded) {
    return { project, addedCount: 0 };
  }
  return {
    addedCount: missing.length,
    project: {
      ...project,
      creatorPackLoaded: true,
      assets: [...project.assets, ...missing],
      updatedAt: missing.length > 0 ? new Date().toISOString() : project.updatedAt,
    },
  };
}

function tokenizeText(raw: string): string[] {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/[\s-]+/)
    .filter((token) => token.length >= 2);
}

const DEFAULT_ROLE_FALLBACK_ORDER: Record<ScriptLine['role'], string[]> = {
  hook: ['pack-img-clock-exec', 'pack-img-puppet-strings', 'pack-img-crosswalk-blur'],
  problem: ['pack-img-puppet-strings', 'pack-img-clock-exec', 'pack-img-marble-column'],
  solution: [
    'pack-img-laptop-statue',
    'pack-img-brain-green',
    'pack-img-cash-sack',
    'pack-img-chrome-suit',
    'pack-img-suit-present',
    'pack-img-handshake-yellow',
    'pack-img-marble-column',
    'pack-img-designer-poster',
  ],
  cta: ['pack-img-open-hands', 'pack-img-handshake-yellow', 'pack-img-suit-present'],
};

const STYLE_MOTION_CYCLE: Record<StylePresetId, CutoutMotionType[]> = {
  'paper-grid': ['orbit', 'pop', 'float', 'orbit', 'slice-assemble', 'pop'],
  'film-green': ['float', 'pop', 'orbit', 'float', 'pop', 'float'],
  'cream-void': ['pop', 'slice-assemble', 'pop', 'orbit', 'pop', 'float'],
  'teal-vsl': ['float', 'orbit', 'slice-assemble', 'float', 'pop', 'orbit'],
  'collage-sun': ['slice-assemble', 'float', 'slice-assemble', 'orbit', 'slice-assemble', 'pop'],
  'dark-lime': ['pop', 'float', 'orbit', 'pop', 'slice-assemble', 'pop'],
  'black-red': ['pop', 'slice-assemble', 'pop', 'orbit', 'pop', 'pop'],
  'cream-red': ['orbit', 'pop', 'float', 'pop', 'slice-assemble', 'pop'],
  'light-blue-serif': ['float', 'orbit', 'float', 'pop', 'float', 'pop'],
  'bw-editorial': ['pop', 'float', 'slice-assemble', 'orbit', 'pop', 'pop'],
};

export function autoPairCutoutsToLines(
  lines: ScriptLine[],
  assets: MediaAssetMeta[],
  stylePreset: StylePresetId,
  options?: { includeVideos?: boolean; overwriteExisting?: boolean }
): ScriptLine[] {
  const includeVideos = Boolean(options?.includeVideos);
  const overwriteExisting = options?.overwriteExisting !== false;

  const candidates = assets.filter((asset) => {
    if (asset.id === 'pack-img-brain-alt') return false;
    if (asset.kind === 'video') return includeVideos;
    return true;
  });
  if (candidates.length === 0) return lines;

  const usedIds = new Set<string>();
  if (!overwriteExisting) {
    for (const line of lines) {
      if (line.assetId) usedIds.add(line.assetId);
    }
  }

  const motionCycle = STYLE_MOTION_CYCLE[stylePreset] ?? STYLE_MOTION_CYCLE['paper-grid'];

  return lines.map((line, index) => {
    if (!overwriteExisting && line.assetId) return line;

    const corpus = tokenizeText(
      `${line.label} ${line.role} ${line.onScreenText} ${line.secondaryText} ${line.voiceoverText} ${line.highlightWord}`
    );
    const corpusSet = new Set(corpus);

    const pool = candidates.filter((c) => !usedIds.has(c.id));
    const searchPool = pool.length > 0 ? pool : candidates;

    let best: MediaAssetMeta | null = null;
    let bestScore = 0;

    for (const asset of searchPool) {
      let score = 0;
      const keywords = [
        ...(asset.matchKeywords ?? []),
        ...tokenizeText(asset.name),
      ];
      for (const kw of keywords) {
        if (corpusSet.has(kw)) {
          score += 5;
        } else if (corpus.some((tok) => tok.length >= 4 && (tok.includes(kw) || kw.includes(tok)))) {
          score += 2;
        }
      }
      if (line.role === 'cta' && asset.id === 'pack-img-open-hands') score += 8;
      if (line.role === 'hook' && index === 0 && asset.id === 'pack-img-clock-exec') score += 3;
      if (asset.kind === 'image' && asset.bgKeyMode && asset.bgKeyMode !== 'none') score += 1.5;
      if (score > bestScore) {
        bestScore = score;
        best = asset;
      }
    }

    if (!best) {
      const preferredOrder = DEFAULT_ROLE_FALLBACK_ORDER[line.role] ?? DEFAULT_ROLE_FALLBACK_ORDER.solution;
      for (const fallbackId of preferredOrder) {
        const hit = searchPool.find((asset) => asset.id === fallbackId);
        if (hit) {
          best = hit;
          break;
        }
      }
    }

    if (!best) {
      best = searchPool[index % searchPool.length] ?? null;
    }

    if (best) {
      usedIds.add(best.id);
    }

    const isFullFrame = !best || best.kind === 'video' || !best.bgKeyMode || best.bgKeyMode === 'none';
    const cutoutMotion: CutoutMotionType = isFullFrame
      ? 'ken-burns'
      : motionCycle[index % motionCycle.length];

    return {
      ...line,
      assetId: best ? best.id : line.assetId,
      cutoutMotion,
    };
  });
}

function isCheckerPixel(r: number, g: number, b: number): boolean {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const sat = max - min;
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  return sat <= 24 && luma >= 122;
}

function isGreenPixel(r: number, g: number, b: number): { solid: boolean; alpha: number } {
  const dominance = g - Math.max(r, b);
  if (g > 110 && dominance > 46) return { solid: true, alpha: 0 };
  if (g > 88 && dominance > 24 && g > r * 1.16 && g > b * 1.12) {
    const t = Math.max(0, Math.min(1, (46 - dominance) / 22));
    return { solid: false, alpha: Math.round(t * 255) };
  }
  return { solid: false, alpha: 255 };
}

function isWhitePixel(r: number, g: number, b: number): { solid: boolean; alpha: number } {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const sat = max - min;
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  if (luma >= 234 && sat <= 26) return { solid: true, alpha: 0 };
  if (luma >= 208 && sat <= 34) {
    const t = Math.max(0, Math.min(1, (234 - luma) / 26));
    return { solid: false, alpha: Math.round(t * 255) };
  }
  return { solid: false, alpha: 255 };
}

function isDarkPixel(r: number, g: number, b: number): { solid: boolean; alpha: number } {
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  if (luma <= 24) return { solid: true, alpha: 0 };
  if (luma <= 48) {
    const t = Math.max(0, Math.min(1, (luma - 24) / 24));
    return { solid: false, alpha: Math.round(t * 255) };
  }
  return { solid: false, alpha: 255 };
}

/**
 * Performs fast non-destructive border flood-fill keying in Canvas 2D so uploaded
 * white, green-screen, grey-matte, checkerboard, or dark-backdrop cutout PNGs
 * float cleanly over patterned kinetic reel presets, then trims empty margins.
 */
export function applySmartCutoutKeyToCanvas(
  source: HTMLImageElement,
  mode: BgKeyMode,
  maxDim = 880
): HTMLCanvasElement {
  const naturalW = source.naturalWidth || source.width || 1;
  const naturalH = source.naturalHeight || source.height || 1;
  const scale = Math.min(1, maxDim / Math.max(naturalW, naturalH));
  const w = Math.max(1, Math.round(naturalW * scale));
  const h = Math.max(1, Math.round(naturalH * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const ctx = work.getContext('2d', { willReadFrequently: true });
  if (!ctx) return work;
  ctx.drawImage(source, 0, 0, w, h);

  if (mode === 'none') return work;

  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  // Estimate border neutral tone for grey mode using perimeter samples
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let sampleCount = 0;
  const stepX = Math.max(1, Math.floor(w / 24));
  const stepY = Math.max(1, Math.floor(h / 24));
  for (let x = 0; x < w; x += stepX) {
    for (const y of [0, 1, h - 2, h - 1]) {
      const cy = Math.max(0, Math.min(h - 1, y));
      const idx = (cy * w + x) * 4;
      sumR += data[idx];
      sumG += data[idx + 1];
      sumB += data[idx + 2];
      sampleCount += 1;
    }
  }
  for (let y = 0; y < h; y += stepY) {
    for (const x of [0, 1, w - 2, w - 1]) {
      const cx = Math.max(0, Math.min(w - 1, x));
      const idx = (y * w + cx) * 4;
      sumR += data[idx];
      sumG += data[idx + 1];
      sumB += data[idx + 2];
      sampleCount += 1;
    }
  }
  const bgR = sampleCount > 0 ? sumR / sampleCount : 128;
  const bgG = sampleCount > 0 ? sumG / sampleCount : 128;
  const bgB = sampleCount > 0 ? sumB / sampleCount : 128;

  const evalPixel = (r: number, g: number, b: number, a: number): { solid: boolean; alpha: number } => {
    if (a <= 12) return { solid: true, alpha: 0 };
    if (mode === 'white') return isWhitePixel(r, g, b);
    if (mode === 'green') return isGreenPixel(r, g, b);
    if (mode === 'dark') return isDarkPixel(r, g, b);
    if (mode === 'checker') {
      if (isCheckerPixel(r, g, b)) return { solid: true, alpha: 0 };
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      if (max - min <= 34 && luma >= 108) return { solid: false, alpha: 115 };
      return { solid: false, alpha: a };
    }
    // Grey matte border distance check (tightened to preserve monochrome jackets/details)
    const dr = r - bgR;
    const dg = g - bgG;
    const db = b - bgB;
    const dist = Math.sqrt(dr * dr + dg * dg + db * db);
    const sat = Math.max(r, g, b) - Math.min(r, g, b);
    if (dist <= 24 && sat <= 18) return { solid: true, alpha: 0 };
    if (dist <= 40 && sat <= 26) {
      const t = Math.max(0, Math.min(1, (dist - 24) / 16));
      return { solid: false, alpha: Math.round(t * a) };
    }
    return { solid: false, alpha: a };
  };

  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const enqueue = (x: number, y: number) => {
    const pos = y * w + x;
    if (visited[pos]) return;
    visited[pos] = 1;
    queue[tail] = pos;
    tail += 1;
  };

  for (let x = 0; x < w; x += 1) {
    enqueue(x, 0);
    enqueue(x, h - 1);
  }
  for (let y = 0; y < h; y += 1) {
    enqueue(0, y);
    enqueue(w - 1, y);
  }

  while (head < tail) {
    const pos = queue[head];
    head += 1;
    const idx = pos * 4;
    const verdict = evalPixel(data[idx], data[idx + 1], data[idx + 2], data[idx + 3]);
    if (verdict.solid) {
      data[idx + 3] = 0;
      const x = pos % w;
      const y = (pos - x) / w;
      if (x > 0) enqueue(x - 1, y);
      if (x < w - 1) enqueue(x + 1, y);
      if (y > 0) enqueue(x, y - 1);
      if (y < h - 1) enqueue(x, y + 1);
    } else if (verdict.alpha < data[idx + 3]) {
      data[idx + 3] = verdict.alpha;
    }
  }

  // Green spill suppression on semi-transparent and foreground green fringe
  if (mode === 'green') {
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const maxRb = Math.max(r, b);
      if (g > maxRb + 10) {
        // Also clear isolated bright chroma holes trapped between fingers
        if (g > 118 && g - maxRb > 52) {
          data[i + 3] = 0;
        } else {
          data[i + 1] = Math.round(maxRb + (g - maxRb) * 0.25);
        }
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);

  // Compute tight non-transparent bounding box so cutouts command proper visual weight
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (data[(y * w + x) * 4 + 3] > 28) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  // Guard against over-keying wiping out almost the whole image
  if (maxX <= minX + 12 || maxY <= minY + 12) {
    const fallback = document.createElement('canvas');
    fallback.width = w;
    fallback.height = h;
    fallback.getContext('2d')?.drawImage(source, 0, 0, w, h);
    return fallback;
  }

  const pad = 6;
  const cropX = Math.max(0, minX - pad);
  const cropY = Math.max(0, minY - pad);
  const cropW = Math.min(w - cropX, maxX - minX + 1 + pad * 2);
  const cropH = Math.min(h - cropY, maxY - minY + 1 + pad * 2);

  const trimmed = document.createElement('canvas');
  trimmed.width = cropW;
  trimmed.height = cropH;
  trimmed.getContext('2d')?.drawImage(work, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
  return trimmed;
}

export function formatSrtTimestamp(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const totalMs = Math.round(safe * 1000);
  const hours = Math.floor(totalMs / 3_600_000);
  const minutes = Math.floor((totalMs % 3_600_000) / 60_000);
  const seconds = Math.floor((totalMs % 60_000) / 1000);
  const millis = totalMs % 1000;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')},${String(millis).padStart(3, '0')}`;
}

export function formatSrtSubtitles(project: ReelProject): string {
  const blocks: string[] = [];
  let cueIndex = 1;
  for (let index = 0; index < project.lines.length; index += 1) {
    const line = project.lines[index];
    const window = getLineOutputWindow(line, index, project.voice);
    const startSec = window.outStartSec;
    const endSec = Math.max(startSec + 0.4, window.outEndSec);
    const captionBody = sanitizePlainText(
      (line.captionTa || line.voiceoverText || line.onScreenText || '').replace(/\r\n/g, '\n').trim()
    );
    if (!captionBody) continue;
    blocks.push(
      `${cueIndex}\n${formatSrtTimestamp(startSec)} --> ${formatSrtTimestamp(endSec)}\n${captionBody}`
    );
    cueIndex += 1;
  }
  return `${blocks.join('\n\n')}\n`;
}
