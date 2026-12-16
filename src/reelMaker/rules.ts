import type {
  AnimationType,
  AssetTag,
  BrandSettings,
  CaptionCoverData,
  ExportReadiness,
  FactCategory,
  FactCheckItem,
  IncomingDayDraft,
  LineTimingMapping,
  MediaAssetMeta,
  PosterMaskCheck,
  ReelProject,
  ScriptLanguageMode,
  ScriptLine,
  SpeechSegment,
  StylePresetConfig,
  StylePresetId,
  TemplateDefinition,
  TemplateId,
  TimeWarpAnchor,
  TimelineScene,
  VoiceOptionId,
  VoiceTrackMeta,
} from './types';

export const FPS = 25;
export const EXPORT_MP4_FPS = 30;
export const REEL_WIDTH = 1080;
export const REEL_HEIGHT = 1920;
export const POST_WIDTH = 1080;
export const POST_HEIGHT = 1350;

export const SAFE_TOP_RATIO = 0.14;
export const SAFE_BOTTOM_RATIO = 0.2;
export const CAPTION_Y_RATIO = 0.72;
export const VOICE_LEAD_IN_SEC = 0.05;
export const FINAL_CTA_TAIL_SEC = 2.0;

export const VOICE_OPTIONS: Array<{ id: VoiceOptionId; label: string; note: string }> = [
  { id: 'Puck', label: 'Puck', note: 'Energetic conversational tone' },
  { id: 'Kore', label: 'Kore', note: 'Clear structured narrator' },
  { id: 'Zephyr', label: 'Zephyr', note: 'Calm warm delivery' },
  { id: 'Fenrir', label: 'Fenrir', note: 'Bold direct announcer' },
  { id: 'Charon', label: 'Charon', note: 'Steady studio documentary' },
];

export const ASSET_TAG_LABELS: Record<AssetTag, string> = {
  'person-photo': 'Person photo',
  avatar: 'Avatar',
  poster: 'Poster',
  logo: 'Logo',
  background: 'Background',
  'reference-video': 'Reference video',
};

export const ANIMATION_LABELS: Record<AnimationType, string> = {
  'word-pop': 'Word-by-word pop',
  up: 'Slide up',
  left: 'Slide left',
  right: 'Slide right',
  pop: 'Pop spring',
  fade: 'Fade in',
  'mask-reveal': 'Mask reveal',
  typewriter: 'Typewriter',
  counter: 'Counter',
  'draw-on': 'Draw-on line',
};

export const LANGUAGE_LABELS: Record<ScriptLanguageMode, string> = {
  'ta-en': 'Tamil + English',
  ta: 'Tamil',
  en: 'English',
};

export const STYLE_PRESETS: Record<StylePresetId, StylePresetConfig> = {
  'dark-lime': {
    id: 'dark-lime',
    name: 'Dark + Lime',
    description: 'Obsidian ground, crisp bone type, sharp lime emphasis.',
    bgPrimary: '#0B0C0E',
    bgSecondary: '#15181C',
    bgAltLight: '#F2F4EF',
    textPrimary: '#F5F6F3',
    textMuted: '#A7ADB8',
    textOnAltLight: '#0B0C0E',
    accent: '#C6FF3D',
    accentText: '#0B0C0E',
    surface: '#171A20',
    surfaceBorder: 'rgba(255, 255, 255, 0.14)',
    captionBg: 'rgba(9, 10, 12, 0.92)',
    captionText: '#F7F8F5',
    displayFont: '"Plus Jakarta Sans", "Noto Sans Tamil", sans-serif',
    bodyFont: '"Plus Jakarta Sans", "Noto Sans Tamil", sans-serif',
    italicDisplay: false,
    swatches: ['#0B0C0E', '#171A20', '#C6FF3D'],
  },
  'black-red': {
    id: 'black-red',
    name: 'Black + Red',
    description: 'High-contrast matte black with editorial crimson highlights.',
    bgPrimary: '#09090B',
    bgSecondary: '#161113',
    bgAltLight: '#F7F4F1',
    textPrimary: '#FAFAFA',
    textMuted: '#B3B3BC',
    textOnAltLight: '#0B0B0D',
    accent: '#E11D2E',
    accentText: '#FFFFFF',
    surface: '#16161A',
    surfaceBorder: 'rgba(255, 255, 255, 0.14)',
    captionBg: 'rgba(9, 9, 11, 0.93)',
    captionText: '#FFFFFF',
    displayFont: '"Anton", "Plus Jakarta Sans", "Noto Sans Tamil", sans-serif',
    bodyFont: '"Plus Jakarta Sans", "Noto Sans Tamil", sans-serif',
    italicDisplay: false,
    swatches: ['#09090B', '#16161A', '#E11D2E'],
  },
  'cream-red': {
    id: 'cream-red',
    name: 'Cream + Red',
    description: 'Warm archival paper tone with dark ink and crimson marks.',
    bgPrimary: '#F3EDE0',
    bgSecondary: '#E7DEC9',
    bgAltLight: '#121214',
    textPrimary: '#141311',
    textMuted: '#534E44',
    textOnAltLight: '#F6F2E8',
    accent: '#C81E25',
    accentText: '#FFFFFF',
    surface: '#FAF6ED',
    surfaceBorder: 'rgba(20, 19, 17, 0.15)',
    captionBg: 'rgba(18, 17, 15, 0.92)',
    captionText: '#FAF6ED',
    displayFont: '"Plus Jakarta Sans", "Noto Sans Tamil", sans-serif',
    bodyFont: '"Plus Jakarta Sans", "Noto Sans Tamil", sans-serif',
    italicDisplay: false,
    swatches: ['#F3EDE0', '#141311', '#C81E25'],
  },
  'light-blue-serif': {
    id: 'light-blue-serif',
    name: 'Light Blue + Serif Italic',
    description: 'Clean ice-blue canvas paired with refined italic serif display.',
    bgPrimary: '#EAF2FA',
    bgSecondary: '#D8E6F5',
    bgAltLight: '#0E1C2E',
    textPrimary: '#0F1F33',
    textMuted: '#425975',
    textOnAltLight: '#F1F6FC',
    accent: '#1D4ED8',
    accentText: '#FFFFFF',
    surface: '#F7FAFE',
    surfaceBorder: 'rgba(15, 31, 51, 0.14)',
    captionBg: 'rgba(12, 24, 40, 0.92)',
    captionText: '#F5F9FF',
    displayFont: '"Playfair Display", "Noto Sans Tamil", Georgia, serif',
    bodyFont: '"Plus Jakarta Sans", "Noto Sans Tamil", sans-serif',
    italicDisplay: true,
    swatches: ['#EAF2FA', '#0F1F33', '#1D4ED8'],
  },
  'bw-editorial': {
    id: 'bw-editorial',
    name: 'Black & White Editorial',
    description: 'Pure monochrome typography driven by spacing and scale.',
    bgPrimary: '#101010',
    bgSecondary: '#1B1B1B',
    bgAltLight: '#F7F7F5',
    textPrimary: '#F7F7F5',
    textMuted: '#A3A3A0',
    textOnAltLight: '#101010',
    accent: '#FFFFFF',
    accentText: '#101010',
    surface: '#181818',
    surfaceBorder: 'rgba(255, 255, 255, 0.16)',
    captionBg: 'rgba(8, 8, 8, 0.94)',
    captionText: '#FFFFFF',
    displayFont: '"Playfair Display", "Noto Sans Tamil", Georgia, serif',
    bodyFont: '"Plus Jakarta Sans", "Noto Sans Tamil", sans-serif',
    italicDisplay: false,
    swatches: ['#101010', '#525252', '#F7F7F5'],
  },
  'paper-grid': {
    id: 'paper-grid',
    name: 'Paper Grid Editorial',
    description: 'Graph-paper millimeter grid with cobalt spotlight disc and crimson italic highlight.',
    bgPrimary: '#F3F4F0',
    bgSecondary: '#E9ECE5',
    bgAltLight: '#111622',
    textPrimary: '#161920',
    textMuted: '#4D5566',
    textOnAltLight: '#F4F6FA',
    accent: '#1B4BFF',
    accentText: '#FFFFFF',
    surface: 'rgba(22, 25, 32, 0.06)',
    surfaceBorder: 'rgba(22, 25, 32, 0.18)',
    captionBg: 'rgba(17, 22, 34, 0.94)',
    captionText: '#F4F6FA',
    displayFont: '"Playfair Display", "Noto Sans Tamil", Georgia, serif',
    bodyFont: '"Plus Jakarta Sans", "Noto Sans Tamil", sans-serif',
    italicDisplay: true,
    swatches: ['#F3F4F0', '#1B4BFF', '#D91E2A'],
  },
  'film-green': {
    id: 'film-green',
    name: 'Film Strip Psychology',
    description: 'Warm bone paper frame, sprocket index margin, emerald serif display and dark alt beat.',
    bgPrimary: '#F7F6F1',
    bgSecondary: '#ECEADF',
    bgAltLight: '#0A0C0B',
    textPrimary: '#111513',
    textMuted: '#4A554E',
    textOnAltLight: '#F5F6F2',
    accent: '#129A3E',
    accentText: '#FFFFFF',
    surface: 'rgba(17, 21, 19, 0.06)',
    surfaceBorder: 'rgba(18, 154, 62, 0.28)',
    captionBg: 'rgba(10, 12, 11, 0.94)',
    captionText: '#F5F6F2',
    displayFont: '"Playfair Display", "Noto Sans Tamil", Georgia, serif',
    bodyFont: '"Plus Jakarta Sans", "Noto Sans Tamil", sans-serif',
    italicDisplay: true,
    swatches: ['#F7F6F1', '#129A3E', '#0A0C0B'],
  },
  'cream-void': {
    id: 'cream-void',
    name: 'Cream & Void Impact',
    description: 'Alternating cream and matte black cuts with crimson focal highlight and halftone texture.',
    bgPrimary: '#F8F4EC',
    bgSecondary: '#EEE7D9',
    bgAltLight: '#08080A',
    textPrimary: '#11100E',
    textMuted: '#565047',
    textOnAltLight: '#FAF7F1',
    accent: '#E51924',
    accentText: '#FFFFFF',
    surface: 'rgba(17, 16, 14, 0.06)',
    surfaceBorder: 'rgba(17, 16, 14, 0.16)',
    captionBg: 'rgba(8, 8, 10, 0.94)',
    captionText: '#FAF7F1',
    displayFont: '"Anton", "Plus Jakarta Sans", "Noto Sans Tamil", sans-serif',
    bodyFont: '"Plus Jakarta Sans", "Noto Sans Tamil", sans-serif',
    italicDisplay: false,
    swatches: ['#F8F4EC', '#08080A', '#E51924'],
  },
  'teal-vsl': {
    id: 'teal-vsl',
    name: 'Dark Teal VSL Glass',
    description: 'Deep obsidian-teal gradient, dot matrix texture, frosted glass framing and mint glow.',
    bgPrimary: '#061818',
    bgSecondary: '#0D3434',
    bgAltLight: '#082022',
    textPrimary: '#F0FDFB',
    textMuted: '#9AD4CB',
    textOnAltLight: '#F0FDFB',
    accent: '#2BE3C6',
    accentText: '#041614',
    surface: 'rgba(43, 227, 198, 0.09)',
    surfaceBorder: 'rgba(43, 227, 198, 0.34)',
    captionBg: 'rgba(4, 18, 18, 0.94)',
    captionText: '#F0FDFB',
    displayFont: '"Plus Jakarta Sans", "Noto Sans Tamil", sans-serif',
    bodyFont: '"Plus Jakarta Sans", "Noto Sans Tamil", sans-serif',
    italicDisplay: false,
    swatches: ['#061818', '#0D3434', '#2BE3C6'],
  },
  'collage-sun': {
    id: 'collage-sun',
    name: 'Collage Sun Grid',
    description: 'Architectural tile-grid sky, teal horizon band, and rising golden ochre sun disc.',
    bgPrimary: '#F5F6F4',
    bgSecondary: '#EAEDE9',
    bgAltLight: '#102224',
    textPrimary: '#131A1B',
    textMuted: '#415153',
    textOnAltLight: '#F5F7F5',
    accent: '#0D7366',
    accentText: '#FFFFFF',
    surface: 'rgba(19, 26, 27, 0.07)',
    surfaceBorder: 'rgba(13, 115, 102, 0.28)',
    captionBg: 'rgba(9, 24, 24, 0.94)',
    captionText: '#F5F7F5',
    displayFont: '"Plus Jakarta Sans", "Noto Sans Tamil", sans-serif',
    bodyFont: '"Plus Jakarta Sans", "Noto Sans Tamil", sans-serif',
    italicDisplay: false,
    swatches: ['#F5F6F4', '#F0B429', '#0D7366'],
  },
};

