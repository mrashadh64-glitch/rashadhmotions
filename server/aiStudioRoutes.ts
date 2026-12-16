import { Router } from 'express';
import type { Request, Response } from 'express';
import {
  Background,
  GoogleGenAI,
  ImageTask,
  ThinkingLevel,
  Type,
} from '@google/genai';
import { trackProviderCall } from './providerRegistry.ts';
import { sanitizeSvgMarkup } from './securityMiddleware.ts';

const CHAT_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
  'gemini-4-neon',
  'gemini-4-carbon',
]);

const MUSIC_MODELS = new Set(['lyria-3-clip-preview', 'lyria-3-pro-preview']);

const ALLOWED_ASPECT_RATIOS = new Set([
  '1:1',
  '2:3',
  '3:2',
  '3:4',
  '4:3',
  '4:5',
  '5:4',
  '9:16',
  '16:9',
  '21:9',
]);

const ALLOWED_IMAGE_SIZES = new Set(['1K', '2K', '4K']);

const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
  'text/markdown',
]);

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/m4a',
  'audio/aac',
  'audio/flac',
]);

const ALLOWED_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
]);

// Dedicated v1beta client for Nano Banana 3 advanced capabilities (SVG layering, transparency)
const imageBetaAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    apiVersion: 'v1beta',
    timeout: 300_000,
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta client for Gemini Decisions API (gemini-decision-1)
const decisionsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta client for Genie 4 Live Interactions ephemeral tokens
const genieAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

interface CreateAiStudioRouterOptions {
  ai: GoogleGenAI;
  hasApiKey: () => boolean;
  formatApiError: (err: unknown) => { status: number; message: string };
}

function formatStudioError(
  err: unknown,
  baseFormatter: (e: unknown) => { status: number; message: string },
  isPaidModel = false
): { status: number; message: string } {
  const customStatus = (err as { statusCode?: number })?.statusCode;
  if (customStatus === 503 && err instanceof Error) {
    return { status: 503, message: err.message };
  }
  const formatted = baseFormatter(err);
  if (isPaidModel && (formatted.status === 403 || formatted.status === 429 || formatted.status === 400)) {
    const raw = err instanceof Error ? err.message : String(err);
    if (/billing|quota|RESOURCE_EXHAUSTED|PERMISSION_DENIED|free tier|not available/i.test(raw)) {
      return {
        status: formatted.status,
        message:
          'This model requires a billing-enabled Gemini API key. Select a paid key in Settings > Secrets and try again.',
      };
    }
  }
  return formatted;
}

function decodeBase64SizeBytes(b64: string): number {
  const cleaned = b64.replace(/\s+/g, '');
  const padding = cleaned.endsWith('==') ? 2 : cleaned.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((cleaned.length * 3) / 4) - padding);
}

