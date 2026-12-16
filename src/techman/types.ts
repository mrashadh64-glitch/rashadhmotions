export type ExperienceMode = 'beginner' | 'advanced';
export type InterfaceLanguage = 'en' | 'ta' | 'si';

export type StudioSectionId =
  | 'dashboard'
  | 'image-to-video'
  | 'script-to-video'
  | 'story-generator'
  | 'image-generator'
  | 'graphic-design'
  | 'poster-editor'
  | 'motion-graphics'
  | 'video-editor'
  | 'audio-studio'
  | 'ai-assistant'
  | 'my-projects'
  | 'media-library'
  | 'templates'
  | 'settings'
  | 'reference-reconstruct'
  | 'text-to-video'
  | 'voice-studio'
  | 'avatar-studio'
  | 'reels-shorts'
  | 'subtitle-generator'
  | 'caption-studio'
  | 'kinetic-typography'
  | 'generation-history'
  | 'account-billing'
  | 'admin-panel'
  | 'ai-manager';

export type NavGroupId =
  | 'Overview'
  | 'AI Video & Image'
  | 'Audio & Post-Production'
  | 'Workspace & Library'
  | 'System & Admin';

export type GraphicFormatPresetId =
  | 'poster'
  | 'flyer'
  | 'social-post'
  | 'youtube-thumbnail'
  | 'business-card'
  | 'banner'
  | 'certificate'
  | 'invitation'
  | 'custom';

export type GraphicShapeType = 'rectangle' | 'rounded' | 'circle' | 'pill' | 'badge' | 'line';
export type GraphicBlendMode =
  | 'source-over'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'hard-light'
  | 'soft-light'
  | 'difference';
export type GraphicMaskShape = 'none' | 'circle' | 'rounded' | 'inset';

export interface GraphicLayerFilters {
  brightness: number; // 100 default (40..180)
  contrast: number; // 100 default (40..180)
  saturate: number; // 100 default (0..200)
  blur: number; // 0 default (0..20 px)
  grayscale: number; // 0 default (0..100%)
  hueRotate: number; // 0 default (-180..180 deg)
}

export interface GraphicLayer {
  id: string;
  type: 'text' | 'shape' | 'image';
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  locked: boolean;
  hidden: boolean;
  groupId?: string;
  blendMode?: GraphicBlendMode;
  maskShape?: GraphicMaskShape;
  filters?: GraphicLayerFilters;
  bgRemoval?: {
    enabled: boolean;
    targetColor: 'white' | 'black' | 'auto';
    tolerance: number;
  };
  crop?: {
    zoom: number;
    offsetX: number;
    offsetY: number;
  };
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: 'normal' | 'bold' | '800';
  textAlign?: 'left' | 'center' | 'right';
  color?: string;
  backgroundColor?: string;
  borderColor?: string;
  borderWidth?: number;
  borderRadius?: number;
  shapeType?: GraphicShapeType;
  imageUrl?: string;
  needsManualReview?: boolean;
  reviewNote?: string;
}

export interface GraphicDocument {
  id: string;
  title: string;
  presetId: GraphicFormatPresetId;
  category: string;
  width: number;
  height: number;
  backgroundType: 'solid' | 'gradient';
  backgroundColor: string;
  gradientEndColor: string;
  gradientAngle: number;
  layers: GraphicLayer[];
  palette: string[];
  updatedAt: string;
}

export type AspectRatioOption = '16:9' | '9:16' | '1:1';
export type VideoQualityOption = '720p' | '1080p' | '4k';
export type CameraMovementOption =
  | 'Static Tripod'
  | 'Slow Push In'
  | 'Orbit Pan'
  | 'Drone Reveal'
  | 'Whip Pan'
  | 'Handheld Tracking'
  | 'Zoom Out'
  | 'Tilt Up'
  | '3D Parallax Drift';

export type VisualMoodOption =
  | 'Dark Dramatic'
  | 'Warm Golden Hour'
  | 'Neon Electric'
  | 'Clean Editorial'
  | 'Moody Teal';

export type GenerationModelId =
  | 'google-veo'
  | 'kling-ai'
  | 'openai-sora'
  | 'demo-motion';

export type StoryFormatId =
  | 'short-film'
  | 'educational'
  | 'islamic-educational'
  | 'marketing-ad'
  | 'cinematic-story'
  | 'documentary'
  | 'youtube-video'
  | 'instagram-reel';

export type ShortTemplateCategory =
  | 'instagram-reels'
  | 'youtube-shorts'
  | 'tiktok-videos'
  | 'facebook-reels'
  | 'promotional-videos'
  | 'educational-shorts';

export type VoiceLanguage = 'tamil' | 'english' | 'sinhala';
export type VoiceGender = 'male' | 'female';
export type VoiceTone =
  | 'Energetic'
  | 'Calm'
  | 'Authoritative'
  | 'Warm Storytelling'
  | 'Broadcast Commercial'
  | 'Reflective';

