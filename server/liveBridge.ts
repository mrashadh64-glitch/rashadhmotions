import type { IncomingMessage, Server as HttpServer } from 'node:http';
import type { Duplex } from 'node:stream';
import {
  GoogleGenAI,
  InteractionStatus,
  Modality,
  ThinkingLevel,
} from '@google/genai';
import type { LiveServerMessage } from '@google/genai';
import { WebSocketServer, WebSocket } from 'ws';
import { isAllowedRequestOrigin } from './oauthHelpers.ts';
import { isProviderEnabled } from './providerRegistry.ts';
import { recordSecurityEvent } from './securityMiddleware.ts';

// Dedicated module-scope v1beta client required for Gemini Live API (BidiGenerateContent)
const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ALLOWED_LIVE_VOICES = new Set(['Puck', 'Kore', 'Zephyr', 'Fenrir', 'Charon']);
const ALLOWED_LANG_CODES = new Set([
  'ta',
  'en',
  'hi',
  'es',
  'fr',
  'ar',
  'de',
  'ja',
  'ko',
  'ml',
  'te',
  'kn',
  'pt',
  'it',
]);

function mapLiveThinkingLevel(raw: string | null): ThinkingLevel | undefined {
  switch (raw) {
    case 'MINIMAL':
      return ThinkingLevel.MINIMAL;
    case 'LOW':
      return ThinkingLevel.LOW;
    case 'MEDIUM':
      return ThinkingLevel.MEDIUM;
    case 'HIGH':
      return ThinkingLevel.HIGH;
    default:
      return undefined;
  }
}

