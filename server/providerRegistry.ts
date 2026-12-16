import Anthropic from '@anthropic-ai/sdk';
import { execFileSync } from 'node:child_process';
import type { GoogleGenAI } from '@google/genai';
import { recordSecurityEvent } from './securityMiddleware.ts';

export type ProviderId =
  | 'anthropic_claude'
  | 'gemini_text_vision'
  | 'gemini_image_svg'
  | 'gemini_omni_video'
  | 'gemini_lyria_music'
  | 'gemini_tts'
  | 'gemini_transcribe'
  | 'gemini_decisions'
  | 'gemini_live'
  | 'elevenlabs_tts'
  | 'ffmpeg_encoder'
  | 'payhere_gateway'
  | 'stripe_gateway';

export type ProviderHealthStatus = 'idle' | 'healthy' | 'degraded' | 'offline' | 'disabled';

export interface ProviderRecord {
  id: ProviderId;
  name: string;
  vendor: string;
  model: string;
  category: 'llm-vision' | 'image-svg' | 'video' | 'music' | 'voice-tts' | 'transcribe' | 'live' | 'media-bin' | 'payments';
  enabled: boolean;
  timeoutMs: number;
  fallbackId: ProviderId | null;
  estimatedUnitCostUsd: number;
  totalRequests: number;
  successCount: number;
  errorCount: number;
  consecutiveFailures: number;
  avgLatencyMs: number;
  lastStatus: ProviderHealthStatus;
  lastError: string | null;
  lastCheckedAtMs: number;
  lastUsedAtMs: number;
  estimatedCostUsd: number;
}

const INITIAL_PROVIDERS: Omit<
  ProviderRecord,
  | 'totalRequests'
  | 'successCount'
  | 'errorCount'
  | 'consecutiveFailures'
  | 'avgLatencyMs'
  | 'lastStatus'
  | 'lastError'
  | 'lastCheckedAtMs'
  | 'lastUsedAtMs'
  | 'estimatedCostUsd'