export type EditorTransition = 'Cut' | 'Crossfade' | 'Slide Left' | 'Whip Pan' | 'Zoom Reveal';
export type EditorEffect =
  | 'None'
  | 'Cinema Letterbox'
  | 'Film Grain'
  | 'Vignette'
  | 'Warm Grade'
  | 'Cool Noir';

export interface ScriptScene {
  id: string;
  index: number;
  title: string;
  narration: string;
  visualPrompt: string;
  imagePrompt: string;
  videoPrompt: string;
  durationSec: number;
  trimStartSec: number;
  trimEndSec: number;
  speed?: number;
  zoomPct?: number;
  brightnessPct?: number;
  contrastPct?: number;
  saturatePct?: number;
  pipMediaUrl?: string;
  pipScalePct?: number;
  keyframeEndZoomPct?: number;
  keyframeEndOpacityPct?: number;
  transition: EditorTransition;
  effect: EditorEffect;
  mediaUrl?: string;
  overlayText?: string;
}

export interface SubtitleCue {
  id: string;
  startSec: number;
  endSec: number;
  text: string;
}

export interface EditorOverlay {
  id: string;
  text: string;
  startSec: number;
  endSec: number;
  position: 'top' | 'center' | 'bottom';
  color: string;
  fontSizePx: number;
}

export interface VoiceTrackRecord {
  id: string;
  label: string;
  language: VoiceLanguage;
  gender: VoiceGender;
  tone: VoiceTone;
  speed: number;
  scriptText: string;
  audioUrl?: string;
  durationSec: number;
  source: 'server-tts' | 'elevenlabs' | 'browser-preview';
  createdAt: string;
}

export interface GenerationJobRecord {
  id: string;
  kind:
    | 'graphic-design'
    | 'reference-design'
    | 'text-to-video'
    | 'image-to-video'
    | 'script-to-video'
    | 'story'
    | 'image'
    | 'voice'
    | 'avatar'
    | 'reel'
    | 'caption'
    | 'kinetic'
    | 'audio'
    | 'motion-graphics'
    | 'export';
  title: string;
  model: string;
  status: 'queued' | 'processing' | 'demo-ready' | 'completed' | 'needs-provider';
  isDemo: boolean;
  aspectRatio: AspectRatioOption;
  durationSec: number;
  createdAt: string;
  outputUrl?: string;
  outputMime?: string;
  note?: string;
}

export interface StudioProject {
  id: string;
  name: string;
  category: string;
  aspectRatio: AspectRatioOption;
  durationSec: number;
  thumbnailUrl?: string;
  mood: VisualMoodOption;
  scenes: ScriptScene[];
  subtitles: SubtitleCue[];
  overlays: EditorOverlay[];
  musicTrack: string;
  musicVolumePct: number;
  voiceLanguage: VoiceLanguage;
  voiceGender: VoiceGender;
  voiceSpeed: number;
  voiceAudioUrl?: string;
  exportUrl?: string;
  studioTool?: StudioSectionId;
  toolPayload?: Record<string, unknown>;
  updatedAt: string;
  createdAt: string;
}

export interface MediaAssetItem {
  id: string;
  name: string;
  kind: 'image' | 'video' | 'audio';
  mimeType: string;
  sizeBytes: number;
  url: string;
  createdAt: string;
  isStarter?: boolean;
}

export type ProviderConnectionState =
  | 'server-ready'
  | 'not-configured'
  | 'demo-only'
  | 'endpoint-configured';

export interface AiProviderConfig {
  id: 'anthropic-claude' | 'google-veo' | 'kling-ai' | 'openai' | 'elevenlabs' | 'custom-service';
  name: string;
  vendor: string;
  category: string;
  capabilities: string[];
  endpointPlaceholder: string;
  customEndpoint: string;
  defaultModel: string;
  serverStatusKey: 'claude' | 'gemini' | 'elevenlabs' | 'external';
  mode: 'server-proxy' | 'connector-config' | 'demo-fallback';
  timeoutSec: number;
  maxResolution: string;
  notes: string;
}

export interface AdminSupportConfig {
  adminName: string;
  adminEmail: string;
  whatsappNumber: string;
  supportHours: string;
  footerNotice: string;
}

export interface WorkspacePreferences {
  defaultAspectRatio: AspectRatioOption;
  defaultExportFps: 24 | 30 | 60;
  defaultQuality: VideoQualityOption;
  allowDemoFallback: boolean;
  experienceMode?: ExperienceMode;
  freeWatermarkEnabled?: boolean;
}

export interface ServerIntegrationSnapshot {
  claudeConfigured?: boolean;
  geminiConfigured: boolean;
  elevenlabsConfigured: boolean;
  instagramConnected: boolean;
  whatsappConnected: boolean;
  githubConnected: boolean;
  ffmpegAvailable: boolean;
}
