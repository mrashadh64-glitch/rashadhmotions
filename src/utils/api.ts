import type {
  AccentId,
  CaptionPack,
  PhotoKey,
  ReelSlide,
  SpeechEngineId,
  StoryboardScene,
  VoiceId,
} from '../types/studio';

async function postJson<T>(url: string, payload: Record<string, unknown>): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // Fall through to HTTP status text
  }
  if (!res.ok) {
    const errMsg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed (${res.status})`;
    throw new Error(errMsg);
  }
  return data as T;
}

export interface SynthesizeSpeechResponse {
  audioBase64: string;
  mimeType: string;
  durationSec: number;
  model: string;
  voice: VoiceId;
}

export function synthesizeSpeech(params: {
  text: string;
  voice: VoiceId;
  accent: AccentId;
  direction: string;
  engine: SpeechEngineId;
  language?: 'tamil' | 'english';
}): Promise<SynthesizeSpeechResponse> {
  return postJson<SynthesizeSpeechResponse>('/api/tts', params);
}

export interface GeneratedStoryReelResponse {
  title: string;
  watermark: string;
  ctaWord: string;
  slides: Array<Omit<ReelSlide, 'photoKey'> & { photoKey: Exclude<PhotoKey, 'custom'> }>;
  captions: Omit<CaptionPack, 'ctaWord'>;
}

export function generateStoryReel(params: {
  topic: string;
  hookFormula: string;
  accent: AccentId;
  deliveryStyle: string;
  brandWatermark: string;
}): Promise<GeneratedStoryReelResponse> {
  return postJson<GeneratedStoryReelResponse>('/api/generate-story-reel', params);
}

export function regenerateCaptionsApi(params: {
  title: string;
  summary: string;
  ctaWord: string;
}): Promise<Omit<CaptionPack, 'ctaWord'>> {
  return postJson<Omit<CaptionPack, 'ctaWord'>>('/api/captions', params);
}

export interface AdaptedScriptResponse {
  title: string;
  directorNote: string;
  formatLabel: string;
  ctaWord: string;
  scenes: StoryboardScene[];
}

export function adaptScriptApi(params: {
  rawScript: string;
  deliveryTone: string;
  languageMix: string;
  targetSeconds: number;
}): Promise<AdaptedScriptResponse> {
  return postJson<AdaptedScriptResponse>('/api/adapt-script', params);
}