export const STYLE_PRESET_LIST: StylePresetConfig[] = Object.values(STYLE_PRESETS);

export const TEMPLATE_DEFINITIONS: TemplateDefinition[] = [
  {
    id: 'hook-list',
    name: 'Hook + Numbered List',
    shortLabel: 'Hook + List',
    summary: 'Opening question paired with three or five clean numbered cards.',
  },
  {
    id: 'story-alt',
    name: 'Alternating Story',
    shortLabel: 'Story Alt',
    summary: 'Alternating light and dark panels with highlighted keyword strips.',
  },
  {
    id: 'manual-vs-ai',
    name: 'Manual vs AI Split',
    shortLabel: 'Split Screen',
    summary: 'Two-column comparison divided by a draw-on center rule.',
  },
  {
    id: 'proof-grid',
    name: 'Proof Grid',
    shortLabel: 'Proof Grid',
    summary: 'Structured gallery showcasing uploaded and masked proof posters.',
  },
  {
    id: 'promo-poster',
    name: 'Promo Poster + Card',
    shortLabel: 'Promo Poster',
    summary: 'Cropped poster showcase with benefit markers and contact card.',
  },
  {
    id: 'cta-card',
    name: 'Call to Action Card',
    shortLabel: 'CTA Card',
    summary: 'Bold keyword closing card with handle, website, and optional avatar.',
  },
];

export const DEFAULT_BRAND_COLORS = {
  primaryBlue: '#2F50FF',
  lime: '#C6F432',
  orange: '#FF581C',
  darkNavy: '#0B0C1E',
  white: '#FFFFFF',
};

export const DEFAULT_BRAND_SETTINGS: BrandSettings = {
  brandName: 'Mohammed Rashadh',
  handle: '@rashadhhfz2004',
  website: 'mohammedrashadh.site',
  contactNumber: '',
  tagline: 'AI Tools Made Simple',
  defaultLanguage: 'ta-en',
  defaultStyle: 'dark-lime',
  defaultVoice: 'Puck',
  ttsMonthlyQuotaChars: 10000,
  ttsUsedChars: 0,
  colors: { ...DEFAULT_BRAND_COLORS },
  brandPhotoBlobId: null,
  brandAvatarBlobId: null,
  avatarBadgeMode: 'photo',
};

export const EMOJI_NOTICE_MESSAGE =
  'Emoji removed. Video text, captions, hashtags, and workspace fields allow plain text only.';

const EMOJI_REGEX =
  /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\uFE0F\u200D]/gu;

export function containsEmoji(value: string): boolean {
  if (!value) return false;
  EMOJI_REGEX.lastIndex = 0;
  return EMOJI_REGEX.test(value);
}

export function stripEmojis(value: string): { cleaned: string; removed: boolean } {
  if (!value) return { cleaned: '', removed: false };
  EMOJI_REGEX.lastIndex = 0;
  const cleaned = value.replace(EMOJI_REGEX, '').replace(/[ \t]{2,}/g, (match, offset, full) => {
    const prev = full[offset - 1];
    return prev === '\n' ? match : ' ';
  });
  return { cleaned, removed: cleaned !== value };
}

export function sanitizePlainText(value: string): string {
  return stripEmojis(value).cleaned;
}

const POSTER_DATE_PATTERNS: RegExp[] = [
  /\b20[2-3]\d\b/gi,
  /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/gi,
  /\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/g,
  /\b\d{1,2}(?:st|nd|rd|th)\b/gi,
  /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/gi,
  /\b(seats?\s*(?:left|only|available|limited)?|limited\s+seats?|offer\s+ends?|last\s+date|register\s+by|deadline|early\s+bird|valid\s+till|expires?)\b/gi,
  /(ஜனவரி|பிப்ரவரி|மார்ச்|ஏப்ரல்|மே|ஜூன்|ஜூலை|ஆகஸ்ட்|செப்டம்பர்|அக்டோபர்|நவம்பர்|டிசம்பர்|கடைசி தேதி|இடங்கள் மட்டுமே)/g,
];

export function detectPosterDateSignals(name: string, posterText: string): string[] {
  const normalizedName = name.replace(/[_-]+/g, ' ');
  const combined = `${normalizedName} ${posterText}`.trim();
  if (!combined) return [];
  const found = new Set<string>();
  for (const pattern of POSTER_DATE_PATTERNS) {
    pattern.lastIndex = 0;
    let match = pattern.exec(combined);
    while (match) {
      const token = match[0].trim();
      if (token) found.add(token);
      match = pattern.exec(combined);
    }
  }
  return Array.from(found);
}

export function getPosterMaskStatus(asset: MediaAssetMeta): PosterMaskCheck {
  if (asset.tag !== 'poster') {
    return { status: 'not-poster', matches: [] };
  }
  const matches = detectPosterDateSignals(asset.name, asset.posterText);
  const flagged = asset.flagDateManually || matches.length > 0;
  if (!flagged) {
    return { status: 'clear', matches: [] };
  }
  const hasMask = asset.masks.some((m) => m.w >= 0.02 && m.h >= 0.02);
  return {
    status: hasMask ? 'masked' : 'needs-mask',
    matches: matches.length > 0 ? matches : ['Marked manually as dated poster'],
  };
}

export function isAssetSelectableForScene(asset: MediaAssetMeta): boolean {
  return getPosterMaskStatus(asset).status !== 'needs-mask';
}

interface FactRule {
  category: FactCategory;
  regex: RegExp;
}