>[] = [
  {
    id: 'anthropic_claude',
    name: 'Anthropic Claude Central Intelligence',
    vendor: 'Anthropic',
    model: 'claude-sonnet-4-20250514',
    category: 'llm-vision',
    enabled: true,
    timeoutMs: 90_000,
    fallbackId: 'gemini_text_vision',
    estimatedUnitCostUsd: 0.006,
  },
  {
    id: 'gemini_text_vision',
    name: 'Gemini Story, Chat & OCR Vision',
    vendor: 'Google GenAI',
    model: 'gemini-4-hydrogen',
    category: 'llm-vision',
    enabled: true,
    timeoutMs: 60_000,
    fallbackId: 'anthropic_claude',
    estimatedUnitCostUsd: 0.002,
  },
  {
    id: 'gemini_image_svg',
    name: 'Nano Banana 3 Image & SVG Layers',
    vendor: 'Google GenAI',
    model: 'gemini-nano-banana-3',
    category: 'image-svg',
    enabled: true,
    timeoutMs: 180_000,
    fallbackId: null,
    estimatedUnitCostUsd: 0.03,
  },
  {
    id: 'gemini_omni_video',
    name: 'Omni Flash Video Generator',
    vendor: 'Google GenAI',
    model: 'gemini-omni-1.2-flash',
    category: 'video',
    enabled: true,
    timeoutMs: 240_000,
    fallbackId: null,
    estimatedUnitCostUsd: 0.08,
  },
  {
    id: 'gemini_lyria_music',
    name: 'Lyria 3 Music Score Synthesizer',
    vendor: 'Google GenAI',
    model: 'lyria-3-clip-preview',
    category: 'music',
    enabled: true,
    timeoutMs: 90_000,
    fallbackId: null,
    estimatedUnitCostUsd: 0.025,
  },
  {
    id: 'gemini_tts',
    name: 'Gemini Studio Expressive TTS',
    vendor: 'Google GenAI',
    model: 'gemini-3.8-flash-tts',
    category: 'voice-tts',
    enabled: true,
    timeoutMs: 45_000,
    fallbackId: 'elevenlabs_tts',
    estimatedUnitCostUsd: 0.005,
  },
  {
    id: 'gemini_transcribe',
    name: 'Gemini Audio Transcription',
    vendor: 'Google GenAI',
    model: 'gemini-3.5-transcribe',
    category: 'transcribe',
    enabled: true,
    timeoutMs: 90_000,
    fallbackId: null,
    estimatedUnitCostUsd: 0.004,
  },
  {
    id: 'gemini_decisions',
    name: 'Gemini Script Rubric Decisions',
    vendor: 'Google GenAI',
    model: 'gemini-decision-1',
    category: 'llm-vision',
    enabled: true,
    timeoutMs: 30_000,
    fallbackId: 'gemini_text_vision',
    estimatedUnitCostUsd: 0.002,
  },
  {
    id: 'gemini_live',
    name: 'Gemini 4 Live & Genie Token Bridge',
    vendor: 'Google GenAI',
    model: 'gemini-4-live',
    category: 'live',
    enabled: true,
    timeoutMs: 30_000,
    fallbackId: null,
    estimatedUnitCostUsd: 0.01,
  },
  {
    id: 'elevenlabs_tts',
    name: 'ElevenLabs Multilingual Voice Proxy',
    vendor: 'ElevenLabs',
    model: 'eleven_multilingual_v2',
    category: 'voice-tts',
    enabled: true,
    timeoutMs: 45_000,
    fallbackId: 'gemini_tts',
    estimatedUnitCostUsd: 0.015,
  },
  {
    id: 'ffmpeg_encoder',
    name: 'Server FFmpeg H.264 MP4 Encoder',
    vendor: 'Local Binary',
    model: 'libx264 / aac',
    category: 'media-bin',
    enabled: true,
    timeoutMs: 120_000,
    fallbackId: null,
    estimatedUnitCostUsd: 0,
  },
  {
    id: 'payhere_gateway',
    name: 'PayHere Sri Lanka Gateway',
    vendor: 'PayHere',
    model: 'payhere-checkout-md5',
    category: 'payments',
    enabled: true,
    timeoutMs: 15_000,
    fallbackId: null,
    estimatedUnitCostUsd: 0,
  },
  {
    id: 'stripe_gateway',
    name: 'Stripe Card Webhook Gateway',
    vendor: 'Stripe',
    model: 'stripe-hmac-v1',
    category: 'payments',
    enabled: true,
    timeoutMs: 15_000,
    fallbackId: null,
    estimatedUnitCostUsd: 0,
  },
];

const globalRegStore = globalThis as typeof globalThis & {
  __techmanProviderRegistry?: Map<ProviderId, ProviderRecord>;
};

function createInitialRegistry(): Map<ProviderId, ProviderRecord> {
  const map = new Map<ProviderId, ProviderRecord>();
  for (const item of INITIAL_PROVIDERS) {
    map.set(item.id, {
      ...item,
      totalRequests: 0,
      successCount: 0,
      errorCount: 0,
      consecutiveFailures: 0,
      avgLatencyMs: 0,
      lastStatus: 'idle',
      lastError: null,
      lastCheckedAtMs: 0,
      lastUsedAtMs: 0,
      estimatedCostUsd: 0,
    });
  }
  return map;
}

const registry = (globalRegStore.__techmanProviderRegistry ??= createInitialRegistry());

let cachedFfmpegInstalled: boolean | null = null;
function hasFfmpegInstalled(): boolean {
  if (cachedFfmpegInstalled !== null) return cachedFfmpegInstalled;
  for (const bin of ['/usr/bin/ffmpeg', '/usr/local/bin/ffmpeg', 'ffmpeg']) {
    try {
      execFileSync(bin, ['-version'], { stdio: 'ignore', timeout: 2500 });
      cachedFfmpegInstalled = true;
      return true;
    } catch {
      // try next
    }
  }
  cachedFfmpegInstalled = false;
  return false;
}