function safeSend(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

export function attachLiveWebSocketBridge(server: HttpServer) {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 256 * 1024, // 256 KB max per live audio/text frame
  });

  server.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const rawUrl = req.url || '';
    if (!rawUrl.startsWith('/ws/live')) {
      return;
    }

    const origin = req.headers.origin;
    if (origin && !isAllowedRequestOrigin(origin)) {
      recordSecurityEvent(
        'warn',
        'ws',
        'Blocked WebSocket upgrade from disallowed origin',
        rawUrl
      );
      socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', async (clientWs: WebSocket, req: IncomingMessage) => {
    if (!isProviderEnabled('gemini_live')) {
      safeSend(clientWs, {
        error: 'Live audio studio is temporarily disabled by administrator.',
      });
      clientWs.close();
      return;
    }

    if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_API_KEY.trim()) {
      safeSend(clientWs, {
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      clientWs.close();
      return;
    }

    const parsed = new URL(req.url || '/ws/live', 'http://localhost');
    const rawMode = parsed.searchParams.get('mode');
    const mode =
      rawMode === 'translate' ? 'translate' : rawMode === 'transcribe' ? 'transcribe' : 'voice';
    const requestedVoice = parsed.searchParams.get('voice') || 'Zephyr';
    const voice = ALLOWED_LIVE_VOICES.has(requestedVoice) ? requestedVoice : 'Zephyr';
    const mirrorVoice = parsed.searchParams.get('mirror') === '1';
    const rawTargetLang = parsed.searchParams.get('targetLang') || 'ta';
    const targetLang = ALLOWED_LANG_CODES.has(rawTargetLang) ? rawTargetLang : 'ta';
    const thinkingLevel = mapLiveThinkingLevel(parsed.searchParams.get('thinking'));

    type LiveSession = Awaited<ReturnType<typeof liveAi.live.connect>>;
    let session: LiveSession | null = null;
    let closed = false;

    const closeSession = () => {
      if (closed) return;
      closed = true;
      if (session) {
        try {
          session.close();
        } catch {
          // Ignore double-close errors
        }
        session = null;
      }
    };

    try {
      if (mode === 'translate') {
        // Dedicated speech-to-speech translator: NO tools, NO thinkingConfig, NO systemInstruction
        const translateConfig: Record<string, unknown> = {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          translationConfig: {
            targetLanguageCode: targetLang,
            echoTargetLanguage: false,
          },
        };
        if (!mirrorVoice) {
          translateConfig.speechConfig = {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } },
          };
        }

        session = await liveAi.live.connect({
          model: 'gemini-4-live-translate',
          config: translateConfig as Parameters<typeof liveAi.live.connect>[0]['config'],
          callbacks: {
            onopen: () => safeSend(clientWs, { ready: true, mode, model: 'gemini-4-live-translate' }),
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                safeSend(clientWs, { inputTranscript: content.inputTranscription.text });
              }
              if (content?.outputTranscription?.text) {
                safeSend(clientWs, { outputTranscript: content.outputTranscription.text });
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  safeSend(clientWs, { audio: part.inlineData.data });
                }
              }
              if (content?.interrupted) {
                safeSend(clientWs, { interrupted: true });
              }
            },
            onerror: (err: ErrorEvent) => {
              safeSend(clientWs, { error: err?.message || 'Live translation connection error.' });
            },
            onclose: () => {
              safeSend(clientWs, { closed: true });
              closeSession();
            },
          },
        });
      } else if (mode === 'transcribe') {
        session = await liveAi.live.connect({
          model: 'gemini-3.5-transcribe-live',
          config: {
            responseModalities: [Modality.TEXT],
            inputAudioTranscription: {
              languageCodes: [],
            },
          },
          callbacks: {
            onopen: () => safeSend(clientWs, { ready: true, mode, model: 'gemini-3.5-transcribe-live' }),
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent as
                | (NonNullable<LiveServerMessage['serverContent']> & {
                    interimInputTranscription?: { text?: string };
                  })
                | undefined;
              if (content?.interimInputTranscription?.text) {
                safeSend(clientWs, { interimTranscript: content.interimInputTranscription.text });
              }
              if (content?.inputTranscription?.text) {
                safeSend(clientWs, { transcript: content.inputTranscription.text });
              }
            },
            onerror: (err: ErrorEvent) => {
              safeSend(clientWs, { error: err?.message || 'Live transcription connection error.' });
            },
            onclose: () => {
              safeSend(clientWs, { closed: true });
              closeSession();
            },
          },
        });
      } else {
        const voiceConfig: Record<string, unknown> = {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } },
          },
          systemInstruction:
            'You are a warm, crisp live creative director inside Kural Promo Studio. Help the user brainstorm Tamil, Tanglish, and English reel hooks, scripts, pacing, and filming ideas concisely.',
        };
        if (thinkingLevel) {
          voiceConfig.thinkingConfig = { thinkingLevel };
        }

        session = await liveAi.live.connect({
          model: 'gemini-4-live',
          config: voiceConfig as Parameters<typeof liveAi.live.connect>[0]['config'],
          callbacks: {
            onopen: () => safeSend(clientWs, { ready: true, mode, model: 'gemini-4-live' }),
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                safeSend(clientWs, { inputTranscript: content.inputTranscription.text });
              }
              if (content?.outputTranscription?.text) {
                safeSend(clientWs, { outputTranscript: content.outputTranscription.text });
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  safeSend(clientWs, { audio: part.inlineData.data });
                }
              }
              if (content?.interrupted) {
                safeSend(clientWs, { interrupted: true });
              }
              if (content?.interactionStatus === InteractionStatus.IN_PROGRESS) {
                safeSend(clientWs, { status: 'in_progress' });
              } else if (content?.interactionStatus === InteractionStatus.IDLE) {
                safeSend(clientWs, { status: 'idle' });
              }
            },
            onerror: (err: ErrorEvent) => {
              safeSend(clientWs, { error: err?.message || 'Live voice session error.' });
            },
            onclose: () => {
              safeSend(clientWs, { closed: true });
              closeSession();
            },
          },
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      recordSecurityEvent('warn', 'ws', `Live session init failed: ${msg.slice(0, 140)}`, req.url || '/ws/live');
      safeSend(clientWs, { error: 'Could not start Live session. Check server Gemini Live configuration.' });
      clientWs.close();
      return;
    }

    clientWs.on('message', (raw) => {
      if (!session || closed) return;
      try {
        const data = JSON.parse(raw.toString()) as { audio?: string; text?: string };
        if (typeof data.audio === 'string' && data.audio.length > 0 && data.audio.length <= 180_000) {
          session.sendRealtimeInput({
            audio: { data: data.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (mode === 'voice' && typeof data.text === 'string' && data.text.trim().length > 0) {
          session.sendRealtimeInput({
            text: data.text.trim().slice(0, 2000),
          });
        }
      } catch {
        // Ignore malformed client frames
      }
    });

    clientWs.on('close', closeSession);
    clientWs.on('error', closeSession);
  });
}
