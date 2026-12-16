import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { createServer as createHttpServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import { createAiManagerRouter } from './server/aiManagerRoutes.ts';
import { createAiStudioRouter } from './server/aiStudioRoutes.ts';
import { createClaudeRouter } from './server/claudeRoutes.ts';
import { createGithubRouter } from './server/githubRoutes.ts';
import { createIntegrationsRouter } from './server/integrationsRoutes.ts';
import { attachLiveWebSocketBridge } from './server/liveBridge.ts';
import { createMp4ExportRouter } from './server/mp4ExportRoute.ts';
import { createPaymentsRouter } from './server/paymentsRoutes.ts';
import {
  getProvidersSnapshot,
  getPublicProvidersSummary,
  runSafeProviderHealthCheck,
  toggleProviderEnabled,
  trackProviderCall,
  type ProviderId,
} from './server/providerRegistry.ts';
import {
  createRateLimiter,
  getSecurityOverviewSnapshot,
  recordSecurityEvent,
  requireSuperAdminMiddleware,
  securityHeadersMiddleware,
  trackApiRequestCounter,
} from './server/securityMiddleware.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_VOICES = new Set(['Puck', 'Kore', 'Zephyr', 'Fenrir', 'Charon']);
const ALLOWED_PHOTO_KEYS = [
  'startup-desk',
  'cloud-kitchen',
  'cafe-pos',
  'd2c-packaging',
  'creator-rig',
  'growth-profit',
] as const;

const ACCENT_DIRECTIONS: Record<string, string> = {
  chennai:
    'Authentic Indian Tamil speaker from Tamil Nadu (natural Chennai colloquial cadence, crisp dental and retroflex consonants, natural Tanglish flow for English loanwords).',
  south_warm:
    'Warm, friendly South Indian Tamil conversational narrator with smooth melodic intonation and approachable neighborhood brand tone.',
  broadcast:
    'Polished Tamil Nadu commercial broadcast voiceover artist with crisp studio diction, controlled projection, and punchy ad timing.',
};

const ENGLISH_ACCENT_DIRECTIONS: Record<string, string> = {
  chennai:
    'Crisp modern English short-form video creator narrator with energetic cadence, clean articulation, and natural conversational punch.',
  south_warm:
    'Warm, trustworthy conversational English storyteller with smooth pacing and engaging social-video presence.',
  broadcast:
    'Polished studio commercial English broadcast voiceover artist with authoritative clarity and tight reel pacing.',
};

// Shared module-scope Gemini clients with telemetry header
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta client required for speechMetadata and speechConfig
const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

function hasApiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

function formatApiError(err: unknown): { status: number; message: string } {
  const customStatus = (err as { statusCode?: number })?.statusCode;
  if (customStatus === 503 && err instanceof Error) {
    return { status: 503, message: err.message };
  }
  const raw = err instanceof Error ? err.message : String(err);
  const statusMatch = raw.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
  const parsedStatus = statusMatch ? Number(statusMatch[1]) : 500;

  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || parsedStatus === 401 || parsedStatus === 403) {
    return {
      status: parsedStatus === 500 ? 403 : parsedStatus,
      message: 'Gemini API key was rejected. Please verify the key configured in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || parsedStatus === 429) {
    return {
      status: 429,
      message: 'Gemini API rate limit reached. Please wait a moment and try again, or review quota in Settings > Secrets.',
    };
  }
  if (raw.includes('NOT_FOUND') || parsedStatus === 404) {
    return {
      status: 404,
      message: `Requested Gemini model was unavailable: ${raw.slice(0, 180)}`,
    };
  }
  return {
    status: parsedStatus >= 400 && parsedStatus < 600 ? parsedStatus : 500,
    message: raw.length > 260 ? `${raw.slice(0, 260)}...` : raw || 'Upstream Gemini request failed.',
  };
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const retryable = /\b(429|500|502|503|504)\b/.test(msg) || /UNAVAILABLE|DEADLINE_EXCEEDED/i.test(msg);
      if (!retryable || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 450 * Math.pow(2, attempt - 1)));
    }
  }
  throw lastError;
}