export function isProviderConfigured(id: ProviderId): boolean {
  if (id === 'anthropic_claude') {
    return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
  }
  if (id.startsWith('gemini_')) {
    return Boolean(process.env.GEMINI_API_KEY?.trim());
  }
  if (id === 'elevenlabs_tts') {
    return Boolean(process.env.ELEVENLABS_API_KEY?.trim());
  }
  if (id === 'ffmpeg_encoder') {
    return hasFfmpegInstalled();
  }
  if (id === 'payhere_gateway') {
    return Boolean(process.env.PAYHERE_MERCHANT_ID?.trim() && process.env.PAYHERE_MERCHANT_SECRET?.trim());
  }
  if (id === 'stripe_gateway') {
    return Boolean(process.env.STRIPE_SECRET_KEY?.trim());
  }
  return false;
}

export function isProviderEnabled(id: ProviderId): boolean {
  const rec = registry.get(id);
  return Boolean(rec?.enabled);
}

export function getProviderRecord(id: ProviderId): (ProviderRecord & { configured: boolean }) | null {
  const rec = registry.get(id);
  if (!rec) return null;
  return { ...rec, configured: isProviderConfigured(id) };
}

export function updateProviderModel(id: ProviderId, model: string): (ProviderRecord & { configured: boolean }) | null {
  const rec = registry.get(id);
  if (!rec) return null;
  const cleanModel = model.trim().slice(0, 120);
  if (!cleanModel) return { ...rec, configured: isProviderConfigured(id) };
  rec.model = cleanModel;
  return { ...rec, configured: isProviderConfigured(id) };
}

export function addProviderUsageCost(id: ProviderId, exactCostUsd: number): void {
  const rec = registry.get(id);
  if (!rec || !Number.isFinite(exactCostUsd) || exactCostUsd < 0) return;
  // Adjust difference from estimated unit cost when token-exact USD cost is available
  rec.estimatedCostUsd = Number(Math.max(0, rec.estimatedCostUsd - rec.estimatedUnitCostUsd + exactCostUsd).toFixed(6));
}

export function toggleProviderEnabled(
  id: ProviderId,
  enabled: boolean
): (ProviderRecord & { configured: boolean }) | null {
  const rec = registry.get(id);
  if (!rec) return null;
  rec.enabled = enabled;
  rec.lastStatus = enabled ? (rec.consecutiveFailures >= 3 ? 'degraded' : 'idle') : 'disabled';
  recordSecurityEvent(
    'info',
    'admin',
    `Admin ${enabled ? 'enabled' : 'disabled'} provider "${rec.name}"`,
    `/api/admin/providers/${id}/toggle`
  );
  return { ...rec, configured: isProviderConfigured(id) };
}

