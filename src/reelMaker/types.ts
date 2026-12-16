export type ReelScreenId =
  | 'director'
  | 'projects'
  | 'library'
  | 'script'
  | 'voice'
  | 'timeline'
  | 'export'
  | 'caption'
  | 'settings';

export type ScriptLanguageMode = 'ta' | 'en' | 'ta-en';

export type AssetTag =
  | 'person-photo'
  | 'avatar'
  | 'poster'
  | 'logo'
  | 'background'
  | 'reference-video';

export type ReferenceCutLabel = '' | 'hook' | 'list' | 'story' | 'split-screen' | 'cta';

export type ScriptRole = 'hook' | 'problem' | 'solution' | 'cta';

export type TemplateId =
  | 'hook-list'
  | 'story-alt'
  | 'manual-vs-ai'
  | 'proof-grid'
  | 'promo-poster'
  | 'cta-card';

export type StylePresetId =
  | 'dark-lime'
  | 'black-red'
  | 'cream-red'
  | 'light-blue-serif'
  | 'bw-editorial'
  | 'paper-grid'
  | 'film-green'
  | 'cream-void'
  | 'teal-vsl'
  | 'collage-sun';

export type BgKeyMode = 'none' | 'white' | 'green' | 'grey' | 'checker' | 'dark';

export type CutoutMotionType = 'pop' | 'orbit' | 'float' | 'slice-assemble' | 'ken-burns';

export type AnimationType =
  | 'word-pop'
  | 'up'
  | 'left'
  | 'right'
  | 'pop'
  | 'fade'
  | 'mask-reveal'
  | 'typewriter'
  | 'counter'
  | 'draw-on';

export type SceneTransitionType = 'none' | 'circle-wipe' | 'whoosh';

export type SafeZoneStyle = 'standard' | 'techman-150-400';

export type DirectorSfxType = 'whoosh' | 'pop' | 'impact' | 'ding';

export interface WordRevealCue {
  word: string;
  revealSec: number;
  lineIndex: number;
  isHighlight?: boolean;
}

export interface SceneSfxCue {
  timeSec: number;
  type: DirectorSfxType;
  cue: string;
}

export type MusicStyleId =
  | 'none'
  | 'pulse-minimal'
  | 'warm-ambient'
  | 'kinetic-perc'
  | 'uploaded';

export type VoiceOptionId = 'Puck' | 'Kore' | 'Zephyr' | 'Fenrir' | 'Charon';

export interface NormalizedRect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ReferenceFrameCut {
  id: string;
  timeSec: number;
  dataUrl: string;
  deltaScore: number;
  isCut: boolean;
  label: ReferenceCutLabel;
}

export interface MediaAssetMeta {
  id: string;
  name: string;
  mimeType: string;
  kind: 'image' | 'video';
  tag: AssetTag;
  sizeBytes: number;
  width: number;
  height: number;
  durationSec?: number;
  thumbnailDataUrl: string;
  sourceUrl?: string;
  crop: NormalizedRect;
  masks: NormalizedRect[];
  posterText: string;
  flagDateManually: boolean;
  isCutoutPng: boolean;
  bgKeyMode?: BgKeyMode;
  bundledPack?: boolean;
  referenceStyleId?: StylePresetId;
  matchKeywords?: string[];
  description?: string;
  referenceFrames: ReferenceFrameCut[];
  createdAt: string;
}

export interface ScriptLine {
  id: string;
  role: ScriptRole;
  label: string;
  refStartSec: number;
  refEndSec: number;
  onScreenText: string;
  secondaryText: string;
  highlightWord: string;
  voiceoverText: string;
  captionTa: string;
  assetId: string | null;
  secondaryAssetIds: string[];
  listItems: string[];
  leftHeading: string;
  leftText: string;
  rightHeading: string;
  rightText: string;
  counterTarget: number | null;
  counterSuffix: string;
  animation: AnimationType;
  cutoutMotion?: CutoutMotionType;
  templateId: TemplateId;
  invertSurface: boolean;
  lineHighlights?: string[];
  wordTimings?: WordRevealCue[];
  sfxCues?: SceneSfxCue[];
}

export interface SpeechSegment {
  id: string;
  startSec: number;
  endSec: number;
  rmsDb: number;
  peakDb: number;
}

export interface LineTimingMapping {
  lineId: string;
  speechStartSec: number;
  speechEndSec: number;
  sceneStartSec: number;
  sceneEndSec: number;
  locked: boolean;
}

export interface VoiceTrackMeta {
  id: string;
  name: string;
  source: 'recorded' | 'uploaded' | 'tts';
  mimeType: string;
  durationSec: number;
  sampleRate: number;
  originalLufs: number;
  normalizedLufs: number;
  peakDb: number;
  voiceName?: string;
  createdAt: string;
  segments: SpeechSegment[];
  mappings: LineTimingMapping[];
  waveformPeaks: number[];
}

export interface AudioMixSettings {
  musicStyle: MusicStyleId;
  uploadedMusicId: string | null;
  uploadedMusicName: string;
  musicVolumeDb: number;
  sfxEnabled: boolean;
  sfxVolumeDb: number;
  duckAmountDb: number;
  voiceNormalized: boolean;
}