const FACT_RULES: FactRule[] = [
  {
    category: 'price',
    regex: /(?:₹|rs\.?\s*|inr\s*|\$|usd\s*|€|£)\s*\d[\d,]*(?:\.\d+)?(?:\s*[kKmMbB])?/gi,
  },
  {
    category: 'percentage',
    regex: /\b\d+(?:\.\d+)?\s*(?:%|percent|percentage|சதவீதம்)/gi,
  },
  {
    category: 'date',
    regex:
      /\b(?:\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?|20[2-3]\d|(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+\d{1,2}(?:,?\s*\d{4})?)?)\b/gi,
  },
  {
    category: 'number',
    regex:
      /\b\d[\d,]*(?:\.\d+)?(?:\s*(?:x|k|m|b|lakh|lakhs|crore|crores|sec|secs|second|seconds|min|mins|minute|minutes|hr|hrs|hour|hours|day|days|week|weeks|month|months|year|years|steps|tools|items|clients|students|users))?\b/gi,
  },
  {
    category: 'claim',
    regex:
      /\b(guaranteed|guarantee|proven\s+result|double\s+your|triple\s+your|go\s+viral|viral\s+guaranteed|instant\s+income|make\s+money|passive\s+income|clients?\s+say|testimonial|five\s+star|best\s+in\s+the\s+world|number\s+one|#1)\b|(உறுதியான|வருமானம்|லட்சம்\s+சம்பாதி|வைரல்\s+ஆகும்)/gi,
  },
];

function scanTextForFacts(
  text: string,
  meta: {
    sourceId: string;
    sourceLabel: string;
    field: FactCheckItem['field'];
  },
  out: FactCheckItem[],
  seen: Set<string>
) {
  if (!text.trim()) return;
  const occupiedRanges: Array<[number, number]> = [];

  for (const rule of FACT_RULES) {
    rule.regex.lastIndex = 0;
    let match = rule.regex.exec(text);
    while (match) {
      const start = match.index;
      const end = start + match[0].length;
      const overlaps = occupiedRanges.some(([s, e]) => start < e && end > s);
      if (!overlaps) {
        occupiedRanges.push([start, end]);
        const matchedText = match[0].trim();
        const normalized = matchedText.toLowerCase().replace(/\s+/g, ' ');
        const id = `${meta.sourceId}:${rule.category}:${normalized}`;
        if (!seen.has(id)) {
          seen.add(id);
          const snippetStart = Math.max(0, start - 22);
          const snippetEnd = Math.min(text.length, end + 26);
          const prefix = snippetStart > 0 ? '...' : '';
          const suffix = snippetEnd < text.length ? '...' : '';
          out.push({
            id,
            sourceId: meta.sourceId,
            sourceLabel: meta.sourceLabel,
            field: meta.field,
            matchedText,
            category: rule.category,
            snippet: `${prefix}${text.slice(snippetStart, snippetEnd).trim()}${suffix}`,
          });
        }
      }
      match = rule.regex.exec(text);
    }
  }
}

export function extractFactCheckItems(
  lines: ScriptLine[],
  captionCover?: CaptionCoverData
): FactCheckItem[] {
  const items: FactCheckItem[] = [];
  const seen = new Set<string>();

  lines.forEach((line, idx) => {
    const sourceLabel = `Line ${idx + 1} (${line.label})`;
    scanTextForFacts(
      line.onScreenText,
      { sourceId: line.id, sourceLabel, field: 'onScreenText' },
      items,
      seen
    );
    scanTextForFacts(
      line.secondaryText,
      { sourceId: line.id, sourceLabel, field: 'secondaryText' },
      items,
      seen
    );
    scanTextForFacts(
      line.voiceoverText,
      { sourceId: line.id, sourceLabel, field: 'voiceoverText' },
      items,
      seen
    );
    scanTextForFacts(
      line.captionTa,
      { sourceId: line.id, sourceLabel, field: 'captionTa' },
      items,
      seen
    );
    if (line.listItems.length > 0) {
      scanTextForFacts(
        line.listItems.join(' | '),
        { sourceId: line.id, sourceLabel, field: 'listItems' },
        items,
        seen
      );
    }
  });

  if (captionCover) {
    const activeHook = captionCover.hookVariants[captionCover.selectedHookIndex] ?? '';
    const captionBody = [
      activeHook,
      ...captionCover.valueLines,
      captionCover.ctaLine,
      captionCover.coverHeadline,
      captionCover.coverSubline,
    ].join(' ');
    scanTextForFacts(
      captionBody,
      { sourceId: 'caption-cover', sourceLabel: 'Caption & Cover', field: 'caption' },
      items,
      seen
    );
  }

  return items;
}

export function removeFactTextFromLine(line: ScriptLine, matchedText: string): ScriptLine {
  const escaped = matchedText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(escaped, 'gi');
  const clean = (s: string) => s.replace(re, '').replace(/\s{2,}/g, ' ').trim();
  return {
    ...line,
    onScreenText: clean(line.onScreenText),
    secondaryText: clean(line.secondaryText),
    voiceoverText: clean(line.voiceoverText),
    captionTa: clean(line.captionTa),
    listItems: line.listItems.map(clean),
  };
}

const DELIVERY_PROMISE_RULES: Array<{ label: string; regex: RegExp }> = [
  { label: 'PDF resource', regex: /\bpdf\b|பிடிஎப்/i },
  { label: 'Template file', regex: /\btemplates?\b|டெம்ப்ளேட்/i },
  { label: 'Direct message (DM)', regex: /\bdm\b|direct\s+message|டிஎம்|இன்பாக்ஸ்/i },
  { label: 'Checklist or guide', regex: /\b(checklist|guide|roadmap|handbook|workbook)\b|வழிகாட்டி/i },
  { label: 'External link', regex: /\blink\b|லிங்க்/i },
  { label: 'Prompt pack or notes', regex: /\b(prompt\s*pack|prompts?|notes|sheet|ebook)\b|நோட்ஸ்/i },
];

export function detectCtaDeliveryPromises(
  ctaKeyword: string,
  lines: ScriptLine[],
  captionCta = ''
): string[] {
  const ctaTexts = lines
    .filter((l) => l.role === 'cta')
    .map((l) => `${l.onScreenText} ${l.secondaryText} ${l.voiceoverText} ${l.captionTa}`)
    .join(' ');
  const combined = `${ctaKeyword} ${ctaTexts} ${captionCta}`;
  const matched: string[] = [];
  for (const rule of DELIVERY_PROMISE_RULES) {
    if (rule.regex.test(combined)) {
      matched.push(rule.label);
    }
  }
  return matched;
}

export function evaluateExportReadiness(project: ReelProject): ExportReadiness {
  const allFacts = extractFactCheckItems(project.lines, project.captionCover);
  const verifiedSet = new Set(project.verifiedFactIds);
  const unverifiedFacts = allFacts.filter((item) => !verifiedSet.has(item.id));

  const assetMap = new Map(project.assets.map((a) => [a.id, a]));
  const referencedIds = new Set<string>();
  for (const line of project.lines) {
    if (line.assetId) referencedIds.add(line.assetId);
    for (const extraId of line.secondaryAssetIds) referencedIds.add(extraId);
  }
  if (project.captionCover.coverAssetId) {
    referencedIds.add(project.captionCover.coverAssetId);
  }

  const unmaskedPostersLibrary = project.assets.filter(
    (asset) => getPosterMaskStatus(asset).status === 'needs-mask'
  );
  const unmaskedPostersInUse = Array.from(referencedIds)
    .map((id) => assetMap.get(id))
    .filter((asset): asset is MediaAssetMeta =>
      Boolean(asset && getPosterMaskStatus(asset).status === 'needs-mask')
    );

  const firstLine = project.lines[0];
  const hookAtFrameZero = Boolean(
    firstLine && firstLine.refStartSec <= 0.001 && firstLine.onScreenText.trim().length > 0
  );

  const ctaPromises = detectCtaDeliveryPromises(
    project.ctaKeyword,
    project.lines,
    project.captionCover.ctaLine
  );

  const blockers: string[] = [];
  if (!hookAtFrameZero) {
    blockers.push('The opening hook must start at 0.0 s with visible on-screen text.');
  }
  if (unverifiedFacts.length > 0) {
    blockers.push(
      `Confirm or remove ${unverifiedFacts.length} unverified fact-check ${
        unverifiedFacts.length === 1 ? 'item' : 'items'
      } in Script before exporting.`
    );
  }
  if (unmaskedPostersInUse.length > 0) {
    blockers.push(
      `Mask date or expiry text on ${unmaskedPostersInUse.length} poster ${
        unmaskedPostersInUse.length === 1 ? 'asset' : 'assets'
      } used in this reel.`
    );
  }

  return {
    canExport: blockers.length === 0,
    hookAtFrameZero,
    unverifiedFacts,
    unmaskedPostersInUse,
    unmaskedPostersLibrary,
    ctaPromises,
    blockers,
  };
}

export function estimateTtsCost(lines: ScriptLine[]): {
  charCount: number;
  combinedText: string;
} {
  const combinedText = lines
    .map((l) => sanitizePlainText(l.voiceoverText).trim())
    .filter(Boolean)
    .join(' ... ');
  return {
    charCount: combinedText.length,
    combinedText,
  };
}

export function canAffordTts(
  charCount: number,
  settings: Pick<BrandSettings, 'ttsMonthlyQuotaChars' | 'ttsUsedChars'>
): {
  allowed: boolean;
  remaining: number;
  shortfall: number;
  message: string;
} {
  const remaining = Math.max(0, settings.ttsMonthlyQuotaChars - settings.ttsUsedChars);
  if (charCount <= 0) {
    return {
      allowed: false,
      remaining,
      shortfall: 0,
      message: 'Add voiceover text before generating audio.',
    };
  }
  if (charCount > remaining) {
    const shortfall = charCount - remaining;
    return {
      allowed: false,
      remaining,
      shortfall,
      message: `Not enough voice credits. This script needs ${charCount} characters, but only ${remaining} remain (${shortfall} short). Update your credit limit in Settings or upload recorded audio.`,
    };
  }
  return {
    allowed: true,
    remaining,
    shortfall: 0,
    message: `Estimated cost: ${charCount} characters. ${remaining - charCount} will remain after generation.`,
  };
}

export function sanitizeCtaKeyword(raw: string): string {
  const plain = sanitizePlainText(raw).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  return plain.slice(0, 18) || 'GUIDE';
}

export function buildStructuredScript(input: {
  topic: string;
  audience: string;
  language: ScriptLanguageMode;
  targetDurationSec: number;
  ctaKeyword: string;
  templateId: TemplateId;
  brand: BrandSettings;
}): {
  hookOptions: [string, string, string];
  lines: ScriptLine[];
} {
  const topic = sanitizePlainText(input.topic).trim() || 'AI workflow for daily tasks';
  const audience = sanitizePlainText(input.audience).trim() || 'creators and students';
  const ctaWord = sanitizeCtaKeyword(input.ctaKeyword);
  const total = Math.max(20, Math.min(35, Math.round(input.targetDurationSec || 30)));

  const hookEnd = 3.0;
  const ctaDur = Math.max(4.0, Math.round(total * 0.16 * 10) / 10);
  const middle = Math.max(12, total - hookEnd - ctaDur);
  const probDur = Number((middle * 0.24).toFixed(1));
  const sol1Dur = Number((middle * 0.28).toFixed(1));
  const sol2Dur = Number((middle * 0.26).toFixed(1));
  const sol3Dur = Number((middle - probDur - sol1Dur - sol2Dur).toFixed(1));

  const t0 = 0;
  const t1 = hookEnd;
  const t2 = Number((t1 + probDur).toFixed(1));
  const t3 = Number((t2 + sol1Dur).toFixed(1));
  const t4 = Number((t3 + sol2Dur).toFixed(1));
  const t5 = Number((t4 + sol3Dur).toFixed(1));
  const t6 = Number(total.toFixed(1));

  const isTa = input.language === 'ta';
  const isEn = input.language === 'en';

  const hookOptions: [string, string, string] = isTa
    ? [
        `${topic} இன்னும் பழைய முறையிலா செய்கிறீர்கள்?`,
        `${topic} எளிதாக முடிக்க ஒரு தெளிவான வழி இருக்கிறது.`,
        `${audience} இதைத் தெரிந்துகொண்டால் தினசரி வேலை சுலபமாகும்.`,
      ]
    : isEn
      ? [
          `Still doing ${topic} the slow way?`,
          `Here is a cleaner system for ${topic}.`,
          `Stop guessing your way through ${topic}.`,
        ]
      : [
          `${topic} இன்னும் manual ஆகவா செய்கிறீர்கள்?`,
          `${topic} தெளிவாக முடிக்க simple system இதுதான்.`,
          `${audience} அதிகம் தவறவிடும் ${topic} step.`,
        ];

  const mainTemplate = input.templateId;
  const firstWords = topic.split(/\s+/).filter(Boolean);
  const highlightToken = firstWords[0] || 'AI';

  const lines: ScriptLine[] = [
    {
      id: 'line-hook',
      role: 'hook',
      label: 'Hook',
      refStartSec: t0,
      refEndSec: t1,
      onScreenText: hookOptions[0],
      secondaryText: isEn ? `Built for ${audience}` : `${audience} க்கான தெளிவான முறை`,
      highlightWord: highlightToken,
      voiceoverText: hookOptions[0],
      captionTa: isEn
        ? hookOptions[0]
        : `${topic} — இந்த கேள்வி உங்களுக்கானது.`,
      assetId: null,
      secondaryAssetIds: [],
      listItems: [],
      leftHeading: 'Manual',
      leftText: '',
      rightHeading: 'AI System',
      rightText: '',
      counterTarget: null,
      counterSuffix: '',
      animation: 'mask-reveal',
      templateId: mainTemplate === 'cta-card' ? 'story-alt' : mainTemplate,
      invertSurface: false,
    },
    {
      id: 'line-problem',
      role: 'problem',
      label: 'Problem',
      refStartSec: t1,
      refEndSec: t2,
      onScreenText: isTa
        ? 'தெளிவான வரிசை இல்லாமல் நேரம் வீணாகிறது.'
        : isEn
          ? 'Scattered steps waste real focus.'
          : 'Clear order இல்லாமல் அதிக நேரம் போகிறது.',
      secondaryText: isTa
        ? 'ஒவ்வொரு முறையும் பூஜ்ஜியத்திலிருந்து தொடங்க வேண்டாம்.'
        : isEn
          ? 'Restarting from a blank page every day slows down output.'
          : 'தினமும் blank page லிருந்து தொடங்கினால் consistency குறையும்.',
      highlightWord: isTa ? 'நேரம்' : isEn ? 'focus' : 'order',
      voiceoverText: isTa
        ? 'சரியான அமைப்பு இல்லாததால் நாம் தினமும் ஒரே வேலையை மீண்டும் மீண்டும் செய்கிறோம்.'
        : isEn
          ? 'Without a repeatable sequence, you keep solving the same blank-page problem every time you sit down.'
          : 'தெளிவான structure இல்லாமல் வேலை செய்யும்போது, தினமும் ஒரே விஷயத்தை திரும்பத் திரும்ப யோசித்து நேரம் வீணாகிறது.',
      captionTa: isEn
        ? 'Without a repeatable order, everyday work feels heavier.'
        : 'வரிசை இல்லாமல் தொடங்கினால் ஒரே வேலைக்கு அதிக நேரம் போகும்.',
      assetId: null,
      secondaryAssetIds: [],
      listItems: [],
      leftHeading: 'Before',
      leftText: 'Random notes and rushed edits',
      rightHeading: 'With Structure',
      rightText: 'One repeatable workflow block',
      counterTarget: null,
      counterSuffix: '',
      animation: 'up',
      templateId: mainTemplate === 'manual-vs-ai' ? 'manual-vs-ai' : 'story-alt',
      invertSurface: true,
    },
    {
      id: 'line-solution-1',
      role: 'solution',
      label: 'Solution',
      refStartSec: t2,
      refEndSec: t3,
      onScreenText: isTa
        ? 'இந்த எளிய கட்டமைப்பைப் பின்பற்றுங்கள்'
        : isEn
          ? 'Use this clean repeatable flow'
          : 'இந்த simple workflow ஐ follow பண்ணுங்க',
      secondaryText: isTa
        ? 'முதலில் குறிக்கோள், பிறகு சுருக்கமான குறிப்பு, இறுதியில் சரிபார்ப்பு.'
        : isEn
          ? 'Define the input, draft with clear rules, then review carefully.'
          : 'சரியான input, தெளிவான draft, இறுதியில் மனித review.',
      highlightWord: isTa ? 'கட்டமைப்பு' : isEn ? 'repeatable' : 'workflow',
      voiceoverText: isTa
        ? `${topic} வேலைக்கு முதலில் உங்கள் உள்ளீட்டைத் தெளிவாக எழுதுங்கள். பிறகு அதையே மீண்டும் பயன்படுத்தும் வடிவமாக மாற்றுங்கள்.`
        : isEn
          ? `Start ${topic} by writing one plain input brief. Turn that brief into a reusable flow you actually check.`
          : `${topic} தொடங்கும் முன் ஒரே clear brief எழுதுங்க. அதை reusable steps ஆக பிரித்தால் வேலை ரொம்ப smooth ஆகும்.`,
      captionTa: isEn
        ? 'Write one clear brief, draft cleanly, then verify.'
        : 'ஒரே தெளிவான brief எழுதி, படிப்படியாக முடிக்கவும்.',
      assetId: null,
      secondaryAssetIds: [],
      listItems: isTa
        ? ['தெளிவான உள்ளீடு எழுதுங்கள்', 'எளிய வார்ப்புருவில் ஒழுங்குபடுத்துங்கள்', 'வெளியிடும் முன் உண்மை சரிபாருங்கள்']
        : isEn
          ? ['Write one plain input brief', 'Draft inside a structured outline', 'Review every fact before publishing']
          : ['Clear input brief எழுதுங்க', 'Simple outline இல் draft செய்யுங்க', 'Publish முன் fact check பண்ணுங்க'],
      leftHeading: 'Manual draft',
      leftText: 'Open many tabs and rewrite from scratch each session.',
      rightHeading: 'AI assisted',
      rightText: 'Feed one clean brief and refine the structured draft.',
      counterTarget: null,
      counterSuffix: '',
      animation: mainTemplate === 'hook-list' ? 'pop' : 'left',
      templateId: mainTemplate === 'cta-card' ? 'hook-list' : mainTemplate,
      invertSurface: false,
    },
    {
      id: 'line-solution-2',
      role: 'solution',
      label: 'Compare',
      refStartSec: t3,
      refEndSec: t4,
      onScreenText: isTa
        ? 'பழைய முறை vs புதிய அணுகுமுறை'
        : isEn
          ? 'Manual habit vs AI workflow'
          : 'Manual method vs AI workflow',
      secondaryText: isTa
        ? 'கருவி உதவும்; இறுதி முடிவு உங்கள் கட்டுப்பாட்டில் இருக்கும்.'
        : isEn
          ? 'Tools speed up setup while you stay in charge of accuracy.'
          : 'AI draft தரும்; accuracy மற்றும் tone எப்போதும் உங்கள் கையில்.',
      highlightWord: 'AI',
      voiceoverText: isTa
        ? 'கருவிகள் ஆரம்ப வடிவத்தை விரைவாக உருவாக்க உதவும். ஆனால் ஒவ்வொரு வார்த்தையும் உண்மையா என்பதை நீங்களே உறுதி செய்யுங்கள்.'
        : isEn
          ? 'Instead of handing over control, let the tool handle the rough layout while you verify every single claim.'
          : 'எல்லாத்தையும் blind ஆக copy பண்ணாம, rough layout க்கு tool பயன்படுத்துங்க. Final check நீங்களே பண்ணுங்க.',
      captionTa: isEn
        ? 'Use tools for structure, keep final judgment in your hands.'
        : 'அமைப்புக்கு AI உதவும்; இறுதி சரிபார்ப்பு உங்கள் பொறுப்பு.',
      assetId: null,
      secondaryAssetIds: [],
      listItems: [],
      leftHeading: 'Manual',
      leftText: isTa
        ? 'சிதறிய குறிப்புகள், மீண்டும் மீண்டும் திருத்தம்.'
        : 'Scattered notes and repeated formatting work.',
      rightHeading: 'AI + Review',
      rightText: isTa
        ? 'ஒழுங்கான வரைவு, தெளிவான இறுதிச் சரிபார்ப்பு.'
        : 'Structured draft plus quick human verification.',
      counterTarget: null,
      counterSuffix: '',
      animation: 'typewriter',
      templateId: 'manual-vs-ai',
      invertSurface: false,
    },
    {
      id: 'line-proof',
      role: 'solution',
      label: 'Proof',
      refStartSec: t4,
      refEndSec: t5,
      onScreenText: isTa
        ? 'உங்கள் உண்மையான பணியை மட்டும் காட்டுங்கள்'
        : isEn
          ? 'Show real work from your folder'
          : 'உங்கள் real work மட்டும் இங்கே காட்டுங்க',
      secondaryText: isTa
        ? 'உங்கள் சொந்த புகைப்படம் அல்லது சரிபார்த்த சுவரொட்டியை இணைக்கவும்.'
        : isEn
          ? 'Attach your own photo, screenshot, or masked poster from Library.'
          : 'Library இலிருந்து real photo அல்லது masked poster சேர்க்கலாம்.',
      highlightWord: isTa ? 'உண்மையான' : 'real',
      voiceoverText: isTa
        ? 'மிகைப்படுத்திய எண்களுக்குப் பதிலாக, நீங்கள் செய்த உண்மையான உதாரணத்தைக் காட்டுவது தான் நம்பிக்கையை வளர்க்கும்.'
        : isEn
          ? 'Skip invented claims. Drop in a real example or walkthrough from your own work so people can see how it actually works.'
          : 'Fake numbers எதுவும் வேண்டாம். நீங்க பண்ணிய real example மற்றும் clean workflow காட்டினாலே போதும், trust உருவாகும்.',
      captionTa: isEn
        ? 'Real examples always build more trust than inflated claims.'
        : 'உண்மையான உதாரணங்களே பார்வையாளர்களிடம் நம்பிக்கை தரும்.',
      assetId: null,
      secondaryAssetIds: [],
      listItems: isTa
        ? ['சொந்த திரைக்காட்சி', 'தெளிவான செயல்முறை', 'படிக்க எளிய தமிழ் துணைத்தலைப்பு']
        : ['Real uploaded visual', 'Clear repeatable flow', 'Readable Tamil captions'],
      leftHeading: 'Draft',
      leftText: '',
      rightHeading: 'Verified',
      rightText: '',
      counterTarget: null,
      counterSuffix: '',
      animation: 'fade',
      templateId:
        mainTemplate === 'proof-grid' || mainTemplate === 'promo-poster'
          ? mainTemplate
          : 'proof-grid',
      invertSurface: true,
    },
    {
      id: 'line-cta',
      role: 'cta',
      label: 'CTA',
      refStartSec: t5,
      refEndSec: t6,
      onScreenText: isTa ? `கருத்தில் "${ctaWord}" என எழுதுங்கள்` : `Comment "${ctaWord}"`,
      secondaryText: `${input.brand.handle} · ${input.brand.website}`,
      highlightWord: ctaWord,
      voiceoverText: isTa
        ? `இந்த எளிய செயல்முறையை சேமித்து வையுங்கள். கூடுதல் விவரங்களுக்கு ${input.brand.website} பாருங்கள் அல்லது ${ctaWord} என கருத்தில் எழுதுங்கள்.`
        : isEn
          ? `Save this breakdown for later, comment ${ctaWord}, and follow ${input.brand.handle} for more plain-language guides.`
          : `இதை save பண்ணி வையுங்க. அடுத்த breakdown க்கு ${input.brand.handle} follow பண்ணுங்க, அல்லது ${ctaWord} ன்னு comment பண்ணுங்க.`,
      captionTa: isEn
        ? `Comment ${ctaWord} · ${input.brand.handle}`
        : `${ctaWord} என கருத்தில் எழுதுங்கள் · ${input.brand.handle}`,
      assetId: null,
      secondaryAssetIds: [],
      listItems: [],
      leftHeading: '',
      leftText: '',
      rightHeading: '',
      rightText: '',
      counterTarget: null,
      counterSuffix: '',
      animation: 'pop',
      templateId: 'cta-card',
      invertSurface: false,
    },
  ];

  return { hookOptions, lines };
}

function toHashtagToken(text: string): string {
  const cleaned = sanitizePlainText(text)
    .replace(/[^a-zA-Z0-9\u0B80-\u0BFF\s]/g, '')
    .trim();
  const words = cleaned.split(/\s+/).filter(Boolean).slice(0, 2);
  if (words.length === 0) return '';
  return `#${words
    .map((w) => (/^[a-zA-Z]/.test(w) ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w))
    .join('')}`;
}

export function buildCaptionAndCover(project: {
  topic: string;
  audience: string;
  language: ScriptLanguageMode;
  ctaKeyword: string;
  brand: BrandSettings;
  coverAssetId?: string | null;
}): CaptionCoverData {
  const topic = sanitizePlainText(project.topic).trim() || 'AI workflow';
  const audience = sanitizePlainText(project.audience).trim() || 'creators';
  const ctaWord = sanitizeCtaKeyword(project.ctaKeyword);
  const topicTag = toHashtagToken(topic);

  if (project.language === 'en') {
    const hookVariants: [string, string, string] = [
      `A simpler way to handle ${topic} without starting from scratch.`,
      `Keep ${topic} clear and repeatable with one short routine.`,
      `For ${audience}: structure your ${topic} flow before opening extra tools.`,
    ];
    const tags = Array.from(
      new Set([topicTag, '#AITools', '#WorkflowTips', '#ContentSystems'].filter(Boolean))
    ).slice(0, 5);
    return {
      selectedHookIndex: 0,
      hookVariants,
      valueLines: [
        'Start by writing one plain brief describing what you want to finish.',
        'Break the task into short steps instead of improvising midway.',
        'Check every line and visual yourself before sharing it publicly.',
      ],
      ctaLine: `Comment ${ctaWord} if you want to explore the checklist, or visit ${project.brand.website}.`,
      saveShareLine: 'Save this post for your next session and share it with a teammate who needs it.',
      hashtags: tags,
      coverHeadline: topic,
      coverSubline: project.brand.tagline,
      coverAssetId: project.coverAssetId ?? null,
    };
  }

  if (project.language === 'ta') {
    const hookVariants: [string, string, string] = [
      `${topic} வேலையைத் தெளிவாக முடிக்க எளிய செயல்முறை.`,
      `ஒவ்வொரு முறையும் புதிதாகத் தொடங்காமல் ${topic} செய்வது எப்படி?`,
      `${audience} பயன்பெறும் வகையில் சுருக்கமான ${topic} வழிகாட்டி.`,
    ];
    const tags = Array.from(
      new Set([topicTag, '#தமிழ்தொழில்நுட்பம்', '#செயல்முறை', '#வழிகாட்டி'].filter(Boolean))
    ).slice(0, 5);
    return {
      selectedHookIndex: 0,
      hookVariants,
      valueLines: [
        'முதலில் உங்கள் நோக்கத்தை ஒரே தெளிவான குறிப்பாக எழுதுங்கள்.',
        'பெரிய வேலையைச் சிறிய படிகளாகப் பிரித்து வரிசையாகச் செய்யுங்கள்.',
        'வெளியிடும் முன் ஒவ்வொரு தகவலையும் நேரில் சரிபாருங்கள்.',
      ],
      ctaLine: `விவரங்களுக்கு ${ctaWord} என கருத்தில் எழுதுங்கள் அல்லது ${project.brand.website} பாருங்கள்.`,
      saveShareLine: 'பின்பு பயன்படுத்த இந்தப் பதிவை சேமித்து நண்பர்களுடன் பகிருங்கள்.',
      hashtags: tags,
      coverHeadline: topic,
      coverSubline: 'எளிய தெளிவான வழிகாட்டி',
      coverAssetId: project.coverAssetId ?? null,
    };
  }

  const hookVariants: [string, string, string] = [
    `${topic} க்கு சுத்தமான, repeatable workflow இதுதான்.`,
    `Blank page இல் நேரம் போகாமல் ${topic} முடிக்க simple முறை.`,
    `${audience} க்காக தெளிவான ${topic} breakdown.`,
  ];
  const tags = Array.from(
    new Set([topicTag, '#TamilTech', '#AIToolsTamil', '#WorkflowTips'].filter(Boolean))
  ).slice(0, 5);

  return {
    selectedHookIndex: 0,
    hookVariants,
    valueLines: [
      'முதலில் clear input brief எழுதி தொடங்கினால் குழப்பம் குறையும்.',
      'Rough structure க்கு AI உதவியை எடுத்துக்கொண்டு, வரிசையாக edit செய்யுங்கள்.',
      'Publish செய்யும் முன் ஒவ்வொரு visual மற்றும் claim ஐ நீங்களே verify பண்ணுங்க.',
    ],
    ctaLine: `இந்த steps வேண்டும் என்றால் ${ctaWord} என comment பண்ணுங்க. மேலும் பார்க்க: ${project.brand.website}.`,
    saveShareLine: 'அடுத்த project க்கு இதை save பண்ணி, பயனுள்ள நண்பருக்கு share பண்ணுங்க.',
    hashtags: tags,
    coverHeadline: topic,
    coverSubline: project.brand.tagline,
    coverAssetId: project.coverAssetId ?? null,
  };
}

export function formatFullCaption(data: CaptionCoverData): string {
  const hook = sanitizePlainText(data.hookVariants[data.selectedHookIndex] ?? data.hookVariants[0] ?? '').trim();
  const rawValues = data.valueLines.map((l) => sanitizePlainText(l).trim()).filter(Boolean);
  const values = data.numberedValueLines
    ? rawValues.map((line, i) => `${i + 1}. ${line.replace(/^\d+\.\s*/, '')}`)
    : rawValues;
  const question = sanitizePlainText(data.commentQuestion ?? '').trim();
  const cta = sanitizePlainText(data.ctaLine).trim();
  const saveShare = sanitizePlainText(data.saveShareLine).trim();
  const sendLine = sanitizePlainText(data.sendLine ?? '').trim();
  const hashtags = data.hashtags
    .map((h) => sanitizePlainText(h).trim())
    .filter(Boolean)
    .map((h) => (h.startsWith('#') ? h : `#${h}`))
    .slice(0, 5)
    .join(' ');

  return [hook, values.join('\n'), question, cta, saveShare, sendLine, hashtags]
    .filter(Boolean)
    .join('\n\n');
}

export function detectSpeechSegmentsFromRms(
  rmsDbFrames: number[],
  hopSec = 0.02,
  thresholdDb = -38,
  minGapSec = 0.15,
  minSpeechSec = 0.08,
  peakDbFrames?: number[]
): SpeechSegment[] {
  if (rmsDbFrames.length === 0) return [];
  const raw: Array<{ startIdx: number; endIdx: number }> = [];
  let activeStart: number | null = null;

  for (let i = 0; i < rmsDbFrames.length; i += 1) {
    const isSpeech = rmsDbFrames[i] > thresholdDb;
    if (isSpeech && activeStart === null) {
      activeStart = i;
    } else if (!isSpeech && activeStart !== null) {
      raw.push({ startIdx: activeStart, endIdx: i });
      activeStart = null;
    }
  }
  if (activeStart !== null) {
    raw.push({ startIdx: activeStart, endIdx: rmsDbFrames.length });
  }
  if (raw.length === 0) return [];

  const maxGapFrames = Math.round(minGapSec / hopSec);
  const merged: Array<{ startIdx: number; endIdx: number }> = [raw[0]];
  for (let i = 1; i < raw.length; i += 1) {
    const prev = merged[merged.length - 1];
    const curr = raw[i];
    if (curr.startIdx - prev.endIdx < maxGapFrames) {
      prev.endIdx = curr.endIdx;
    } else {
      merged.push({ ...curr });
    }
  }

  const minSpeechFrames = Math.max(1, Math.round(minSpeechSec / hopSec));
  return merged
    .filter((seg) => seg.endIdx - seg.startIdx >= minSpeechFrames)
    .map((seg, idx) => {
      let rmsSum = 0;
      let peakMax = -96;
      const count = Math.max(1, seg.endIdx - seg.startIdx);
      for (let i = seg.startIdx; i < seg.endIdx; i += 1) {
        rmsSum += rmsDbFrames[i];
        const p = peakDbFrames ? peakDbFrames[i] : rmsDbFrames[i];
        if (p > peakMax) peakMax = p;
      }
      return {
        id: `seg-${idx + 1}`,
        startSec: Number((seg.startIdx * hopSec).toFixed(3)),
        endSec: Number((seg.endIdx * hopSec).toFixed(3)),
        rmsDb: Number((rmsSum / count).toFixed(1)),
        peakDb: Number(peakMax.toFixed(1)),
      };
    });
}

export function getReferenceTotalDuration(lines: ScriptLine[]): number {
  if (lines.length === 0) return 0;
  return Number(
    Math.max(
      1,
      ...lines.map((line) => (Number.isFinite(line.refEndSec) ? line.refEndSec : 0))
    ).toFixed(3)
  );
}

export function mapSegmentsToScriptLines(
  lines: ScriptLine[],
  segments: SpeechSegment[],
  voiceDurationSec: number
): LineTimingMapping[] {
  if (lines.length === 0) return [];
  const safeVoiceDur = Math.max(
    0.5,
    voiceDurationSec,
    segments.length > 0 ? segments[segments.length - 1].endSec : 0
  );
  const weights = lines.map((l) => Math.max(0.5, l.refEndSec - l.refStartSec));
  const totalWeight = weights.reduce((a, b) => a + b, 0);

  const mappings: LineTimingMapping[] = [];

  if (segments.length >= lines.length) {
    // Partition ordered speech segments across script lines using cumulative expected speech proportions
    const totalSegSpeech = segments.reduce((sum, s) => sum + (s.endSec - s.startSec), 0) || 1;
    let segCursor = 0;
    let accSpeech = 0;
    let accWeight = 0;

    for (let i = 0; i < lines.length; i += 1) {
      accWeight += weights[i];
      const targetSpeech = (accWeight / totalWeight) * totalSegSpeech;
      const remainingLinesAfter = lines.length - i - 1;
      const startSeg = segments[segCursor];
      let endIdx = segCursor;
      accSpeech += startSeg.endSec - startSeg.startSec;

      while (
        endIdx + 1 < segments.length - remainingLinesAfter &&
        accSpeech < targetSpeech
      ) {
        endIdx += 1;
        accSpeech += segments[endIdx].endSec - segments[endIdx].startSec;
      }

      const endSeg = segments[endIdx];
      mappings.push({
        lineId: lines[i].id,
        speechStartSec: Number(startSeg.startSec.toFixed(3)),
        speechEndSec: Number(endSeg.endSec.toFixed(3)),
        sceneStartSec: 0,
        sceneEndSec: 0,
        locked: false,
      });
      segCursor = Math.min(segments.length - 1, endIdx + 1);
    }
  } else {
    // Span from first detected speech onset to final speech end (or full track) proportionally
    const spanStart = segments.length > 0 ? segments[0].startSec : 0;
    const spanEnd = segments.length > 0 ? segments[segments.length - 1].endSec : safeVoiceDur;
    const span = Math.max(0.5, spanEnd - spanStart);
    let cursor = spanStart;

    for (let i = 0; i < lines.length; i += 1) {
      const share = (weights[i] / totalWeight) * span;
      const start = i === 0 ? spanStart : cursor;
      const end = i === lines.length - 1 ? spanEnd : cursor + share;
      // Gently snap interior start boundaries to the nearest nearby speech segment onset
      let snappedStart = start;
      if (i > 0 && segments.length > 1) {
        const nearest = segments.find((s) => Math.abs(s.startSec - start) <= 0.35 && s.startSec > mappings[i - 1].speechStartSec + 0.2);
        if (nearest) snappedStart = nearest.startSec;
      }
      mappings.push({
        lineId: lines[i].id,
        speechStartSec: Number(snappedStart.toFixed(3)),
        speechEndSec: Number(Math.max(snappedStart + 0.25, end).toFixed(3)),
        sceneStartSec: 0,
        sceneEndSec: 0,
        locked: false,
      });
      cursor = end;
    }
  }

  return computeSceneBoundsFromMappings(mappings, safeVoiceDur);
}

export function computeSceneBoundsFromMappings(
  mappings: LineTimingMapping[],
  voiceDurationSec: number
): LineTimingMapping[] {
  if (mappings.length === 0) return [];
  const lastVoiceEnd = Math.max(
    voiceDurationSec,
    mappings[mappings.length - 1].speechEndSec
  );
  const minFinalEnd = Number((lastVoiceEnd + FINAL_CTA_TAIL_SEC).toFixed(3));

  const starts = mappings.map((m, idx) => {
    if (idx === 0) return 0;
    return Math.max(0, Number((m.speechStartSec - VOICE_LEAD_IN_SEC).toFixed(3)));
  });

  // Enforce strict monotonicity so scenes never invert or collapse
  for (let i = 1; i < starts.length; i += 1) {
    if (starts[i] < starts[i - 1] + 0.25) {
      starts[i] = Number((starts[i - 1] + 0.25).toFixed(3));
    }
  }

  return mappings.map((m, idx) => {
    const sceneStartSec = starts[idx];
    const sceneEndSec =
      idx === mappings.length - 1
        ? Math.max(minFinalEnd, Number((sceneStartSec + FINAL_CTA_TAIL_SEC).toFixed(3)))
        : starts[idx + 1];
    return {
      ...m,
      sceneStartSec,
      sceneEndSec,
    };
  });
}

export function getEffectiveTotalDuration(
  lines: ScriptLine[],
  voice: VoiceTrackMeta | null
): number {
  if (lines.length === 0) return 0;
  if (voice && voice.mappings.length === lines.length) {
    const last = voice.mappings[voice.mappings.length - 1];
    return Number(
      Math.max(last.sceneEndSec, voice.durationSec + FINAL_CTA_TAIL_SEC).toFixed(3)
    );
  }
  return getReferenceTotalDuration(lines);
}

export function buildTimeWarpAnchors(
  lines: ScriptLine[],
  voice: VoiceTrackMeta | null
): TimeWarpAnchor[] {
  if (lines.length === 0) return [];
  const refTotal = getReferenceTotalDuration(lines);
  if (!voice || voice.mappings.length !== lines.length) {
    return [
      ...lines.map((line) => ({
        lineId: line.id,
        refSec: line.refStartSec,
        outSec: line.refStartSec,
      })),
      { lineId: '__end__', refSec: refTotal, outSec: refTotal },
    ];
  }

  const mappingById = new Map(voice.mappings.map((m) => [m.lineId, m]));
  const anchors: TimeWarpAnchor[] = lines.map((line, idx) => {
    const mapped = mappingById.get(line.id) ?? voice.mappings[idx];
    return {
      lineId: line.id,
      refSec: line.refStartSec,
      outSec: idx === 0 ? 0 : mapped.sceneStartSec,
    };
  });
  const finalOut = getEffectiveTotalDuration(lines, voice);
  anchors.push({ lineId: '__end__', refSec: refTotal, outSec: finalOut });
  return anchors;
}

export function mapOutputTimeToReferenceTime(
  outputTimeSec: number,
  anchors: TimeWarpAnchor[]
): number {
  if (anchors.length < 2) return Math.max(0, outputTimeSec);
  const first = anchors[0];
  const last = anchors[anchors.length - 1];
  if (outputTimeSec <= first.outSec) return first.refSec;
  if (outputTimeSec >= last.outSec) return last.refSec;

  for (let i = 0; i < anchors.length - 1; i += 1) {
    const a = anchors[i];
    const b = anchors[i + 1];
    if (outputTimeSec >= a.outSec && outputTimeSec <= b.outSec) {
      const span = b.outSec - a.outSec;
      const ratio = span <= 0.0001 ? 0 : (outputTimeSec - a.outSec) / span;
      return a.refSec + ratio * (b.refSec - a.refSec);
    }
  }
  return last.refSec;
}

export function easeOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - x, 3);
}