export async function trackProviderCall<T>(
  id: ProviderId,
  fn: () => Promise<T>,
  customTimeoutMs?: number
): Promise<T> {
  const rec = registry.get(id);
  if (rec && !rec.enabled) {
    throw Object.assign(new Error(`${rec.name} is currently disabled by administrator.`), {
      statusCode: 503,
    });
  }

  const timeoutMs = customTimeoutMs ?? rec?.timeoutMs ?? 60_000;
  const startedAt = Date.now();
  if (rec) {
    rec.totalRequests += 1;
    rec.lastUsedAtMs = startedAt;
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      fn(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`Provider request timed out after ${Math.round(timeoutMs / 1000)}s.`));
        }, timeoutMs);
      }),
    ]);

    const elapsed = Math.max(1, Date.now() - startedAt);
    if (rec) {
      rec.successCount += 1;
      rec.consecutiveFailures = 0;
      rec.lastError = null;
      rec.lastStatus = 'healthy';
      rec.avgLatencyMs =
        rec.avgLatencyMs === 0 ? elapsed : Math.round(rec.avgLatencyMs * 0.7 + elapsed * 0.3);
      rec.estimatedCostUsd = Number(
        (rec.estimatedCostUsd + rec.estimatedUnitCostUsd).toFixed(4)
      );
    }
    return result;
  } catch (err) {
    const elapsed = Math.max(1, Date.now() - startedAt);
    const rawMsg = err instanceof Error ? err.message : String(err);
    if (rec) {
      rec.errorCount += 1;
      rec.consecutiveFailures += 1;
      rec.lastError = rawMsg.slice(0, 180);
      rec.lastStatus = rec.consecutiveFailures >= 3 ? 'offline' : 'degraded';
      rec.avgLatencyMs =
        rec.avgLatencyMs === 0 ? elapsed : Math.round(rec.avgLatencyMs * 0.7 + elapsed * 0.3);
    }
    recordSecurityEvent(
      'warn',
      'error',
      `Provider ${id} call failed: ${rawMsg.slice(0, 140)}`,
      id
    );
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function runSafeProviderHealthCheck(
  id: ProviderId,
  ai?: GoogleGenAI
): Promise<ProviderRecord & { configured: boolean }> {
  const rec = registry.get(id);
  if (!rec) {
    throw new Error(`Unknown provider: ${id}`);
  }
  const configured = isProviderConfigured(id);
  rec.lastCheckedAtMs = Date.now();

  if (!rec.enabled) {
    rec.lastStatus = 'disabled';
    return { ...rec, configured };
  }

  if (!configured) {
    rec.lastStatus = 'offline';
    rec.lastError = 'Server environment secret not configured.';
    return { ...rec, configured };
  }

  const start = Date.now();
  try {
    if (id === 'anthropic_claude') {
      const apiKey = (process.env.ANTHROPIC_API_KEY || '').trim();
      const client = new Anthropic({ apiKey, maxRetries: 0, timeout: 10_000 });
      await client.models.list({ limit: 1 });
      rec.lastStatus = 'healthy';
      rec.lastError = null;
      rec.consecutiveFailures = 0;
    } else if (id.startsWith('gemini_') && ai) {
      // Lightweight metadata fetch — avoids billing generation tokens
      await ai.models.get({ model: rec.model.replace(/^models\//, '') }).catch(async () => {
        const pager = await ai.models.list({ config: { pageSize: 1 } });
        return pager;
      });
      rec.lastStatus = 'healthy';
      rec.lastError = null;
      rec.consecutiveFailures = 0;
    } else if (id === 'elevenlabs_tts') {
      const apiKey = (process.env.ELEVENLABS_API_KEY || '').trim();
      const resp = await fetch('https://api.elevenlabs.io/v1/user', {
        headers: { 'xi-api-key': apiKey, Accept: 'application/json' },
        signal: AbortSignal.timeout(8000),
      });
      if (!resp.ok) throw new Error(`ElevenLabs HTTP ${resp.status}`);
      rec.lastStatus = 'healthy';
      rec.lastError = null;
      rec.consecutiveFailures = 0;
    } else if (id === 'ffmpeg_encoder') {
      if (!hasFfmpegInstalled()) throw new Error('FFmpeg binary not found on PATH');
      rec.lastStatus = 'healthy';
      rec.lastError = null;
    } else {
      // PayHere / Stripe: credentials validated via env without initiating transactions
      rec.lastStatus = 'healthy';
      rec.lastError = null;
    }
    rec.avgLatencyMs = Math.max(1, Date.now() - start);
  } catch (err) {
    rec.lastStatus = 'degraded';
    rec.lastError = (err instanceof Error ? err.message : 'Health probe failed').slice(0, 180);
  }

  return { ...rec, configured };
}

export function getProvidersSnapshot() {
  return Array.from(registry.values()).map((rec) => ({
    ...rec,
    configured: isProviderConfigured(rec.id),
  }));
}

export function getPublicProvidersSummary() {
  return Array.from(registry.values()).map((rec) => ({
    id: rec.id,
    name: rec.name,
    vendor: rec.vendor,
    model: rec.model,
    category: rec.category,
    enabled: rec.enabled,
    configured: isProviderConfigured(rec.id),
    lastStatus: rec.lastStatus,
  }));
}