export type FactCategory = 'number' | 'price' | 'date' | 'percentage' | 'claim';

export interface FactCheckItem {
  id: string;
  sourceId: string;
  sourceLabel: string;
  field: 'onScreenText' | 'secondaryText' | 'voiceoverText' | 'captionTa' | 'listItems' | 'caption';
  matchedText: string;
  category: FactCategory;
  snippet: string;
}

export interface CaptionCoverData {
  selectedHookIndex: number;
  hookVariants: [string, string, string];
  valueLines: string[];
  ctaLine: string;
  saveShareLine: string;
  hashtags: string[];
  coverHeadline: string;
  coverSubline: string;
  coverAssetId: string | null;
  numberedValueLines?: boolean;
  commentQuestion?: string;
  sendLine?: string;
  containsRealisticAi?: boolean;
  aiLabelReminder?: string | null;
}

export interface BrandKitColors {
  primaryBlue: string;
  lime: string;
  orange: string;
  darkNavy: string;
  white: string;
}

export type BrandAvatarBadgeMode = 'photo' | 'avatar' | 'off';

export interface BrandSettings {
  brandName: string;
  handle: string;
  website: string;
  contactNumber: string;
  tagline: string;
  defaultLanguage: ScriptLanguageMode;
  defaultStyle: StylePresetId;
  defaultVoice: VoiceOptionId;
  ttsMonthlyQuotaChars: number;
  ttsUsedChars: number;
  colors?: BrandKitColors;
  brandPhotoBlobId?: string | null;
  brandAvatarBlobId?: string | null;
  avatarBadgeMode?: BrandAvatarBadgeMode;
}

export interface ReelProject {
  schemaVersion: 1;
  id: string;
  name: string;
  topic: string;
  audience: string;
  language: ScriptLanguageMode;
  targetDurationSec: number;
  ctaKeyword: string;
  defaultTemplate: TemplateId;
  stylePreset: StylePresetId;
  selectedHookIndex: number;
  hookOptions: [string, string, string];
  assets: MediaAssetMeta[];
  lines: ScriptLine[];
  voice: VoiceTrackMeta | null;
  audio: AudioMixSettings;
  verifiedFactIds: string[];
  captionCover: CaptionCoverData;
  sceneTransition?: SceneTransitionType;
  topProgressBar?: boolean;
  brandFooterText?: string;
  safeZoneStyle?: SafeZoneStyle;
  directorPlanJson?: string;
  creatorPackLoaded?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StylePresetConfig {
  id: StylePresetId;
  name: string;
  description: string;
  bgPrimary: string;
  bgSecondary: string;
  bgAltLight: string;
  textPrimary: string;
  textMuted: string;
  textOnAltLight: string;
  accent: string;
  accentText: string;
  surface: string;
  surfaceBorder: string;
  captionBg: string;
  captionText: string;
  displayFont: string;
  bodyFont: string;
  italicDisplay: boolean;
  swatches: [string, string, string];
}

export interface TemplateDefinition {
  id: TemplateId;
  name: string;
  shortLabel: string;
  summary: string;
}

export type SceneElementKind =
  | 'kicker'
  | 'headline'
  | 'subtext'
  | 'rule'
  | 'list-item'
  | 'split-col'
  | 'image'
  | 'chip'
  | 'counter'
  | 'contact-card';

export interface SceneElement {
  id: string;
  kind: SceneElementKind;
  start: number;
  end: number;
  x: number;
  y: number;
  w: number;
  h: number;
  text?: string;
  subtext?: string;
  highlightWord?: string;
  lineHighlights?: string[];
  wordTimings?: WordRevealCue[];
  indexLabel?: string;
  assetId?: string | null;
  cutoutMotion?: CutoutMotionType;
  counterTarget?: number;
  counterSuffix?: string;
  animation: AnimationType;
  tone?: 'primary' | 'accent' | 'muted' | 'contrast';
  align?: 'left' | 'center';
}

export interface TimelineScene {
  id: string;
  lineIndex: number;
  role: ScriptRole;
  label: string;
  templateId: TemplateId;
  refStartSec: number;
  refEndSec: number;
  outStartSec: number;
  outEndSec: number;
  invertSurface: boolean;
  captionTa: string;
  elements: SceneElement[];
  sfxCues?: SceneSfxCue[];
}

export interface TimeWarpAnchor {
  lineId: string;
  refSec: number;
  outSec: number;
}

export interface PosterMaskCheck {
  status: 'not-poster' | 'clear' | 'needs-mask' | 'masked';
  matches: string[];
}

export interface ExportReadiness {
  canExport: boolean;
  hookAtFrameZero: boolean;
  unverifiedFacts: FactCheckItem[];
  unmaskedPostersInUse: MediaAssetMeta[];
  unmaskedPostersLibrary: MediaAssetMeta[];
  ctaPromises: string[];
  blockers: string[];
}

export interface IncomingDayDraft {
  nonce: number;
  title: string;
  ctaWord: string;
  language: 'tamil' | 'english';
  beats: Array<{
    label: string;
    durationSec: number;
    headline: string;
    subtitle: string;
    voiceoverTa: string;
    voiceoverEn: string;
  }>;
}