function isRiffWav(buf: Buffer): boolean {
  return buf.length >= 44 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WAVE';
}

function wrapPcmAsWav(pcm: Buffer, sampleRate = 24000, channels = 1, bitsPerSample = 16): Buffer {
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

function measureWavDurationSec(wav: Buffer): number {
  if (wav.length < 44) return 0;
  const byteRate = wav.readUInt32LE(28) || 48000;
  const dataSize = wav.length - 44;
  return Number(Math.max(0.1, dataSize / byteRate).toFixed(2));
}

function parseJsonResponse<T>(text: string | undefined): T {
  const cleaned = (text ?? '').trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '');
  if (!cleaned) {
    throw new Error('Gemini returned an empty response.');
  }
  return JSON.parse(cleaned) as T;
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(securityHeadersMiddleware);

const apiGlobalLimiter = createRateLimiter({
  name: 'api-general',
  maxRequests: 240,
  windowMs: 60_000,
});
const paymentsAndAuthLimiter = createRateLimiter({
  name: 'payments-auth',
  maxRequests: 40,
  windowMs: 60_000,
});
const aiGenerationLimiter = createRateLimiter({
  name: 'ai-generation',
  maxRequests: 35,
  windowMs: 60_000,
});

app.use('/api', (_req, _res, next) => {
  trackApiRequestCounter();
  next();
}, apiGlobalLimiter);

app.use('/api/payments', paymentsAndAuthLimiter);
app.use('/api/auth', paymentsAndAuthLimiter);
app.use('/api/admin', paymentsAndAuthLimiter);
app.use('/api/ai-manager', paymentsAndAuthLimiter);
app.use('/api/claude/admin', paymentsAndAuthLimiter);
app.use(
  [
    '/api/chat',
    '/api/layers/generate',
    '/api/video/generate',
    '/api/music/generate',
    '/api/transcribe',
    '/api/analyze-doc',
    '/api/decide',
    '/api/genie/token',
    '/api/reconstruct-design',
    '/api/tts',
    '/api/generate-story-reel',
    '/api/captions',
    '/api/adapt-script',
    '/api/director-plan',
    '/api/claude/assist',
    '/api/claude/analyze-design',
    '/api/claude/analyze-media',
    '/api/claude/execute-action',
  ],
  aiGenerationLimiter
);

app.use(
  express.json({
    limit: '30mb',
    verify: (req, _res, buf) => {
      (req as Request & { rawBody?: Buffer }).rawBody = buf;
    },
  })
);
app.use(createGithubRouter());
app.use(createIntegrationsRouter());
app.use(createMp4ExportRouter());
app.use(createPaymentsRouter());
app.use(createAiManagerRouter({ ai, hasApiKey }));
app.use(createClaudeRouter());
app.use('/api', createAiStudioRouter({ ai, hasApiKey, formatApiError }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    ttsModels: {
      standard: 'gemini-3.8-flash-lite-tts',
      expressive: 'gemini-3.8-flash-tts',
    },
    textModel: 'gemini-4-hydrogen',
  });
});

app.get('/api/providers/public', (_req: Request, res: Response) => {
  res.json({ providers: getPublicProvidersSummary() });
});

app.get('/api/admin/security-overview', requireSuperAdminMiddleware, (_req: Request, res: Response) => {
  res.json(getSecurityOverviewSnapshot());
});

app.get('/api/admin/providers', requireSuperAdminMiddleware, (_req: Request, res: Response) => {
  res.json({ providers: getProvidersSnapshot() });
});