export function easeOutBack(t: number, overshoot = 1.70158): number {
  const x = Math.max(0, Math.min(1, t));
  const c3 = overshoot + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + overshoot * Math.pow(x - 1, 2);
}

export function computeSlowPushIn(progress: number): number {
  const p = Math.max(0, Math.min(1, progress));
  return 1 + p * 0.055;
}

export function computePunchZoom(timeSinceSceneStartSec: number): number {
  if (timeSinceSceneStartSec < 0 || timeSinceSceneStartSec >= 0.5) return 1;
  const decay = easeOutCubic(timeSinceSceneStartSec / 0.5);
  return 1 + 0.05 * (1 - decay);
}

export function getLineOutputWindow(
  line: ScriptLine,
  index: number,
  voice: VoiceTrackMeta | null
): { outStartSec: number; outEndSec: number } {
  if (voice && voice.mappings.length > 0) {
    const mapped = voice.mappings.find((m) => m.lineId === line.id) ?? voice.mappings[index];
    if (mapped) {
      return { outStartSec: mapped.sceneStartSec, outEndSec: mapped.sceneEndSec };
    }
  }
  return { outStartSec: line.refStartSec, outEndSec: line.refEndSec };
}

export function compileTimelineScenes(
  project: ReelProject,
  brand: BrandSettings
): TimelineScene[] {
  const assetMap = new Map(project.assets.map((a) => [a.id, a]));
  const usablePosters = project.assets.filter(
    (a) => (a.tag === 'poster' || a.tag === 'person-photo') && isAssetSelectableForScene(a)
  );
  const avatarAsset = project.assets.find((a) => a.tag === 'avatar' || a.tag === 'logo') ?? null;

  return project.lines.map((line, idx) => {
    const { outStartSec, outEndSec } = getLineOutputWindow(line, idx, project.voice);
    const dur = Math.max(0.5, outEndSec - outStartSec);
    const chosenAsset =
      line.assetId && assetMap.has(line.assetId) && isAssetSelectableForScene(assetMap.get(line.assetId)!)
        ? line.assetId
        : null;
    const isHook = idx === 0;
    const primaryStart = isHook ? 0 : 0.04;
    const elements: TimelineScene['elements'] = [
      {
        id: `${line.id}-kicker`,
        kind: 'kicker',
        start: isHook ? 0 : 0.02,
        end: dur,
        x: 0.08,
        y: 0.145,
        w: 0.84,
        h: 0.036,
        text: `${String(idx + 1).padStart(2, '0')}  ·  ${line.label}`,
        animation: 'fade',
        tone: 'accent',
        align: line.templateId === 'cta-card' ? 'center' : 'left',
      },
      {
        id: `${line.id}-rule`,
        kind: 'rule',
        start: primaryStart,
        end: dur,
        x: line.templateId === 'cta-card' ? 0.36 : 0.08,
        y: 0.19,
        w: line.templateId === 'cta-card' ? 0.28 : 0.22,
        h: 0.004,
        animation: 'draw-on',
        tone: 'accent',
      },
    ];

    if (line.templateId === 'hook-list') {
      const items = line.listItems.filter((item) => item.trim().length > 0).slice(0, 5);
      elements.push({
        id: `${line.id}-headline`,
        kind: 'headline',
        start: primaryStart,
        end: dur,
        x: 0.08,
        y: 0.215,
        w: 0.84,
        h: items.length > 0 ? 0.15 : 0.26,
        text: line.onScreenText,
        highlightWord: line.highlightWord,
        lineHighlights: line.lineHighlights,
        wordTimings: line.wordTimings,
        animation: line.animation,
        tone: 'primary',
        align: 'left',
      });
      if (items.length > 0) {
        const areaTop = 0.385;
        const areaHeight = 0.265;
        const gap = 0.014;
        const rowH = (areaHeight - gap * (items.length - 1)) / items.length;
        items.forEach((itemText, itemIdx) => {
          elements.push({
            id: `${line.id}-item-${itemIdx}`,
            kind: 'list-item',
            start: Math.min(dur * 0.55, 0.18 + itemIdx * 0.18),
            end: dur,
            x: 0.08,
            y: areaTop + itemIdx * (rowH + gap),
            w: 0.84,
            h: rowH,
            indexLabel: String(itemIdx + 1).padStart(2, '0'),
            text: itemText,
            animation: 'pop',
          });
        });
      } else {
        if (chosenAsset) {
          elements.push({
            id: `${line.id}-media`,
            kind: 'image',
            start: primaryStart,
            end: dur,
            x: 0.08,
            y: 0.395,
            w: 0.84,
            h: 0.275,
            assetId: chosenAsset,
            cutoutMotion: line.cutoutMotion,
            animation: 'pop',
          });
        } else if (line.secondaryText.trim()) {
          elements.push({
            id: `${line.id}-sub`,
            kind: 'subtext',
            start: 0.12,
            end: dur,
            x: 0.08,
            y: 0.49,
            w: 0.84,
            h: 0.12,
            text: line.secondaryText,
            animation: 'up',
            tone: 'muted',
            align: 'left',
          });
        }
      }
    } else if (line.templateId === 'manual-vs-ai') {
      elements.push({
        id: `${line.id}-headline`,
        kind: 'headline',
        start: primaryStart,
        end: dur,
        x: 0.08,
        y: 0.215,
        w: 0.84,
        h: 0.125,
        text: line.onScreenText,
        highlightWord: line.highlightWord,
        animation: line.animation,
        tone: 'primary',
        align: 'left',
      });
      elements.push({
        id: `${line.id}-split-left`,
        kind: 'split-col',
        start: 0.14,
        end: dur,
        x: 0.08,
        y: 0.37,
        w: 0.405,
        h: 0.255,
        text: line.leftHeading || 'Manual',
        subtext: line.leftText || line.secondaryText,
        animation: 'left',
        tone: 'muted',
      });
      elements.push({
        id: `${line.id}-split-right`,
        kind: 'split-col',
        start: 0.26,
        end: dur,
        x: 0.515,
        y: 0.37,
        w: 0.405,
        h: 0.255,
        text: line.rightHeading || 'AI System',
        subtext: line.rightText || line.onScreenText,
        animation: 'right',
        tone: 'accent',
      });
    } else if (line.templateId === 'proof-grid') {
      elements.push({
        id: `${line.id}-headline`,
        kind: 'headline',
        start: primaryStart,
        end: dur,
        x: 0.08,
        y: 0.21,
        w: 0.84,
        h: 0.12,
        text: line.onScreenText,
        highlightWord: line.highlightWord,
        animation: line.animation,
        tone: 'primary',
        align: 'left',
      });
      const slotIds = [
        ...(chosenAsset ? [chosenAsset] : []),
        ...line.secondaryAssetIds.filter((id) => {
          const a = assetMap.get(id);
          return Boolean(a && isAssetSelectableForScene(a));
        }),
        ...usablePosters.map((a) => a.id),
      ].filter((id, i, arr) => arr.indexOf(id) === i);

      const gridTop = 0.355;
      const cellW = 0.405;
      const cellH = 0.14;
      const gapX = 0.03;
      const gapY = 0.018;
      for (let slot = 0; slot < 4; slot += 1) {
        const col = slot % 2;
        const row = Math.floor(slot / 2);
        const slotAsset = slotIds[slot] ?? null;
        elements.push({
          id: `${line.id}-proof-${slot}`,
          kind: 'image',
          start: Math.min(dur * 0.5, 0.14 + slot * 0.12),
          end: dur,
          x: 0.08 + col * (cellW + gapX),
          y: gridTop + row * (cellH + gapY),
          w: cellW,
          h: cellH,
          assetId: slotAsset,
          indexLabel: `0${slot + 1}`,
          text: line.listItems[slot] || 'Upload real proof in Library',
          animation: 'pop',
        });
      }
    } else if (line.templateId === 'promo-poster') {
      elements.push({
        id: `${line.id}-poster`,
        kind: 'image',
        start: primaryStart,
        end: dur,
        x: 0.14,
        y: 0.21,
        w: 0.72,
        h: 0.265,
        assetId: chosenAsset ?? usablePosters[0]?.id ?? null,
        cutoutMotion: line.cutoutMotion,
        text: line.onScreenText,
        animation: 'pop',
      });
      const chips = (
        line.listItems.filter((i) => i.trim()).length > 0
          ? line.listItems.filter((i) => i.trim())
          : [line.onScreenText, line.secondaryText].filter((i) => i.trim())
      ).slice(0, 3);
      chips.forEach((chipText, chipIdx) => {
        elements.push({
          id: `${line.id}-chip-${chipIdx}`,
          kind: 'chip',
          start: Math.min(dur * 0.5, 0.2 + chipIdx * 0.14),
          end: dur,
          x: 0.08,
          y: 0.49 + chipIdx * 0.039,
          w: 0.84,
          h: 0.033,
          text: chipText,
          animation: 'up',
        });
      });
      elements.push({
        id: `${line.id}-contact`,
        kind: 'contact-card',
        start: 0.34,
        end: dur,
        x: 0.08,
        y: 0.612,
        w: 0.84,
        h: 0.056,
        text: `${brand.brandName} · ${brand.handle}`,
        subtext: [brand.website, brand.contactNumber].filter(Boolean).join(' · '),
        animation: 'fade',
      });
    } else if (line.templateId === 'cta-card') {
      if (chosenAsset || avatarAsset) {
        elements.push({
          id: `${line.id}-avatar`,
          kind: 'image',
          start: primaryStart,
          end: dur,
          x: 0.31,
          y: 0.195,
          w: 0.38,
          h: 0.165,
          assetId: chosenAsset ?? avatarAsset?.id ?? null,
          cutoutMotion: line.cutoutMotion,
          animation: 'pop',
          tone: 'contrast',
        });
      }
      elements.push({
        id: `${line.id}-headline`,
        kind: 'headline',
        start: primaryStart,
        end: dur,
        x: 0.08,
        y: chosenAsset || avatarAsset ? 0.37 : 0.29,
        w: 0.84,
        h: 0.16,
        text: line.onScreenText,
        highlightWord: line.highlightWord || project.ctaKeyword,
        lineHighlights: line.lineHighlights,
        wordTimings: line.wordTimings,
        animation: line.animation === 'word-pop' ? 'word-pop' : 'pop',
        tone: 'accent',
        align: 'center',
      });
      elements.push({
        id: `${line.id}-sub`,
        kind: 'subtext',
        start: 0.18,
        end: dur,
        x: 0.1,
        y: 0.54,
        w: 0.8,
        h: 0.075,
        text: project.brandFooterText
          ? project.brandFooterText
          : `${brand.brandName} · ${brand.handle}`,
        subtext: project.brandFooterText
          ? `Comment "${project.ctaKeyword}" · Save & Share`
          : [brand.website, brand.tagline].filter(Boolean).join(' · '),
        animation: 'up',
        tone: 'muted',
        align: 'center',
      });
    } else {
      // story-alt default kinetic typography panel with optional real visual and counter
      if (line.counterTarget !== null && Number.isFinite(line.counterTarget)) {
        elements.push({
          id: `${line.id}-counter`,
          kind: 'counter',
          start: primaryStart,
          end: dur,
          x: 0.08,
          y: 0.215,
          w: 0.84,
          h: 0.095,
          counterTarget: line.counterTarget,
          counterSuffix: line.counterSuffix,
          animation: 'counter',
          tone: 'accent',
        });
      }
      const hasCounter = line.counterTarget !== null && Number.isFinite(line.counterTarget);
      elements.push({
        id: `${line.id}-headline`,
        kind: 'headline',
        start: primaryStart,
        end: dur,
        x: 0.08,
        y: hasCounter ? 0.315 : 0.225,
        w: 0.84,
        h: chosenAsset ? 0.175 : 0.24,
        text: line.onScreenText,
        highlightWord: line.highlightWord,
        lineHighlights: line.lineHighlights,
        wordTimings: line.wordTimings,
        animation: line.animation,
        tone: 'primary',
        align: 'left',
      });
      if (chosenAsset) {
        elements.push({
          id: `${line.id}-media`,
          kind: 'image',
          start: idx === 0 ? 0 : 0.12,
          end: dur,
          x: 0.08,
          y: 0.395,
          w: 0.84,
          h: 0.275,
          assetId: chosenAsset,
          cutoutMotion: line.cutoutMotion,
          animation: 'pop',
        });
      } else if (line.secondaryText.trim()) {
        elements.push({
          id: `${line.id}-sub`,
          kind: 'subtext',
          start: 0.16,
          end: dur,
          x: 0.08,
          y: 0.495,
          w: 0.84,
          h: 0.13,
          text: line.secondaryText,
          animation: line.animation === 'typewriter' ? 'typewriter' : 'up',
          tone: 'muted',
          align: 'left',
        });
      }
    }

    return {
      id: line.id,
      lineIndex: idx,
      role: line.role,
      label: line.label,
      templateId: line.templateId,
      refStartSec: line.refStartSec,
      refEndSec: line.refEndSec,
      outStartSec,
      outEndSec,
      invertSurface: line.templateId === 'story-alt' ? line.invertSurface : false,
      captionTa: line.captionTa || line.voiceoverText || line.onScreenText,
      elements,
      sfxCues: line.sfxCues,
    };
  });
}

