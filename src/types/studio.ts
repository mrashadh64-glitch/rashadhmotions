export type StudioTab = 'planner' | 'reel' | 'mixer' | 'storyboard' | 'teleprompter' | 'takes' | 'lab';

export type AccentId = 'chennai' | 'south_warm' | 'broadcast';
export type VoiceId = 'Puck' | 'Kore' | 'Zephyr' | 'Fenrir' | 'Charon';
export type DeliveryStyleId = 'energetic' | 'friendly' | 'commercial' | 'fast_cut';
export type SpeechEngineId = 'standard' | 'expressive';
export type HookFormulaId = 'curiosity' | 'mistake' | 'zero_to_one' | 'five_step';
export type RefAudioMix = 0 | 0.12 | 0.25;
export type ExportResolution = '4k' | '1080p';
export type CreatorFrameLayout = 'spotlight' | 'pip' | 'hidden';
export type SlideTransitionType = 'none' | 'fade' | 'slide-left' | 'slide-up' | 'zoom' | 'wipe';
export type SlideTransitionEasing = 'ease-out' | 'ease-in-out' | 'spring';

export interface SlideTransitionConfig {
  type: SlideTransitionType;
  durationSec: number;
  easing: SlideTransitionEasing;
}
export type ColorAccentId = 'violet' | 'crimson' | 'emerald' | 'cobalt' | 'techman';
export type PhotoKey =
  | 'startup-desk'
  | 'cloud-kitchen'
  | 'cafe-pos'
  | 'd2c-packaging'
  | 'creator-rig'
  | 'growth-profit'
  | 'custom';

export type CaptionVariantId = 'hookCta' | 'shortReel' | 'tamilStory';
export type PlanPhaseId = 'foundation' | 'authority' | 'conversion' | 'scale';
export type PlanDayStatus = 'planned' | 'scripted' | 'vo_ready' | 'published';
export type ScriptLanguage = 'tamil' | 'english';

export interface ReferenceVideoSpec {
  id: string;
  code: string;
  name: string;
  shortName: string;
  pillar: string;
  formatStyle: string;
  videoUrl: string;
  fileName: string;
  durationSec: number;
  durationLabel: string;
  resolutionLabel: string;
  hookArchetype: string;
  visualBlueprint: string;
  pacingNote: string;
  palette: [string, string, string];
  suggestedAccent: ColorAccentId;
  suggestedTemplateId: string;
  defaultPhotoKey: PhotoKey;
  posterTimeSec: number;
  visualElements: string[];
  isCustom?: boolean;
}

export interface PlanBeat {
  id: string;
  badge: string;
  label: string;
  durationSec: number;
  headline: string;
  statTag: string;
  subtitle: string;
  voiceoverTa: string;
  voiceoverEn: string;
  visualCue: string;
  vocalDirection: string;
  photoKey: PhotoKey;
}

export interface ContentDayItem {
  day: number;
  phase: PlanPhaseId;
  pillar: string;
  refVideoId: string;
  title: string;
  hookEn: string;
  hookTa: string;
  ctaWord: string;
  targetDurationSec: number;
  status: PlanDayStatus;
  preferredLanguage: ScriptLanguage;
  voiceoverTa: string;
  voiceoverEn: string;
  captionEn: string;
  captionTa: string;
  pinnedComment: string;
  hashtags: string;
  elements?: string[];
  beats: PlanBeat[];
  linkedTakeId?: string;
}

export interface VoiceConfigState {
  accent: AccentId;
  voice: VoiceId;
  deliveryStyle: DeliveryStyleId;
  directionPrompt: string;
  engine: SpeechEngineId;
}

export interface CaptionPack {
  ctaWord: string;
  hookCta: string;
  shortReel: string;
  tamilStory: string;
  pinnedComment: string;
  hashtags: string;
}

export interface ReelSlide {
  id: string;
  badge: string;
  startSec: number;
  durationSec: number;
  headline: string;
  statTag: string;
  photoKey: PhotoKey;
  customPhotoUrl?: string;
  subtitle: string;
  voiceover: string;
  transitionIn?: SlideTransitionType | 'inherit';
}

export interface ReelPreset {
  id: string;
  label: string;
  title: string;
  topic: string;
  accentStyle: ColorAccentId;
  watermark: string;
  ctaWord: string;
  slides: ReelSlide[];
  captions: CaptionPack;
}

export interface BackdropTemplate {
  id: string;
  name: string;
  shortTag: string;
  durationLabel?: string;
  durationSec: number;
  themeMode: 'dark' | 'light';
  bgTop: string;
  bgBottom: string;
  accent: string;
  secondary: string;
  gridColor: string;
  pattern:
    | 'studio'
    | 'cyan-grid'
    | 'emerald-spotlight'
    | 'violet-radar'
    | 'selection-box'
    | 'light-grid'
    | 'four-card'
    | 'neon-rim'
    | 'crimson-glow'
    | 'orbital-green'
    | 'cobalt-stripes'
    | 'red-circle'
    | 'mint-robotics';
  headlineFont: 'sans' | 'display' | 'editorial';
  suggestedColorAccent: ColorAccentId;
  posterLines: string[];
}

export interface CreatorHostState {
  photoUrl: string | null;
  nameplate: string;
  roleTag: string;
  layout: CreatorFrameLayout;
}

export interface StoryboardScene {
  id: string;
  label: string;
  durationSec: number;
  text: string;
  visualCue: string;
  vocalDirection: string;
  clipAudioUrl?: string;
  clipDurationSec?: number;
  clipTakeId?: string;
}

export interface TimedScene extends StoryboardScene {
  index: number;
  startSec: number;
  endSec: number;
  timecodeLabel: string;
}

export interface StoryboardPreset {
  id: string;
  tabLabel: string;
  title: string;
  directorNote: string;
  formatLabel: string;
  ctaWord: string;
  scenes: StoryboardScene[];
  captions: CaptionPack;
}

export interface SavedTakeRecord {
  id: string;
  title: string;
  source: '100-Day Plan' | 'Reel Maker' | 'Storyboard' | 'Scene Clip' | 'Uploaded' | 'Lyria Music';
  voice: VoiceId | 'Custom';
  accentLabel: string;
  engineLabel: string;
  durationSec: number;
  createdAt: string;
  audioBase64: string;
  mimeType: string;
  scriptPreview: string;
}

export interface SavedTake extends SavedTakeRecord {
  audioUrl: string;
}