app.post('/api/admin/providers/:id/toggle', requireSuperAdminMiddleware, (req: Request, res: Response) => {
  const providerId = String(req.params.id || '').trim() as ProviderId;
  const enabled = Boolean((req.body as { enabled?: unknown })?.enabled);
  const updated = toggleProviderEnabled(providerId, enabled);
  if (!updated) {
    res.status(404).json({ error: 'Unknown provider identifier.' });
    return;
  }
  res.json({ provider: updated });
});

app.post('/api/admin/providers/:id/health-check', requireSuperAdminMiddleware, async (req: Request, res: Response) => {
  const providerId = String(req.params.id || '').trim() as ProviderId;
  try {
    const result = await runSafeProviderHealthCheck(providerId, ai);
    res.json({ provider: result });
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : 'Unknown provider identifier.' });
  }
});

app.post('/api/tts', async (req: Request, res: Response) => {
  if (!hasApiKey()) {
    res.status(503).json({
      error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  const body = req.body as {
    text?: unknown;
    voice?: unknown;
    accent?: unknown;
    direction?: unknown;
    engine?: unknown;
    language?: unknown;
  };

  const text = typeof body.text === 'string' ? body.text.trim() : '';
  const voice = typeof body.voice === 'string' ? body.voice.trim() : 'Puck';
  const accent = typeof body.accent === 'string' ? body.accent.trim() : 'chennai';
  const direction = typeof body.direction === 'string' ? body.direction.trim() : '';
  const engine = body.engine === 'standard' ? 'standard' : 'expressive';
  const language = body.language === 'english' ? 'english' : 'tamil';

  if (!text) {
    res.status(400).json({ error: 'Please enter voiceover script text before generating audio.' });
    return;
  }
  if (text.length > 5000) {
    res.status(400).json({ error: 'Voiceover text must be 5,000 characters or fewer per take.' });
    return;
  }
  if (!ALLOWED_VOICES.has(voice)) {
    res.status(400).json({ error: 'Unsupported voice talent selected.' });
    return;
  }

  const model = engine === 'standard' ? 'gemini-3.8-flash-lite-tts' : 'gemini-3.8-flash-tts';
  const directionMap = language === 'english' ? ENGLISH_ACCENT_DIRECTIONS : ACCENT_DIRECTIONS;
  const accentPrompt = directionMap[accent] ?? directionMap.chennai;
  const combinedStyle = [accentPrompt, direction].filter(Boolean).join(' ');

  try {
    const response = await trackProviderCall('gemini_tts', () =>
      withRetry(() =>
        ttsAi.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text,
                  speechMetadata: {
                    style: combinedStyle,
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: voice },
              },
            },
          },
        })
      )
    );

    const part = response.candidates?.[0]?.content?.parts?.find((p) => Boolean(p.inlineData?.data));
    const base64Audio = part?.inlineData?.data;
    if (!base64Audio) {
      res.status(502).json({ error: 'Gemini TTS completed without returning audio bytes. Try shortening or simplifying the text.' });
      return;
    }

    const rawBytes = Buffer.from(base64Audio, 'base64');
    // Gemini 3.8 unary TTS returns a complete RIFF WAV; wrap only if headerless PCM arrives
    const wavBytes = isRiffWav(rawBytes) ? rawBytes : wrapPcmAsWav(rawBytes, 24000, 1, 16);
    const durationSec = measureWavDurationSec(wavBytes);

    res.json({
      audioBase64: wavBytes.toString('base64'),
      mimeType: 'audio/wav',
      durationSec,
      model,
      voice,
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/generate-story-reel', async (req: Request, res: Response) => {
  if (!hasApiKey()) {
    res.status(503).json({
      error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  const body = req.body as {
    topic?: unknown;
    hookFormula?: unknown;
    accent?: unknown;
    deliveryStyle?: unknown;
    brandWatermark?: unknown;
  };

  const topic = typeof body.topic === 'string' ? body.topic.trim() : '';
  const hookFormula = typeof body.hookFormula === 'string' ? body.hookFormula.trim() : 'Curiosity Story Hook (0-3s Stop)';
  const accent = typeof body.accent === 'string' ? body.accent.trim() : 'chennai';
  const deliveryStyle = typeof body.deliveryStyle === 'string' ? body.deliveryStyle.trim() : 'Energetic Reels Promo';
  const brandWatermark = typeof body.brandWatermark === 'string' ? body.brandWatermark.trim() : 'TECHMAN BUSINESS';

  if (!topic || topic.length < 3) {
    res.status(400).json({ error: 'Please describe a video topic or story idea (at least 3 characters).' });
    return;
  }
  if (topic.length > 500) {
    res.status(400).json({ error: 'Topic must be 500 characters or fewer.' });
    return;
  }

  try {
    const response = await trackProviderCall('gemini_text_vision', () =>
      withRetry(() =>
        ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Create a high-retention 7-slide vertical Instagram Reel script in natural Indian Tamil + Tanglish for this topic: "${topic}".
Hook formula: "${hookFormula}".
Delivery style: "${deliveryStyle}".
Accent context: "${ACCENT_DIRECTIONS[accent] ?? ACCENT_DIRECTIONS.chennai}".
Brand watermark suggestion: "${brandWatermark}".

Rules:
- Slide 1 badge is a punchy 2-3 word hook tag (e.g. "2026 STORY HOOK"), Slides 2-6 badges are "01", "02", "03", "04", "05", Slide 7 badge is "DM ROADMAP" or "TAKE ACTION".
- Keep each "headline" punchy (2-6 words, Tamil or Tanglish).
- Keep each "statTag" crisp (1-3 uppercase tokens like "₹15K START", "3X GROWTH", "ZERO RISK").
- Keep each "subtitle" scannable on mobile (6-13 words in crisp Tamil + English keywords).
- Write each "voiceover" strictly in phonetic Indian Tamil Unicode script so Tamil TTS pronounces English business words accurately and naturally (e.g. கிளவுட் கிச்சன், பில்லிங், ஐடியா).
- Keep durations around 4.5s for beats 1-6 and 4.0s for beat 7 (~31s total).
- Choose photoKey strictly from: ${ALLOWED_PHOTO_KEYS.join(', ')}.
- Pick a single uppercase English comment CTA trigger word (e.g. "IDEA", "GUIDE", "SCALE", "START").
- Generate 3 Instagram caption variants ("hookCta", "shortReel", "tamilStory"), a "pinnedComment", and 10-12 space-separated relevant "#Hashtags".`,
        config: {
          systemInstruction:
            'You are a senior Tamil Nadu Instagram Reels strategist and voiceover copywriter. Produce authentic, punchy, commercial Tamil/Tanglish storytelling scripts with crisp mobile pacing.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            required: ['title', 'watermark', 'ctaWord', 'slides', 'captions'],
            properties: {
              title: { type: Type.STRING },
              watermark: { type: Type.STRING },
              ctaWord: { type: Type.STRING },
              slides: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  required: ['badge', 'durationSec', 'headline', 'statTag', 'photoKey', 'subtitle', 'voiceover'],
                  properties: {
                    badge: { type: Type.STRING },
                    durationSec: { type: Type.NUMBER },
                    headline: { type: Type.STRING },
                    statTag: { type: Type.STRING },
                    photoKey: { type: Type.STRING },
                    subtitle: { type: Type.STRING },
                    voiceover: { type: Type.STRING },
                  },
                },
              },
              captions: {
                type: Type.OBJECT,
                required: ['hookCta', 'shortReel', 'tamilStory', 'pinnedComment', 'hashtags'],
                properties: {
                  hookCta: { type: Type.STRING },
                  shortReel: { type: Type.STRING },
                  tamilStory: { type: Type.STRING },
                  pinnedComment: { type: Type.STRING },
                  hashtags: { type: Type.STRING },
                },
              },
            },
          },
        },
      })
      )
    );

    const parsed = parseJsonResponse<{
      title: string;
      watermark: string;
      ctaWord: string;
      slides: Array<{
        badge: string;
        durationSec: number;
        headline: string;
        statTag: string;
        photoKey: string;
        subtitle: string;
        voiceover: string;
      }>;
      captions: {
        hookCta: string;
        shortReel: string;
        tamilStory: string;
        pinnedComment: string;
        hashtags: string;
      };
    }>(response.text);

    if (!Array.isArray(parsed.slides) || parsed.slides.length === 0) {
      res.status(502).json({ error: 'Generated reel script had no slides. Please try again.' });
      return;
    }

    const validPhotoSet = new Set<string>(ALLOWED_PHOTO_KEYS);
    let cursor = 0;
    const normalizedSlides = parsed.slides.slice(0, 8).map((slide, index) => {
      const durationSec = Math.max(2.5, Math.min(8, Number(slide.durationSec) || 4.5));
      const startSec = Number(cursor.toFixed(1));
      cursor += durationSec;
      const photoKey = validPhotoSet.has(slide.photoKey)
        ? slide.photoKey
        : ALLOWED_PHOTO_KEYS[index % ALLOWED_PHOTO_KEYS.length];
      return {
        id: `slide-${Date.now()}-${index}`,
        badge: String(slide.badge || String(index).padStart(2, '0')).slice(0, 24),
        startSec,
        durationSec,
        headline: String(slide.headline || '').trim(),
        statTag: String(slide.statTag || '').trim().toUpperCase().slice(0, 22),
        photoKey,
        subtitle: String(slide.subtitle || '').trim(),
        voiceover: String(slide.voiceover || '').trim(),
      };
    });

    res.json({
      title: String(parsed.title || topic).trim(),
      watermark: String(parsed.watermark || brandWatermark).trim().toUpperCase().slice(0, 28),
      ctaWord: String(parsed.ctaWord || 'IDEA').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16) || 'IDEA',
      slides: normalizedSlides,
      captions: {
        hookCta: String(parsed.captions?.hookCta || '').trim(),
        shortReel: String(parsed.captions?.shortReel || '').trim(),
        tamilStory: String(parsed.captions?.tamilStory || '').trim(),
        pinnedComment: String(parsed.captions?.pinnedComment || '').trim(),
        hashtags: String(parsed.captions?.hashtags || '').trim(),
      },
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/captions', async (req: Request, res: Response) => {
  if (!hasApiKey()) {
    res.status(503).json({
      error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  const body = req.body as {
    title?: unknown;
    summary?: unknown;
    ctaWord?: unknown;
  };

  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const summary = typeof body.summary === 'string' ? body.summary.trim() : '';
  const ctaWord = typeof body.ctaWord === 'string' ? body.ctaWord.trim().toUpperCase() : 'IDEA';

  if (!title && !summary) {
    res.status(400).json({ error: 'Provide a reel title or script lines to generate Instagram captions.' });
    return;
  }

  try {
    const response = await trackProviderCall('gemini_text_vision', () =>
      withRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Write fresh, high-engagement Instagram Reels copy in authentic Tamil & Tanglish for:
Title: "${title}"
Key script lines:
${summary.slice(0, 2200)}
DM Comment CTA keyword: "${ctaWord || 'IDEA'}"

Return:
- hookCta: Scroll-stopping opening line + numbered bullet recap + DM CTA mentioning "${ctaWord || 'IDEA'}".
- shortReel: Punchy 2-3 line short Instagram reel caption with CTA "${ctaWord || 'IDEA'}".
- tamilStory: Warm conversational mini-story version primarily in natural Tamil encouraging saves & shares.
- pinnedComment: Ready-to-pin first comment prompting viewers to reply "${ctaWord || 'IDEA'}".
- hashtags: 12 space-separated targeted Tamil + niche English hashtags.`,
          config: {
            systemInstruction: 'You write authentic, non-spammy Tamil and Tanglish Instagram Reels captions optimized for saves, shares, and comment triggers.',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              required: ['hookCta', 'shortReel', 'tamilStory', 'pinnedComment', 'hashtags'],
              properties: {
                hookCta: { type: Type.STRING },
                shortReel: { type: Type.STRING },
                tamilStory: { type: Type.STRING },
                pinnedComment: { type: Type.STRING },
                hashtags: { type: Type.STRING },
              },
            },
          },
        })
      )
    );

    const parsed = parseJsonResponse<{
      hookCta: string;
      shortReel: string;
      tamilStory: string;
      pinnedComment: string;
      hashtags: string;
    }>(response.text);

    res.json(parsed);
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/adapt-script', async (req: Request, res: Response) => {
  if (!hasApiKey()) {
    res.status(503).json({
      error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  const body = req.body as {
    rawScript?: unknown;
    deliveryTone?: unknown;
    languageMix?: unknown;
    targetSeconds?: unknown;
  };

  const rawScript = typeof body.rawScript === 'string' ? body.rawScript.trim() : '';
  const deliveryTone = typeof body.deliveryTone === 'string' ? body.deliveryTone.trim() : 'Energetic Reels Promo';
  const languageMix = typeof body.languageMix === 'string' ? body.languageMix.trim() : 'Indian Tamil Phonetic (தமிழ்)';
  const targetSeconds = Math.max(12, Math.min(90, Number(body.targetSeconds) || 30));

  if (!rawScript || rawScript.length < 8) {
    res.status(400).json({ error: 'Please paste promotional copy (at least 8 characters) to build a storyboard.' });
    return;
  }

  const desiredScenes = targetSeconds <= 18 ? 4 : targetSeconds <= 35 ? 6 : 8;

  try {
    const response = await trackProviderCall('gemini_text_vision', () =>
      withRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Restructure and time the following promotional script into ${desiredScenes} crisp voiceover scenes totaling approximately ${targetSeconds} seconds.

Script input:
"""
${rawScript.slice(0, 3000)}
"""

Delivery tone: ${deliveryTone}
Language mix: ${languageMix}

Rules:
- If language mix is Tamil Phonetic, write spoken voiceover in crisp Tamil Unicode including phonetic transliteration of English brand/tech nouns so TTS sounds authentic.
- If language mix is Tanglish, write natural Tamil-in-Latin mixed with clear English terms.
- If language mix is Pure Tamil, avoid unnecessary English loanwords.
- Give each scene a short label (e.g. "Hook", "Problem", "Feature 1", "Offer", "CTA"), integer durationSec summing close to ${targetSeconds}, a specific camera/editing visualCue, and a concise Indian Tamil vocalDirection cue.`,
          config: {
            systemInstruction: 'You are a Tamil commercial voiceover director creating studio-ready timed storyboard cue sheets.',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              required: ['title', 'directorNote', 'formatLabel', 'ctaWord', 'scenes'],
              properties: {
                title: { type: Type.STRING },
                directorNote: { type: Type.STRING },
                formatLabel: { type: Type.STRING },
                ctaWord: { type: Type.STRING },
                scenes: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    required: ['label', 'durationSec', 'text', 'visualCue', 'vocalDirection'],
                    properties: {
                      label: { type: Type.STRING },
                      durationSec: { type: Type.INTEGER },
                      text: { type: Type.STRING },
                      visualCue: { type: Type.STRING },
                      vocalDirection: { type: Type.STRING },
                    },
                  },
                },
              },
            },
          },
        })
      )
    );

    const parsed = parseJsonResponse<{
      title: string;
      directorNote: string;
      formatLabel: string;
      ctaWord: string;
      scenes: Array<{
        label: string;
        durationSec: number;
        text: string;
        visualCue: string;
        vocalDirection: string;
      }>;
    }>(response.text);

    if (!Array.isArray(parsed.scenes) || parsed.scenes.length === 0) {
      res.status(502).json({ error: 'Could not split the script into scenes. Add a bit more detail and try again.' });
      return;
    }

    res.json({
      title: String(parsed.title || 'Adapted Promo Script').trim(),
      directorNote: String(parsed.directorNote || '').trim(),
      formatLabel: String(parsed.formatLabel || 'Tamil / Tanglish Reel').trim(),
      ctaWord: String(parsed.ctaWord || 'INFO').trim().toUpperCase().slice(0, 16) || 'INFO',
      scenes: parsed.scenes.map((scene, idx) => ({
        id: `scene-${Date.now()}-${idx}`,
        label: String(scene.label || `Beat ${idx + 1}`).trim(),
        durationSec: Math.max(2, Math.min(20, Math.round(Number(scene.durationSec) || 5))),
        text: String(scene.text || '').trim(),
        visualCue: String(scene.visualCue || '').trim(),
        vocalDirection: String(scene.vocalDirection || '').trim(),
      })),
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/director-plan', async (req: Request, res: Response) => {
  if (!hasApiKey()) {
    res.status(503).json({
      error: 'Gemini API key is not configured on the server. Use Build Director JSON for instant structured offline output, or configure GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  const body = req.body as {
    courseLabel?: unknown;
    topic?: unknown;
    styleName?: unknown;
    referenceNote?: unknown;
    ctaKeyword?: unknown;
    contentSceneCount?: unknown;
    availableAssets?: unknown;
    voiceStartTimings?: unknown;
  };

  const courseLabel = typeof body.courseLabel === 'string' ? body.courseLabel.trim().slice(0, 60) : 'AI';
  const topic = typeof body.topic === 'string' ? body.topic.trim() : '';
  const styleName = typeof body.styleName === 'string' ? body.styleName.trim().slice(0, 60) : 'Dark + Lime';
  const referenceNote = typeof body.referenceNote === 'string' ? body.referenceNote.trim().slice(0, 220) : '';
  const ctaKeyword =
    typeof body.ctaKeyword === 'string'
      ? body.ctaKeyword.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16) || 'WEB'
      : 'WEB';
  const contentSceneCount = Math.max(3, Math.min(5, Math.round(Number(body.contentSceneCount) || 4)));
  const totalScenes = contentSceneCount + 2;

  const rawAssets = Array.isArray(body.availableAssets) ? body.availableAssets : [];
  const assetList = rawAssets
    .slice(0, 24)
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const rec = item as { name?: unknown; tag?: unknown };
      const name = typeof rec.name === 'string' ? rec.name.trim().slice(0, 80) : '';
      const tag = typeof rec.tag === 'string' ? rec.tag.trim().slice(0, 24) : 'photo';
      return name ? `${name} (${tag})` : null;
    })
    .filter((v): v is string => Boolean(v));

  const timings = Array.isArray(body.voiceStartTimings)
    ? body.voiceStartTimings.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n >= 0).slice(0, totalScenes)
    : [];

  if (!topic || topic.length < 3) {
    res.status(400).json({ error: 'Enter a reel topic (at least 3 characters) before drafting.' });
    return;
  }
  if (topic.length > 300) {
    res.status(400).json({ error: 'Topic must be 300 characters or fewer.' });
    return;
  }

  try {
    const response = await trackProviderCall('gemini_text_vision', () =>
      withRetry(() =>
        ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Direct a vertical 1080x1920 Tamil Instagram Reel JSON plan for TECHMAN COLLEGE.
Course area: ${courseLabel}
Topic: "${topic}"
Style preset: ${styleName}
Reference style note (style only, never copy logos or characters): ${referenceNote || 'Use clean consistent palette and typography only.'}
Required scenes: EXACTLY ${totalScenes} scenes in order — Scene 1 role "hook" (3 to 4 s), ${contentSceneCount} scenes with role "content" (4 to 5 s each), and final Scene ${totalScenes} role "cta" (4 to 5 s). Total length MUST be 24 to 35 seconds.
Comment CTA keyword: "${ctaKeyword}"
Available real assets: ${assetList.length > 0 ? assetList.join(', ') : 'NONE — leave asset_name empty string and fill requested_asset describing the real photo/clip Techman College should capture.'}
Optional voice-over line start timings (seconds): ${timings.length > 0 ? timings.join(', ') : 'Not provided — pace around 2.5 words per second.'}

Hard rules:
- Output Tamil script mixed with natural English technical terms left in English (Website, Reel, Prompt, POS, Client, Sensor, Layout, etc.).
- Scene 1 hook MUST combine line1 + line2 to strictly fewer than 8 words total, truthful and readable within 2 seconds. No clickbait.
- One idea per scene. Maximum 2 short lines (line1 and line2) per scene. Pick one exact word from line1 for highlight1 and one exact word from line2 for highlight2.
- NEVER use emojis anywhere.
- NEVER invent facts, prices, statistics, dates, testimonials, or guarantees like "go viral" or "get rich".
- For asset_name, ONLY pick an exact filename from Available real assets above, or return "" if none fits and explain the needed real photo/clip in requested_asset.
- voiceover_line must be one conversational Tamil + English sentence matching the scene (~2.5 words/second).
- Caption must include: hook_line containing the main keyword, numbered_points (${contentSceneCount} concise points without leading digits), comment_question (one engaging question), save_line (SAVE reminder), send_line (SEND reminder), and EXACTLY 5 hashtags starting with # (including #TechmanCollege).`,
        config: {
          systemInstruction:
            'You are the video director for a Tamil Instagram Reels app for Techman College (courses: AI, video editing, graphic design, web development, robotics, POS billing, freelancing). Return only valid JSON strictly following the schema with zero emoji, zero invented photos, and zero fabricated facts, prices, numbers, or guarantees.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            required: ['topic', 'cta_keyword', 'scenes', 'caption'],
            properties: {
              topic: { type: Type.STRING },
              cta_keyword: { type: Type.STRING },
              scenes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  required: [
                    'role',
                    'title',
                    'duration_sec',
                    'line1',
                    'highlight1',
                    'line2',
                    'highlight2',
                    'asset_name',
                    'requested_asset',
                    'layout',
                    'voiceover_line',
                    'has_impact',
                  ],
                  properties: {
                    role: { type: Type.STRING },
                    title: { type: Type.STRING },
                    duration_sec: { type: Type.NUMBER },
                    line1: { type: Type.STRING },
                    highlight1: { type: Type.STRING },
                    line2: { type: Type.STRING },
                    highlight2: { type: Type.STRING },
                    asset_name: { type: Type.STRING },
                    requested_asset: { type: Type.STRING },
                    layout: { type: Type.STRING },
                    voiceover_line: { type: Type.STRING },
                    has_impact: { type: Type.BOOLEAN },
                  },
                },
              },
              caption: {
                type: Type.OBJECT,
                required: [
                  'hook_line',
                  'numbered_points',
                  'comment_question',
                  'save_line',
                  'send_line',
                  'hashtags',
                ],
                properties: {
                  hook_line: { type: Type.STRING },
                  numbered_points: { type: Type.ARRAY, items: { type: Type.STRING } },
                  comment_question: { type: Type.STRING },
                  save_line: { type: Type.STRING },
                  send_line: { type: Type.STRING },
                  hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
              },
            },
          },
        },
      })
      )
    );

    const parsed = parseJsonResponse<Record<string, unknown>>(response.text);
    res.json({ plan: parsed, model: 'gemini-4-hydrogen' });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    const msg = err instanceof Error ? err.message : 'Unexpected server error';
    recordSecurityEvent('critical', 'error', `Unhandled route exception: ${msg.slice(0, 140)}`, req.originalUrl);
    if (res.headersSent) return;
    res.status(500).json({ error: 'An internal studio server error occurred. Please retry cleanly.' });
  });

  const httpServer = createHttpServer(app);
  attachLiveWebSocketBridge(httpServer);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Kural Promo Studio listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