export function rebalanceReferenceTimings(lines: ScriptLine[]): ScriptLine[] {
  let cursor = 0;
  return lines.map((line) => {
    const dur = Math.max(0.8, Number((line.refEndSec - line.refStartSec).toFixed(2)) || 4);
    const nextStart = Number(cursor.toFixed(2));
    cursor += dur;
    return {
      ...line,
      refStartSec: nextStart,
      refEndSec: Number(cursor.toFixed(2)),
    };
  });
}

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = safe - mins * 60;
  return `${String(mins).padStart(2, '0')}:${secs.toFixed(1).padStart(4, '0')}`;
}

export function formatVoiceoverTimingSheet(
  project: ReelProject,
  brand: BrandSettings
): string {
  const header = [
    `REEL MAKER VOICEOVER SHEET`,
    `Project: ${sanitizePlainText(project.name)}`,
    `Brand: ${sanitizePlainText(brand.brandName)} (${sanitizePlainText(brand.handle)})`,
    `Language: ${LANGUAGE_LABELS[project.language]}`,
    `Total duration: ${getEffectiveTotalDuration(project.lines, project.voice).toFixed(2)} s (${FPS} fps)`,
    `------------------------------------------------------------`,
    '',
  ];
  const rows = project.lines.map((line, idx) => {
    const { outStartSec, outEndSec } = getLineOutputWindow(line, idx, project.voice);
    return [
      `[${formatTimecode(outStartSec)} - ${formatTimecode(outEndSec)}] ${String(idx + 1).padStart(2, '0')} ${line.label.toUpperCase()}`,
      `Voiceover: ${sanitizePlainText(line.voiceoverText)}`,
      `On-screen: ${sanitizePlainText(line.onScreenText)}`,
      `Caption:   ${sanitizePlainText(line.captionTa)}`,
      '',
    ].join('\n');
  });
  return [...header, ...rows].join('\n');
}