export function createAiStudioRouter({
  ai,
  hasApiKey,
  formatApiError,
}: CreateAiStudioRouterOptions): Router {
  const router = Router();

  const ensureKey = (res: Response): boolean => {
    if (!hasApiKey()) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return false;
    }
    return true;
  };

  // 1. Multi-turn Gemini Chat + optional Google Search OR Google Maps grounding (mutually exclusive)
  router.post('/chat', async (req: Request, res: Response) => {
    if (!ensureKey(res)) return;

    const body = req.body as {
      model?: unknown;
      mode?: unknown;
      systemInstruction?: unknown;
      history?: unknown;
      message?: unknown;
      latLng?: unknown;
    };

    const mode = body.mode === 'search' ? 'search' : body.mode === 'maps' ? 'maps' : 'chat';
    const requestedModel = typeof body.model === 'string' ? body.model.trim() : 'gemini-4-hydrogen';
    const model =
      mode === 'search' || mode === 'maps'
        ? 'gemini-4-hydrogen'
        : CHAT_MODELS.has(requestedModel)
          ? requestedModel
          : 'gemini-4-hydrogen';
    const isPaidModel = model === 'gemini-4-neon' || model === 'gemini-4-carbon';
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const systemInstruction =
      typeof body.systemInstruction === 'string'
        ? body.systemInstruction.trim().slice(0, 2000)
        : 'You are a helpful creative producer for Kural Promo Studio, assisting with Tamil/Tanglish and English short-form video scripts, marketing ideas, hooks, and content workflows.';

    if (!message) {
      res.status(400).json({ error: 'Please enter a message before sending.' });
      return;
    }
    if (message.length > 8000) {
      res.status(400).json({ error: 'Message must be 8,000 characters or fewer.' });
      return;
    }

    const rawHistory = Array.isArray(body.history) ? body.history.slice(-20) : [];
    const formattedHistory: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
    for (const entry of rawHistory) {
      if (
        entry &&
        typeof entry === 'object' &&
        ('role' in entry && (entry.role === 'user' || entry.role === 'model')) &&
        'text' in entry &&
        typeof entry.text === 'string' &&
        entry.text.trim().length > 0
      ) {
        formattedHistory.push({
          role: entry.role,
          parts: [{ text: entry.text.trim().slice(0, 6000) }],
        });
      }
    }

    try {
      if (mode === 'search') {
        const response = await trackProviderCall('gemini_text_vision', () =>
          ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: [...formattedHistory, { role: 'user', parts: [{ text: message }] }],
            config: {
              systemInstruction,
              tools: [{ googleSearch: {} }],
            },
          })
        );

        const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
        const webSources = rawChunks
          .map((chunk) => chunk.web)
          .filter((w): w is { uri: string; title?: string } => Boolean(w?.uri))
          .map((w) => ({ uri: w.uri, title: w.title || w.uri }));

        res.json({
          text: (response.text ?? '').trim() || 'No grounded response returned.',
          model: 'gemini-4-hydrogen',
          mode,
          webSources,
          mapSources: [],
        });
        return;
      }

      if (mode === 'maps') {
        const toolConfig: Record<string, unknown> = {};
        if (
          body.latLng &&
          typeof body.latLng === 'object' &&
          'latitude' in body.latLng &&
          'longitude' in body.latLng &&
          typeof (body.latLng as { latitude: unknown }).latitude === 'number' &&
          typeof (body.latLng as { longitude: unknown }).longitude === 'number'
        ) {
          const lat = (body.latLng as { latitude: number }).latitude;
          const lng = (body.latLng as { longitude: number }).longitude;
          if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
            toolConfig.retrievalConfig = {
              latLng: { latitude: lat, longitude: lng },
            };
          }
        }

        const response = await trackProviderCall('gemini_text_vision', () =>
          ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: [...formattedHistory, { role: 'user', parts: [{ text: message }] }],
            config: {
              systemInstruction,
              tools: [{ googleMaps: {} }],
              ...(Object.keys(toolConfig).length > 0 ? { toolConfig } : {}),
            },
          })
        );

        const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
        const mapSources: Array<{
          uri: string;
          title: string;
          reviewSnippets: Array<{ uri?: string; title?: string; text?: string }>;
        }> = [];
        for (const chunk of rawChunks) {
          const m = chunk.maps as
            | {
                uri?: string;
                title?: string;
                placeAnswerSources?: {
                  reviewSnippets?: Array<{ googleMapsUri?: string; uri?: string; title?: string; reviewText?: string; text?: string }>;
                };
              }
            | undefined;
          if (!m?.uri) continue;
          const snippets = (m.placeAnswerSources?.reviewSnippets ?? [])
            .map((s) => ({
              uri: s.googleMapsUri || s.uri,
              title: s.title,
              text: s.reviewText || s.text,
            }))
            .filter((s) => Boolean(s.uri || s.text));
          mapSources.push({
            uri: m.uri,
            title: m.title || m.uri,
            reviewSnippets: snippets,
          });
        }

        res.json({
          text: (response.text ?? '').trim() || 'No Google Maps results returned.',
          model: 'gemini-4-hydrogen',
          mode,
          webSources: [],
          mapSources,
        });
        return;
      }

      // Standard multi-turn chat via ai.chats.create
      const response = await trackProviderCall('gemini_text_vision', async () => {
        const chat = ai.chats.create({
          model,
          history: formattedHistory,
          config: {
            systemInstruction,
          },
        });
        return chat.sendMessage({ message });
      });

      res.json({
        text: (response.text ?? '').trim() || 'No response text returned.',
        model,
        mode,
        webSources: [],
        mapSources: [],
      });
    } catch (err) {
      const formatted = formatStudioError(err, formatApiError, isPaidModel);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 2. Nano Banana 3 — Editable Layered SVG & Transparent PNG / Studio Graphic Generation (v1beta)
  router.post('/layers/generate', async (req: Request, res: Response) => {
    if (!ensureKey(res)) return;

    const body = req.body as {
      prompt?: unknown;
      mode?: unknown;
      aspectRatio?: unknown;
      imageSize?: unknown;
      thinking?: unknown;
      transparent?: unknown;
      sourceImageBase64?: unknown;
      sourceImageMimeType?: unknown;
    };

    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const mode = body.mode === 'image' ? 'image' : 'svg';
    const aspectRatio =
      typeof body.aspectRatio === 'string' && ALLOWED_ASPECT_RATIOS.has(body.aspectRatio)
        ? body.aspectRatio
        : '9:16';
    const imageSize =
      typeof body.imageSize === 'string' && ALLOWED_IMAGE_SIZES.has(body.imageSize)
        ? body.imageSize
        : '1K';
    const thinkingLevel = body.thinking === 'HIGH' ? ThinkingLevel.HIGH : ThinkingLevel.MEDIUM;
    const transparent = Boolean(body.transparent);

    if (!prompt || prompt.length < 3) {
      res.status(400).json({ error: 'Describe the graphic or layered SVG you want to generate.' });
      return;
    }
    if (prompt.length > 2000) {
      res.status(400).json({ error: 'Prompt must be 2,000 characters or fewer.' });
      return;
    }

    const parts: Array<
      { text: string } | { inlineData: { data: string; mimeType: string } }
    > = [];

    if (typeof body.sourceImageBase64 === 'string' && body.sourceImageBase64.trim().length > 0) {
      const mimeType =
        typeof body.sourceImageMimeType === 'string' ? body.sourceImageMimeType.trim() : 'image/png';
      if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
        res.status(400).json({ error: 'Source image must be PNG, JPEG, or WebP.' });
        return;
      }
      if (decodeBase64SizeBytes(body.sourceImageBase64) > 10 * 1024 * 1024) {
        res.status(400).json({ error: 'Source image must be 10 MB or smaller.' });
        return;
      }
      parts.push({
        inlineData: {
          data: body.sourceImageBase64.trim(),
          mimeType,
        },
      });
    }

    parts.push({ text: prompt });

    try {
      if (mode === 'svg') {
        const response = await trackProviderCall('gemini_image_svg', () =>
          imageBetaAi.models.generateContent({
            model: 'gemini-nano-banana-3',
            contents: { parts },
            config: {
              thinkingConfig: { thinkingLevel },
              imageConfig: {
                task: ImageTask.SVG_LAYERING,
                aspectRatio,
              },
            },
          })
        );

        let svg = '';
        let previewDataUrl: string | null = null;
        let note = '';

        for (const part of response.candidates?.[0]?.content?.parts ?? []) {
          if (part.thought) continue;
          if (part.inlineData?.data) {
            const mime = (part.inlineData.mimeType ?? '').toLowerCase();
            if (mime.includes('svg')) {
              svg = sanitizeSvgMarkup(Buffer.from(part.inlineData.data, 'base64').toString('utf-8'));
            } else if (mime.startsWith('image/')) {
              previewDataUrl = `data:${mime};base64,${part.inlineData.data}`;
            }
          } else if (part.text) {
            note += `${part.text}\n`;
          }
        }

        if (!svg && !previewDataUrl) {
          res.status(502).json({ error: 'Nano Banana 3 did not return an SVG or preview image. Try refining your prompt.' });
          return;
        }

        res.json({
          mode: 'svg',
          model: 'gemini-nano-banana-3',
          svg: svg || null,
          previewDataUrl,
          note: note.trim(),
        });
        return;
      }

      // Standard / Transparent cutout image generation or editing
      const response = await trackProviderCall('gemini_image_svg', () =>
        imageBetaAi.models.generateContent({
          model: 'gemini-nano-banana-3',
          contents: { parts },
          config: {
            thinkingConfig: { thinkingLevel },
            imageConfig: {
              aspectRatio,
              imageSize,
              background: transparent ? Background.TRANSPARENT : Background.AUTO,
            },
          },
        })
      );

      let imageDataUrl: string | null = null;
      let note = '';
      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.thought) continue;
        if (part.inlineData?.data && !imageDataUrl) {
          const mime = part.inlineData.mimeType ?? 'image/png';
          imageDataUrl = `data:${mime};base64,${part.inlineData.data}`;
        } else if (part.text) {
          note += `${part.text}\n`;
        }
      }

      if (!imageDataUrl) {
        res.status(502).json({ error: 'Nano Banana 3 did not return image bytes. Try refining your prompt.' });
        return;
      }

      res.json({
        mode: 'image',
        model: 'gemini-nano-banana-3',
        imageDataUrl,
        note: note.trim(),
      });
    } catch (err) {
      const formatted = formatStudioError(err, formatApiError, true);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 3. Omni Flash Video Generation — Text-to-Video & Animate Image (Interactions API)
  router.post('/video/generate', async (req: Request, res: Response) => {
    if (!ensureKey(res)) return;

    const body = req.body as {
      prompt?: unknown;
      aspectRatio?: unknown;
      duration?: unknown;
      resolution?: unknown;
      imageBase64?: unknown;
      imageMimeType?: unknown;
    };

    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const aspectRatio = body.aspectRatio === '16:9' ? '16:9' : '9:16';
    const rawDuration = typeof body.duration === 'string' ? body.duration.trim() : '6s';
    const durationNum = Math.max(3, Math.min(15, parseInt(rawDuration, 10) || 6));
    const duration = `${durationNum}s`;
    const resolution =
      body.resolution === '360p' || body.resolution === '720p' || body.resolution === '1080p'
        ? body.resolution
        : '720p';

    if (!prompt || prompt.length < 3) {
      res.status(400).json({ error: 'Enter a motion prompt describing the video scene.' });
      return;
    }
    if (prompt.length > 2000) {
      res.status(400).json({ error: 'Video prompt must be 2,000 characters or fewer.' });
      return;
    }

    const hasImage =
      typeof body.imageBase64 === 'string' && body.imageBase64.trim().length > 0;
    let input: string | Array<
      { type: 'image'; mime_type: string; data: string } | { type: 'text'; text: string }
    > = prompt;

    if (hasImage) {
      const mimeType =
        typeof body.imageMimeType === 'string' ? body.imageMimeType.trim() : 'image/png';
      if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
        res.status(400).json({ error: 'Starting frame image must be PNG, JPEG, or WebP.' });
        return;
      }
      if (decodeBase64SizeBytes(body.imageBase64 as string) > 10 * 1024 * 1024) {
        res.status(400).json({ error: 'Starting frame image must be 10 MB or smaller.' });
        return;
      }
      input = [
        {
          type: 'image',
          mime_type: mimeType,
          data: (body.imageBase64 as string).trim(),
        },
        {
          type: 'text',
          text: prompt,
        },
      ];
    }

    try {
      const interaction = await trackProviderCall('gemini_omni_video', () =>
        ai.interactions.create(
          {
            model: 'gemini-omni-1.2-flash',
            input,
            background: false,
            store: false,
            stream: false,
            response_format: {
              type: 'video',
              aspect_ratio: aspectRatio,
              duration,
              resolution,
            },
          } as Parameters<typeof ai.interactions.create>[0],
          { timeout: 300_000 }
        )
      );

      const videoInteraction = interaction as {
        output_video?: { data?: string; uri?: string; mime_type?: string };
      };
      const videoPart = videoInteraction.output_video;
      if (videoPart?.data) {
        const mimeType = videoPart.mime_type || 'video/mp4';
        res.json({
          model: 'gemini-omni-1.2-flash',
          aspectRatio,
          duration,
          resolution,
          mimeType,
          videoBase64: videoPart.data,
          mode: hasImage ? 'image-to-video' : 'text-to-video',
        });
        return;
      }

      if (videoPart?.uri) {
        res.json({
          model: 'gemini-omni-1.2-flash',
          aspectRatio,
          duration,
          resolution,
          mimeType: videoPart.mime_type || 'video/mp4',
          videoUri: videoPart.uri,
          mode: hasImage ? 'image-to-video' : 'text-to-video',
        });
        return;
      }

      res.status(502).json({ error: 'Omni Flash finished without returning video output. Try adjusting your prompt.' });
    } catch (err) {
      const formatted = formatStudioError(err, formatApiError, true);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 4. Lyria Music Generation (30s clip or full-length track, optional image reference)
  router.post('/music/generate', async (req: Request, res: Response) => {
    if (!ensureKey(res)) return;

    const body = req.body as {
      prompt?: unknown;
      model?: unknown;
      imageBase64?: unknown;
      imageMimeType?: unknown;
    };

    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const requestedModel =
      typeof body.model === 'string' ? body.model.trim() : 'lyria-3-clip-preview';
    const model = MUSIC_MODELS.has(requestedModel) ? requestedModel : 'lyria-3-clip-preview';

    if (!prompt || prompt.length < 3) {
      res.status(400).json({ error: 'Describe the mood, instruments, tempo, or style for the track.' });
      return;
    }
    if (prompt.length > 2000) {
      res.status(400).json({ error: 'Music prompt must be 2,000 characters or fewer.' });
      return;
    }

    const hasImage =
      typeof body.imageBase64 === 'string' && body.imageBase64.trim().length > 0;
    let contents:
      | string
      | { parts: Array<{ text: string } | { inlineData: { data: string; mimeType: string } }> } =
      prompt;

    if (hasImage) {
      const mimeType =
        typeof body.imageMimeType === 'string' ? body.imageMimeType.trim() : 'image/jpeg';
      if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
        res.status(400).json({ error: 'Inspiration image must be PNG, JPEG, or WebP.' });
        return;
      }
      if (decodeBase64SizeBytes(body.imageBase64 as string) > 8 * 1024 * 1024) {
        res.status(400).json({ error: 'Inspiration image must be 8 MB or smaller.' });
        return;
      }
      contents = {
        parts: [
          { text: prompt },
          { inlineData: { data: (body.imageBase64 as string).trim(), mimeType } },
        ],
      };
    }

    try {
      const { audioChunks, lyrics, mimeType } = await trackProviderCall(
        'gemini_lyria_music',
        async () => {
          const stream = await ai.models.generateContentStream({
            model,
            contents,
          });

          const chunks: Buffer[] = [];
          let textLyrics = '';
          let detectedMime = 'audio/mpeg';

          for await (const chunk of stream) {
            const parts = chunk.candidates?.[0]?.content?.parts;
            if (!parts) continue;
            for (const part of parts) {
              if (part.inlineData?.data) {
                if (chunks.length === 0 && part.inlineData.mimeType) {
                  detectedMime = part.inlineData.mimeType;
                }
                chunks.push(Buffer.from(part.inlineData.data, 'base64'));
              }
              if (part.text) {
                textLyrics += part.text;
              }
            }
          }
          return { audioChunks: chunks, lyrics: textLyrics, mimeType: detectedMime };
        }
      );

      if (audioChunks.length === 0) {
        res.status(502).json({ error: 'Lyria returned no audio chunks. Try adjusting your prompt.' });
        return;
      }

      const audioBase64 = Buffer.concat(audioChunks).toString('base64');
      res.json({
        model,
        mimeType,
        audioBase64,
        audioDataUrl: `data:${mimeType};base64,${audioBase64}`,
        lyrics: lyrics.trim(),
      });
    } catch (err) {
      const formatted = formatStudioError(err, formatApiError, true);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 5. Audio File Transcription (gemini-3.5-transcribe)
  router.post('/transcribe', async (req: Request, res: Response) => {
    if (!ensureKey(res)) return;

    const body = req.body as {
      audioBase64?: unknown;
      mimeType?: unknown;
      instruction?: unknown;
    };

    const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : 'audio/mp3';
    const instruction =
      typeof body.instruction === 'string' && body.instruction.trim()
        ? body.instruction.trim().slice(0, 600)
        : 'Transcribe this audio accurately, preserving Tamil, Tanglish, or English words cleanly.';

    if (!audioBase64) {
      res.status(400).json({ error: 'Upload an audio file first before transcribing.' });
      return;
    }
    if (!ALLOWED_AUDIO_MIMES.has(mimeType)) {
      res.status(400).json({ error: `Unsupported audio format (${mimeType}). Use MP3, WAV, WebM, OGG, M4A, AAC, or FLAC.` });
      return;
    }
    if (decodeBase64SizeBytes(audioBase64) > 18 * 1024 * 1024) {
      res.status(400).json({ error: 'Audio file must be 18 MB or smaller.' });
      return;
    }

    try {
      const response = await trackProviderCall('gemini_transcribe', () =>
        ai.models.generateContent({
          model: 'gemini-3.5-transcribe',
          contents: {
            parts: [
              { inlineData: { mimeType, data: audioBase64 } },
              { text: instruction },
            ],
          },
        })
      );

      res.json({
        model: 'gemini-3.5-transcribe',
        transcript: (response.text ?? '').trim(),
      });
    } catch (err) {
      const formatted = formatStudioError(err, formatApiError, false);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 6. Document & File Analysis (.pdf, .docx, .xlsx, .pptx via gemini-4-hydrogen)
  router.post('/analyze-doc', async (req: Request, res: Response) => {
    if (!ensureKey(res)) return;

    const body = req.body as {
      fileBase64?: unknown;
      mimeType?: unknown;
      fileName?: unknown;
      prompt?: unknown;
    };

    const fileBase64 = typeof body.fileBase64 === 'string' ? body.fileBase64.trim() : '';
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim() : '';
    const fileName = typeof body.fileName === 'string' ? body.fileName.trim().slice(0, 180) : 'document';
    const prompt =
      typeof body.prompt === 'string' && body.prompt.trim()
        ? body.prompt.trim().slice(0, 3000)
        : 'Summarize the key points, extract important metrics or tables, and list 3 actionable short-form reel angles grounded in this file.';

    if (!fileBase64) {
      res.status(400).json({ error: 'Upload a PDF, DOCX, XLSX, or PPTX file first.' });
      return;
    }
    if (!ALLOWED_DOC_MIMES.has(mimeType)) {
      res.status(400).json({
        error: 'Unsupported document type. Upload a .pdf, .docx, .xlsx, .pptx, .txt, .csv, or .md file.',
      });
      return;
    }
    if (decodeBase64SizeBytes(fileBase64) > 18 * 1024 * 1024) {
      res.status(400).json({ error: 'Document must be 18 MB or smaller.' });
      return;
    }

    try {
      const response = await trackProviderCall('gemini_text_vision', () =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: {
            parts: [
              { inlineData: { mimeType, data: fileBase64 } },
              { text: `File name: "${fileName}"\n\n${prompt}` },
            ],
          },
          config: {
            systemInstruction:
              'You analyze uploaded documents accurately and concisely. Ground every claim, statistic, and extraction strictly in the provided file.',
          },
        })
      );

      res.json({
        model: 'gemini-4-hydrogen',
        fileName,
        analysis: (response.text ?? '').trim() || 'No analysis returned for this file.',
      });
    } catch (err) {
      const formatted = formatStudioError(err, formatApiError, false);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 7. Gemini Decisions API — Calibrated yes/no, categorization & rubric scoring (gemini-decision-1, v1beta)
  router.post('/decide', async (req: Request, res: Response) => {
    if (!ensureKey(res)) return;

    const body = req.body as {
      inputText?: unknown;
      customQuestion?: unknown;
    };

    const inputText = typeof body.inputText === 'string' ? body.inputText.trim() : '';
    const customQuestion =
      typeof body.customQuestion === 'string' ? body.customQuestion.trim().slice(0, 400) : '';

    if (!inputText || inputText.length < 5) {
      res.status(400).json({ error: 'Enter a script, hook, caption, or pitch (at least 5 characters) to evaluate.' });
      return;
    }
    if (inputText.length > 15000) {
      res.status(400).json({ error: 'Input text must be 15,000 characters or fewer.' });
      return;
    }

    const readinessRubric = [
      'Needs rework: unclear topic, weak opening, no actionable takeaway.',
      'Early draft: understandable idea, but hook is slow and pacing feels flat.',
      'Solid draft: useful insight with clear flow, needs punchier hook or CTA.',
      'Strong reel: sharp opening hook, tight structure, clear audience benefit.',
      'Publish-ready standout: scroll-stopping hook, memorable payoff, unmistakable CTA.',
    ];

    const questions: Record<string, unknown> = {
      hook_scroll_stop: {
        type: 'noul',
        instructions:
          'Does the opening line of this content create strong immediate curiosity or tension that would stop a viewer from scrolling within 3 seconds?',
        criteria: {
          true_description: 'Opens with a sharp contrarian claim, surprising stat, urgent pain point, or vivid tension.',
          false_description: 'Opens with generic filler, slow greeting, or vague broad context.',
        },
      },
      cta_clarity: {
        type: 'noul',
        instructions:
          'Does the text contain a clear, single call to action telling the audience exactly what to comment, save, or do next?',
        criteria: {
          true_description: 'Specifies one concrete viewer action such as commenting a keyword, saving, or visiting a link.',
          false_description: 'Missing a call to action, or asks for too many vague actions at once.',
        },
      },
      content_category: {
        type: 'choice',
        instructions: 'Which primary short-form content pillar best fits this input?',
        criteria: {
          authority: 'Original insights, positioning frameworks, or industry expertise.',
          case_study: 'Breakdown of a real brand, campaign, metric, or story.',
          conversion: 'Direct offer, lead magnet, DM funnel, or objection handling.',
          education: 'Step-by-step tutorial, tips, checklist, or tool workflow.',
          mindset: 'Founder motivation, habits, creative taste, or discipline.',
          other: 'Anything outside these five pillars.',
        },
      },
      production_readiness: {
        type: 'score',
        instructions: 'How ready is this reel script or concept to record and publish right now?',
        criteria: readinessRubric,
      },
    };

    if (customQuestion.length >= 6) {
      questions.custom_check = {
        type: 'noul',
        instructions: customQuestion,
        criteria: {
          true_description: 'The input clearly satisfies this condition.',
          false_description: 'The input does not satisfy this condition.',
        },
      };
    }

    try {
      const result = await trackProviderCall('gemini_decisions', () =>
        decisionsAi.decisions.create({
          model: 'gemini-decision-1',
          input: inputText,
          questions: questions as Parameters<typeof decisionsAi.decisions.create>[0]['questions'],
        })
      );

      if (!result.answers) {
        res.status(400).json({
          error: 'Decision evaluation was blocked or returned no answers. Try revising the text.',
          promptFeedback: result.prompt_feedback ?? null,
        });
        return;
      }

      res.json({
        model: 'gemini-decision-1',
        answers: result.answers,
        rubricLevels: readinessRubric,
        usage: result.usage ?? null,
      });
    } catch (err) {
      const formatted = formatStudioError(err, formatApiError, false);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 8. Genie 4 Live World — Mint ephemeral WebRTC auth token server-side (models/genie-4, v1beta)
  router.post('/genie/token', async (_req: Request, res: Response) => {
    if (!ensureKey(res)) return;

    try {
      const { genieId, authToken } = await trackProviderCall('gemini_live', async () => {
        const interaction = await genieAi.interactions.create({
          model: 'models/genie-4',
          api_version: 'v1beta',
        } as Parameters<typeof genieAi.interactions.create>[0]);

        const genieInteraction = interaction as { id?: string };
        if (!genieInteraction.id) {
          throw Object.assign(new Error('Genie world session did not return an interaction ID.'), {
            statusCode: 502,
          });
        }

        const tokenResp = await genieAi.interactions.authTokens.create(genieInteraction.id, {
          api_version: 'v1beta',
        } as Parameters<typeof genieAi.interactions.authTokens.create>[1]);

        return { genieId: genieInteraction.id, authToken: tokenResp.auth_token };
      });

      res.json({
        model: 'models/genie-4',
        interactionId: genieId,
        authToken,
      });
    } catch (err) {
      const formatted = formatStudioError(err, formatApiError, true);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 9. Reference Image to Editable Design — OCR text, color palette & layout region analysis
  router.post('/reconstruct-design', async (req: Request, res: Response) => {
    if (!ensureKey(res)) return;

    const body = req.body as {
      imageBase64?: unknown;
      imageMimeType?: unknown;
      width?: unknown;
      height?: unknown;
    };

    const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const mimeType = typeof body.imageMimeType === 'string' ? body.imageMimeType.trim() : 'image/png';
    const canvasW = Math.max(200, Math.min(4096, Math.round(Number(body.width) || 1080)));
    const canvasH = Math.max(200, Math.min(4096, Math.round(Number(body.height) || 1350)));

    if (!imageBase64) {
      res.status(400).json({ error: 'Upload a reference design image first.' });
      return;
    }
    if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
      res.status(400).json({ error: 'Reference image must be PNG, JPEG, or WebP.' });
      return;
    }
    if (decodeBase64SizeBytes(imageBase64) > 10 * 1024 * 1024) {
      res.status(400).json({ error: 'Reference image must be 10 MB or smaller.' });
      return;
    }

    try {
      const response = await trackProviderCall('gemini_text_vision', () =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: {
          parts: [
            { inlineData: { data: imageBase64, mimeType } },
            {
              text: `Analyze this graphic design / poster image (${canvasW}x${canvasH}px) and decompose it into editable layers using percentage coordinates (0 to 100 relative to top-left).
Return:
1. backgroundColor (hex like #111218) and dominantPalette (3 to 6 hex colors).
2. designCategory (Poster, Flyer, Social Post, YouTube Thumbnail, Business Card, Banner, Certificate, or Invitation).
3. layers: ordered back-to-front (max 16 layers). Each layer has:
   - type: "shape" | "image" | "text"
   - name: short layer label
   - xPct, yPct, wPct, hPct (numbers 0..100)
   - text: exact OCR text if type=="text", else ""
   - fontFamily: closest web font ("Poppins", "Inter", "Fira Sans Condensed", "Hind Madurai", "Georgia", or "Montserrat")
   - fontSizePct: estimated font height % of canvas height (2..20)
   - fontWeight: "normal" | "bold" | "800"
   - textAlign: "left" | "center" | "right"
   - fillColor: hex color for text or shape fill
   - shapeKind: "rect" | "rounded" | "circle" | "badge"
   - opacity: 0.1 to 1.0
   - needsManualReview: boolean (true if curved/stylized/overlapping text or photo crop needs designer adjustment)
   - reviewNote: brief guidance for the designer (e.g. "Replace product photo region" or "Verify stylized display font")`,
            },
          ],
        },
        config: {
          systemInstruction:
            'You are a senior graphic production engineer decomposing flattened posters into clean editable vector/text/image placeholder layers. Be honest where flattened pixels need manual replacement or typography matching.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            required: ['backgroundColor', 'dominantPalette', 'designCategory', 'layers'],
            properties: {
              backgroundColor: { type: Type.STRING },
              dominantPalette: { type: Type.ARRAY, items: { type: Type.STRING } },
              designCategory: { type: Type.STRING },
              layers: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  required: [
                    'type',
                    'name',
                    'xPct',
                    'yPct',
                    'wPct',
                    'hPct',
                    'text',
                    'fontFamily',
                    'fontSizePct',
                    'fontWeight',
                    'textAlign',
                    'fillColor',
                    'shapeKind',
                    'opacity',
                    'needsManualReview',
                    'reviewNote',
                  ],
                  properties: {
                    type: { type: Type.STRING },
                    name: { type: Type.STRING },
                    xPct: { type: Type.NUMBER },
                    yPct: { type: Type.NUMBER },
                    wPct: { type: Type.NUMBER },
                    hPct: { type: Type.NUMBER },
                    text: { type: Type.STRING },
                    fontFamily: { type: Type.STRING },
                    fontSizePct: { type: Type.NUMBER },
                    fontWeight: { type: Type.STRING },
                    textAlign: { type: Type.STRING },
                    fillColor: { type: Type.STRING },
                    shapeKind: { type: Type.STRING },
                    opacity: { type: Type.NUMBER },
                    needsManualReview: { type: Type.BOOLEAN },
                    reviewNote: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
        })
      );

      const cleaned = (response.text ?? '')
        .trim()
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/\s*```$/i, '');
      const parsed = JSON.parse(cleaned) as Record<string, unknown>;
      res.json({
        model: 'gemini-4-hydrogen',
        ocrMode: 'gemini-vision',
        ...parsed,
      });
    } catch (err) {
      const formatted = formatStudioError(err, formatApiError, false);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  return router;
}