export function createProject(params: {
  name?: string;
  topic: string;
  audience: string;
  language?: ScriptLanguageMode;
  targetDurationSec?: number;
  ctaKeyword?: string;
  templateId?: TemplateId;
  stylePreset?: StylePresetId;
  brand: BrandSettings;
}): ReelProject {
  const now = new Date().toISOString();
  const language = params.language ?? params.brand.defaultLanguage;
  const targetDurationSec = Math.max(20, Math.min(35, Math.round(params.targetDurationSec ?? 30)));
  const templateId = params.templateId ?? 'hook-list';
  const stylePreset = params.stylePreset ?? params.brand.defaultStyle;
  const topic = sanitizePlainText(params.topic).trim() || 'AI content planning workflow';
  const audience = sanitizePlainText(params.audience).trim() || 'Tamil creators and learners';
  const ctaKeyword = sanitizeCtaKeyword(params.ctaKeyword ?? 'START');

  const generated = buildStructuredScript({
    topic,
    audience,
    language,
    targetDurationSec,
    ctaKeyword,
    templateId,
    brand: params.brand,
  });

  const captionCover = buildCaptionAndCover({
    topic,
    audience,
    language,
    ctaKeyword,
    brand: params.brand,
  });

  return {
    schemaVersion: 1,
    id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: sanitizePlainText(params.name || topic).slice(0, 64),
    topic,
    audience,
    language,
    targetDurationSec,
    ctaKeyword,
    defaultTemplate: templateId,
    stylePreset,
    selectedHookIndex: 0,
    hookOptions: generated.hookOptions,
    assets: [],
    lines: generated.lines,
    voice: null,
    audio: {
      musicStyle: 'pulse-minimal',
      uploadedMusicId: null,
      uploadedMusicName: '',
      musicVolumeDb: -16,
      sfxEnabled: true,
      sfxVolumeDb: -18,
      duckAmountDb: 10.5,
      voiceNormalized: true,
    },
    verifiedFactIds: [],
    captionCover,
    createdAt: now,
    updatedAt: now,
  };
}

export function createSeedProject(brand: BrandSettings): ReelProject {
  return {
    ...createProject({
      name: 'Daily AI Workflow Guide',
      topic: 'AI workflow for daily content',
      audience: 'Tamil creators and students',
      language: brand.defaultLanguage,
      targetDurationSec: 30,
      ctaKeyword: 'START',
      templateId: 'hook-list',
      stylePreset: brand.defaultStyle,
      brand,
    }),
    id: 'proj-seed-workflow',
  };
}

export function createProjectFromDayDraft(
  draft: IncomingDayDraft,
  brand: BrandSettings
): ReelProject {
  const language: ScriptLanguageMode = draft.language === 'english' ? 'en' : 'ta-en';
  const cleanTitle = sanitizePlainText(draft.title).trim() || 'Studio Reel Draft';
  const ctaKeyword = sanitizeCtaKeyword(draft.ctaWord);
  const now = new Date().toISOString();
  let cursor = 0;

  const lines: ScriptLine[] = draft.beats.slice(0, 8).map((beat, idx, arr) => {
    const dur = Math.max(2, Number(beat.durationSec) || 4);
    const start = Number(cursor.toFixed(1));
    cursor += dur;
    const isFirst = idx === 0;
    const isLast = idx === arr.length - 1;
    const role = isFirst ? 'hook' : isLast ? 'cta' : idx === 1 ? 'problem' : 'solution';
    const headline = sanitizePlainText(beat.headline).trim() || cleanTitle;
    const subtitle = sanitizePlainText(beat.subtitle).trim();
    const vo = sanitizePlainText(language === 'en' ? beat.voiceoverEn : beat.voiceoverTa).trim();
    return {
      id: `line-day-${idx + 1}`,
      role,
      label: sanitizePlainText(beat.label).trim() || `Beat ${idx + 1}`,
      refStartSec: start,
      refEndSec: Number(cursor.toFixed(1)),
      onScreenText: headline,
      secondaryText: subtitle,
      highlightWord: isLast ? ctaKeyword : headline.split(/\s+/)[0] || '',
      voiceoverText: vo || headline,
      captionTa: sanitizePlainText(beat.voiceoverTa || headline).slice(0, 120),
      assetId: null,
      secondaryAssetIds: [],
      listItems: [],
      leftHeading: 'Manual',
      leftText: subtitle,
      rightHeading: 'AI System',
      rightText: headline,
      counterTarget: null,
      counterSuffix: '',
      animation: isFirst ? 'mask-reveal' : isLast ? 'pop' : 'up',
      templateId: isLast ? 'cta-card' : 'story-alt',
      invertSurface: idx % 2 === 1,
    };
  });

  const hookBase = lines[0]?.onScreenText || cleanTitle;
  const hookOptions: [string, string, string] = [
    hookBase,
    `${cleanTitle} — தெளிவான workflow`,
    `Still doing ${cleanTitle} manually?`,
  ];

  return {
    schemaVersion: 1,
    id: `proj-day-${Date.now()}`,
    name: cleanTitle.slice(0, 64),
    topic: cleanTitle,
    audience: 'Tamil creators and founders',
    language,
    targetDurationSec: Math.max(20, Math.min(35, Math.round(cursor || 30))),
    ctaKeyword,
    defaultTemplate: 'story-alt',
    stylePreset: brand.defaultStyle,
    selectedHookIndex: 0,
    hookOptions,
    assets: [],
    lines: lines.length > 0 ? lines : createSeedProject(brand).lines,
    voice: null,
    audio: {
      musicStyle: 'pulse-minimal',
      uploadedMusicId: null,
      uploadedMusicName: '',
      musicVolumeDb: -16,
      sfxEnabled: true,
      sfxVolumeDb: -18,
      duckAmountDb: 10.5,
      voiceNormalized: true,
    },
    verifiedFactIds: [],
    captionCover: buildCaptionAndCover({
      topic: cleanTitle,
      audience: 'Tamil creators and founders',
      language,
      ctaKeyword,
      brand,
    }),
    createdAt: now,
    updatedAt: now,
  };
}

export function serializeProjectBundle(project: ReelProject, brand: BrandSettings): string {
  return JSON.stringify(
    {
      format: 'rashadh-reel-maker-project',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      brand,
      project,
    },
    null,
    2
  );
}

export function parseProjectBundle(rawJson: string): {
  project: ReelProject;
  brand?: Partial<BrandSettings>;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Selected file is not valid JSON.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Project JSON must be an object.');
  }
  const obj = parsed as Record<string, unknown>;
  const candidate = (obj.project && typeof obj.project === 'object' ? obj.project : obj) as Partial<ReelProject>;

  if (typeof candidate.name !== 'string' || !Array.isArray(candidate.lines) || candidate.lines.length === 0) {
    throw new Error('Project JSON is missing required project name or script lines.');
  }

  const now = new Date().toISOString();
  const base = createSeedProject(DEFAULT_BRAND_SETTINGS);
  const stylePreset: StylePresetId =
    candidate.stylePreset && candidate.stylePreset in STYLE_PRESETS
      ? candidate.stylePreset
      : 'dark-lime';
  const language: ScriptLanguageMode =
    candidate.language === 'ta' || candidate.language === 'en' || candidate.language === 'ta-en'
      ? candidate.language
      : 'ta-en';

  const sanitizedLines: ScriptLine[] = candidate.lines.map((line, idx) => ({
    id: typeof line.id === 'string' && line.id ? line.id : `line-${idx + 1}`,
    role:
      line.role === 'hook' || line.role === 'problem' || line.role === 'solution' || line.role === 'cta'
        ? line.role
        : idx === 0
          ? 'hook'
          : 'solution',
    label: sanitizePlainText(String(line.label ?? `Scene ${idx + 1}`)),
    refStartSec: Number.isFinite(Number(line.refStartSec)) ? Math.max(0, Number(line.refStartSec)) : idx * 4,
    refEndSec: Number.isFinite(Number(line.refEndSec)) ? Math.max(0.5, Number(line.refEndSec)) : (idx + 1) * 4,
    onScreenText: sanitizePlainText(String(line.onScreenText ?? '')),
    secondaryText: sanitizePlainText(String(line.secondaryText ?? '')),
    highlightWord: sanitizePlainText(String(line.highlightWord ?? '')),
    voiceoverText: sanitizePlainText(String(line.voiceoverText ?? '')),
    captionTa: sanitizePlainText(String(line.captionTa ?? '')),
    assetId: typeof line.assetId === 'string' ? line.assetId : null,
    secondaryAssetIds: Array.isArray(line.secondaryAssetIds)
      ? line.secondaryAssetIds.filter((v): v is string => typeof v === 'string')
      : [],
    listItems: Array.isArray(line.listItems)
      ? line.listItems.map((item) => sanitizePlainText(String(item)))
      : [],
    leftHeading: sanitizePlainText(String(line.leftHeading ?? 'Manual')),
    leftText: sanitizePlainText(String(line.leftText ?? '')),
    rightHeading: sanitizePlainText(String(line.rightHeading ?? 'AI System')),
    rightText: sanitizePlainText(String(line.rightText ?? '')),
    counterTarget:
      line.counterTarget !== null && line.counterTarget !== undefined && Number.isFinite(Number(line.counterTarget))
        ? Number(line.counterTarget)
        : null,
    counterSuffix: sanitizePlainText(String(line.counterSuffix ?? '')),
    animation:
      line.animation && line.animation in ANIMATION_LABELS ? line.animation : 'up',
    ...(line.cutoutMotion === 'pop' ||
    line.cutoutMotion === 'orbit' ||
    line.cutoutMotion === 'float' ||
    line.cutoutMotion === 'slice-assemble' ||
    line.cutoutMotion === 'ken-burns'
      ? { cutoutMotion: line.cutoutMotion }
      : {}),
    templateId:
      line.templateId && TEMPLATE_DEFINITIONS.some((t) => t.id === line.templateId)
        ? line.templateId
        : 'story-alt',
    invertSurface: Boolean(line.invertSurface),
    ...(Array.isArray(line.lineHighlights)
      ? { lineHighlights: line.lineHighlights.map((h) => sanitizePlainText(String(h))) }
      : {}),
    ...(Array.isArray(line.wordTimings) ? { wordTimings: line.wordTimings } : {}),
    ...(Array.isArray(line.sfxCues) ? { sfxCues: line.sfxCues } : {}),
  }));

  const rawHooks = Array.isArray(candidate.hookOptions) ? candidate.hookOptions : [];
  const hookOptions: [string, string, string] = [
    sanitizePlainText(String(rawHooks[0] ?? sanitizedLines[0]?.onScreenText ?? '')),
    sanitizePlainText(String(rawHooks[1] ?? base.hookOptions[1])),
    sanitizePlainText(String(rawHooks[2] ?? base.hookOptions[2])),
  ];

  const rawCap = candidate.captionCover ?? base.captionCover;
  const rawCapHooks = Array.isArray(rawCap.hookVariants) ? rawCap.hookVariants : base.captionCover.hookVariants;
  const captionCover: CaptionCoverData = {
    selectedHookIndex: Math.max(0, Math.min(2, Number(rawCap.selectedHookIndex) || 0)),
    hookVariants: [
      sanitizePlainText(String(rawCapHooks[0] ?? '')),
      sanitizePlainText(String(rawCapHooks[1] ?? '')),
      sanitizePlainText(String(rawCapHooks[2] ?? '')),
    ],
    valueLines: Array.isArray(rawCap.valueLines)
      ? rawCap.valueLines.map((l) => sanitizePlainText(String(l)))
      : base.captionCover.valueLines,
    ctaLine: sanitizePlainText(String(rawCap.ctaLine ?? '')),
    saveShareLine: sanitizePlainText(String(rawCap.saveShareLine ?? '')),
    hashtags: Array.isArray(rawCap.hashtags)
      ? rawCap.hashtags.map((h) => sanitizePlainText(String(h))).slice(0, 5)
      : base.captionCover.hashtags,
    coverHeadline: sanitizePlainText(String(rawCap.coverHeadline ?? candidate.name)),
    coverSubline: sanitizePlainText(String(rawCap.coverSubline ?? '')),
    coverAssetId: typeof rawCap.coverAssetId === 'string' ? rawCap.coverAssetId : null,
    ...(rawCap.numberedValueLines ? { numberedValueLines: true } : {}),
    ...(typeof rawCap.commentQuestion === 'string'
      ? { commentQuestion: sanitizePlainText(rawCap.commentQuestion) }
      : {}),
    ...(typeof rawCap.sendLine === 'string'
      ? { sendLine: sanitizePlainText(rawCap.sendLine) }
      : {}),
    ...(typeof rawCap.containsRealisticAi === 'boolean'
      ? { containsRealisticAi: rawCap.containsRealisticAi }
      : {}),
    ...(typeof rawCap.aiLabelReminder === 'string' || rawCap.aiLabelReminder === null
      ? { aiLabelReminder: rawCap.aiLabelReminder ? sanitizePlainText(rawCap.aiLabelReminder) : null }
      : {}),
  };

  const project: ReelProject = {
    schemaVersion: 1,
    id: typeof candidate.id === 'string' && candidate.id ? candidate.id : `proj-import-${Date.now()}`,
    name: sanitizePlainText(candidate.name).trim() || 'Imported Reel',
    topic: sanitizePlainText(String(candidate.topic ?? candidate.name)),
    audience: sanitizePlainText(String(candidate.audience ?? base.audience)),
    language,
    targetDurationSec: Math.max(
      20,
      Math.min(35, Math.round(Number(candidate.targetDurationSec) || 30))
    ),
    ctaKeyword: sanitizeCtaKeyword(String(candidate.ctaKeyword ?? 'START')),
    defaultTemplate:
      candidate.defaultTemplate && TEMPLATE_DEFINITIONS.some((t) => t.id === candidate.defaultTemplate)
        ? candidate.defaultTemplate
        : 'hook-list',
    stylePreset,
    selectedHookIndex: Math.max(0, Math.min(2, Number(candidate.selectedHookIndex) || 0)),
    hookOptions,
    assets: Array.isArray(candidate.assets) ? candidate.assets : [],
    lines: sanitizedLines,
    voice: candidate.voice ?? null,
    audio: {
      ...base.audio,
      ...(candidate.audio ?? {}),
    },
    verifiedFactIds: Array.isArray(candidate.verifiedFactIds)
      ? candidate.verifiedFactIds.filter((id): id is string => typeof id === 'string')
      : [],
    captionCover,
    ...(candidate.sceneTransition === 'circle-wipe' ||
    candidate.sceneTransition === 'whoosh' ||
    candidate.sceneTransition === 'none'
      ? { sceneTransition: candidate.sceneTransition }
      : {}),
    ...(typeof candidate.topProgressBar === 'boolean'
      ? { topProgressBar: candidate.topProgressBar }
      : {}),
    ...(typeof candidate.brandFooterText === 'string'
      ? { brandFooterText: sanitizePlainText(candidate.brandFooterText) }
      : {}),
    ...(candidate.safeZoneStyle === 'standard' || candidate.safeZoneStyle === 'techman-150-400'
      ? { safeZoneStyle: candidate.safeZoneStyle }
      : {}),
    ...(typeof candidate.directorPlanJson === 'string'
      ? { directorPlanJson: candidate.directorPlanJson }
      : {}),
    ...(typeof candidate.creatorPackLoaded === 'boolean'
      ? { creatorPackLoaded: candidate.creatorPackLoaded }
      : {}),
    createdAt: typeof candidate.createdAt === 'string' ? candidate.createdAt : now,
    updatedAt: now,
  };

  const brand =
    obj.brand && typeof obj.brand === 'object' ? (obj.brand as Partial<BrandSettings>) : undefined;

  return { project, brand };
}
