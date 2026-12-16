import crypto from 'node:crypto';
import express from 'express';
import type { Request, Response } from 'express';
import {
  consumeOAuthState,
  createOAuthState,
  getRedirectUri,
  isAllowedRequestOrigin,
  isValidElevenLabsVoiceId,
  parseCookies,
  renderOAuthCallbackHtml,
  sanitizeWhatsappPhone,
} from './oauthHelpers.ts';
import { trackProviderCall } from './providerRegistry.ts';

const IG_STATE_COOKIE = 'ig_oauth_state_nonce';
const IG_SESSION_COOKIE = 'ig_oauth_session';
const IG_CALLBACK_PATH = '/auth/instagram/callback';
const IG_SCOPE = 'instagram_business_basic,instagram_business_content_publish';

const WA_STATE_COOKIE = 'wa_oauth_state_nonce';
const WA_SESSION_COOKIE = 'wa_oauth_session';
const WA_CALLBACK_PATH = '/auth/whatsapp/callback';
const WA_SCOPE = 'whatsapp_business_basic,whatsapp_business_messaging,whatsapp_business_management';

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_PROVIDER_SESSIONS = 1000;

interface ProviderSessionRecord {
  provider: 'instagram' | 'whatsapp';
  accessToken: string;
  accountId?: string;
  accountLabel?: string;
  expiresAt: number;
}

const globalProviderStore = globalThis as typeof globalThis & {
  __rmsProviderSessions?: Map<string, ProviderSessionRecord>;
};

const providerSessions = (globalProviderStore.__rmsProviderSessions ??= new Map<
  string,
  ProviderSessionRecord
>());

function saveProviderSession(record: Omit<ProviderSessionRecord, 'expiresAt'>): string {
  const now = Date.now();
  for (const [key, entry] of providerSessions.entries()) {
    if (entry.expiresAt <= now) providerSessions.delete(key);
  }
  while (providerSessions.size >= MAX_PROVIDER_SESSIONS) {
    const oldest = providerSessions.keys().next().value;
    if (!oldest) break;
    providerSessions.delete(oldest);
  }
  const sid = crypto.randomBytes(32).toString('base64url');
  providerSessions.set(sid, { ...record, expiresAt: now + SESSION_TTL_MS });
  return sid;
}

function getProviderSession(
  sid: string | undefined,
  provider: 'instagram' | 'whatsapp'
): ProviderSessionRecord | null {
  if (!sid) return null;
  const entry = providerSessions.get(sid);
  if (!entry || entry.provider !== provider) return null;
  if (entry.expiresAt <= Date.now()) {
    providerSessions.delete(sid);
    return null;
  }
  return entry;
}

function deleteProviderSession(sid: string | undefined): void {
  if (sid) providerSessions.delete(sid);
}

function cookieOptions(cookiePath: string, maxAgeMs?: number) {
  return {
    httpOnly: true,
    secure: true,
    sameSite: 'none' as const,
    path: cookiePath,
    ...(typeof maxAgeMs === 'number' ? { maxAge: maxAgeMs } : {}),
  };
}

function getInstagramCreds() {
  const clientId = (process.env['INSTAGRAM_CLIENT_ID'] || '').trim();
  const clientSecret = (process.env['INSTAGRAM_CLIENT_SECRET'] || '').trim();
  return { clientId, clientSecret, configured: Boolean(clientId && clientSecret) };
}

function getWhatsappCreds() {
  const clientId = (process.env['WHATSAPP_CLIENT_ID'] || '').trim();
  const clientSecret = (process.env['WHATSAPP_CLIENT_SECRET'] || '').trim();
  const phoneNumberId = (process.env['WHATSAPP_PHONE_NUMBER_ID'] || '').trim();
  return { clientId, clientSecret, phoneNumberId, configured: Boolean(clientId && clientSecret) };
}

function getElevenLabsKey(): string {
  return (process.env['ELEVENLABS_API_KEY'] || '').trim();
}

export function createIntegrationsRouter() {
  const router = express.Router();

  // Unified read-only connection status across Instagram, WhatsApp, and ElevenLabs
  router.get('/api/integrations/status', (req: Request, res: Response) => {
    const cookies = parseCookies(req.headers.cookie);
    const igCreds = getInstagramCreds();
    const waCreds = getWhatsappCreds();
    const elevenKey = getElevenLabsKey();
    const igSession = getProviderSession(cookies[IG_SESSION_COOKIE], 'instagram');
    const waSession = getProviderSession(cookies[WA_SESSION_COOKIE], 'whatsapp');

    res.json({
      gemini: {
        configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      },
      claude: {
        configured: Boolean(process.env.ANTHROPIC_API_KEY?.trim()),
      },
      instagram: {
        configured: igCreds.configured,
        connected: Boolean(igSession),
        redirectUri: getRedirectUri(IG_CALLBACK_PATH),
        accountLabel: igSession?.accountLabel ?? null,
      },
      whatsapp: {
        configured: waCreds.configured,
        connected: Boolean(waSession),
        hasPhoneNumberId: Boolean(waCreds.phoneNumberId),
        redirectUri: getRedirectUri(WA_CALLBACK_PATH),
        accountLabel: waSession?.accountLabel ?? null,
      },
      elevenlabs: {
        configured: Boolean(elevenKey),
        connected: Boolean(elevenKey),
      },
    });
  });

  // --- Instagram Login OAuth 2.0 ---
  router.get('/api/instagram/auth/url', (_req: Request, res: Response) => {
    const { clientId, configured } = getInstagramCreds();
    if (!configured) {
      res.status(400).json({
        error: 'Instagram OAuth credentials are not configured yet. Add INSTAGRAM_CLIENT_ID and INSTAGRAM_CLIENT_SECRET in Settings > Secrets.',
      });
      return;
    }
    const { state, nonce } = createOAuthState();
    const redirectUri = getRedirectUri(IG_CALLBACK_PATH);
    res.cookie(IG_STATE_COOKIE, nonce, cookieOptions(IG_CALLBACK_PATH, 10 * 60 * 1000));

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: IG_SCOPE,
      state,
    });
    res.json({ url: `https://api.instagram.com/oauth/authorize?${params.toString()}` });
  });

  router.get([IG_CALLBACK_PATH, `${IG_CALLBACK_PATH}/`], async (req: Request, res: Response) => {
    const cookies = parseCookies(req.headers.cookie);
    res.clearCookie(IG_STATE_COOKIE, cookieOptions(IG_CALLBACK_PATH));

    const errorParam = typeof req.query.error_description === 'string'
      ? req.query.error_description
      : typeof req.query.error === 'string'
        ? req.query.error
        : '';
    if (errorParam) {
      res
        .status(400)
        .type('html')
        .send(renderOAuthCallbackHtml({ ok: false, error: errorParam }, { provider: 'instagram', label: 'Instagram' }));
      return;
    }

    const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
    const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';
    if (!code || !consumeOAuthState(state, cookies[IG_STATE_COOKIE])) {
      res
        .status(400)
        .type('html')
        .send(
          renderOAuthCallbackHtml(
            { ok: false, error: 'Security state check expired or mismatched. Please click Connect Instagram again.' },
            { provider: 'instagram', label: 'Instagram' }
          )
        );
      return;
    }

    const { clientId, clientSecret, configured } = getInstagramCreds();
    if (!configured) {
      res
        .status(400)
        .type('html')
        .send(
          renderOAuthCallbackHtml(
            { ok: false, error: 'Instagram OAuth app credentials are missing on the server.' },
            { provider: 'instagram', label: 'Instagram' }
          )
        );
      return;
    }

    try {
      const form = new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: 'authorization_code',
        redirect_uri: getRedirectUri(IG_CALLBACK_PATH),
        code,
      });
      const tokenRes = await fetch('https://api.instagram.com/oauth/access_token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body: form.toString(),
        signal: AbortSignal.timeout(15000),
      });
      const rawText = await tokenRes.text();
      let tokenJson: { access_token?: string; user_id?: string | number; error_message?: string } = {};
      try {
        tokenJson = JSON.parse(rawText) as typeof tokenJson;
      } catch {
        tokenJson = {};
      }
      if (!tokenRes.ok || !tokenJson.access_token) {
        res
          .status(400)
          .type('html')
          .send(
            renderOAuthCallbackHtml(
              { ok: false, error: tokenJson.error_message || 'Instagram did not return an access token.' },
              { provider: 'instagram', label: 'Instagram' }
            )
          );
        return;
      }

      let accountLabel = 'Instagram account';
      let accountId = tokenJson.user_id ? String(tokenJson.user_id) : undefined;
      try {
        const profileUrl = new URL('https://graph.instagram.com/v21.0/me');
        profileUrl.searchParams.set('fields', 'id,username,name');
        profileUrl.searchParams.set('access_token', tokenJson.access_token);
        const profileRes = await fetch(profileUrl.toString(), {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(15000),
        });
        if (profileRes.ok) {
          const profile = (await profileRes.json()) as { id?: string; username?: string; name?: string };
          if (profile.username) accountLabel = `@${profile.username}`;
          else if (profile.name) accountLabel = profile.name;
          if (profile.id) accountId = String(profile.id);
        }
      } catch {
        // Keep generic label if profile metadata fetch fails transiently
      }

      const sid = saveProviderSession({
        provider: 'instagram',
        accessToken: tokenJson.access_token,
        accountId,
        accountLabel,
      });
      res.cookie(IG_SESSION_COOKIE, sid, cookieOptions('/', SESSION_TTL_MS));
      res
        .status(200)
        .type('html')
        .send(renderOAuthCallbackHtml({ ok: true }, { provider: 'instagram', label: 'Instagram' }));
    } catch {
      res
        .status(500)
        .type('html')
        .send(
          renderOAuthCallbackHtml(
            { ok: false, error: 'Could not reach Instagram token service. Please try again.' },
            { provider: 'instagram', label: 'Instagram' }
          )
        );
    }
  });

  router.get('/api/instagram/media', async (req: Request, res: Response) => {
    const cookies = parseCookies(req.headers.cookie);
    const session = getProviderSession(cookies[IG_SESSION_COOKIE], 'instagram');
    if (!session) {
      res.status(401).json({ error: 'Connect your Instagram account first.' });
      return;
    }
    try {
      const url = new URL('https://graph.instagram.com/v21.0/me/media');
      url.searchParams.set('fields', 'id,caption,media_type,permalink,timestamp');
      url.searchParams.set('limit', '6');
      url.searchParams.set('access_token', session.accessToken);
      const igRes = await fetch(url.toString(), {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(15000),
      });
      const data = (await igRes.json()) as {
        data?: Array<{ id: string; caption?: string; media_type?: string; permalink?: string; timestamp?: string }>;
        error?: { message?: string };
      };
      if (!igRes.ok) {
        res.status(400).json({ error: data.error?.message || 'Could not load recent Instagram posts.' });
        return;
      }
      res.json({ items: Array.isArray(data.data) ? data.data : [] });
    } catch {
      res.status(500).json({ error: 'Network error while reading Instagram media.' });
    }
  });

  router.post('/api/instagram/disconnect', (req: Request, res: Response) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Cross-origin request rejected.' });
      return;
    }
    const cookies = parseCookies(req.headers.cookie);
    deleteProviderSession(cookies[IG_SESSION_COOKIE]);
    res.clearCookie(IG_SESSION_COOKIE, cookieOptions('/'));
    res.json({ ok: true });
  });

  // --- WhatsApp Business (Meta) OAuth 2.0 ---
  router.get('/api/whatsapp/auth/url', (_req: Request, res: Response) => {
    const { clientId, configured } = getWhatsappCreds();
    if (!configured) {
      res.status(400).json({
        error: 'WhatsApp OAuth credentials are not configured yet. Add WHATSAPP_CLIENT_ID and WHATSAPP_CLIENT_SECRET in Settings > Secrets.',
      });
      return;
    }
    const { state, nonce } = createOAuthState();
    const redirectUri = getRedirectUri(WA_CALLBACK_PATH);
    res.cookie(WA_STATE_COOKIE, nonce, cookieOptions(WA_CALLBACK_PATH, 10 * 60 * 1000));

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: WA_SCOPE,
      state,
    });
    res.json({ url: `https://www.facebook.com/v21.0/dialog/oauth?${params.toString()}` });
  });

  router.get([WA_CALLBACK_PATH, `${WA_CALLBACK_PATH}/`], async (req: Request, res: Response) => {
    const cookies = parseCookies(req.headers.cookie);
    res.clearCookie(WA_STATE_COOKIE, cookieOptions(WA_CALLBACK_PATH));

    const errorParam = typeof req.query.error_description === 'string'
      ? req.query.error_description
      : typeof req.query.error === 'string'
        ? req.query.error
        : '';
    if (errorParam) {
      res
        .status(400)
        .type('html')
        .send(renderOAuthCallbackHtml({ ok: false, error: errorParam }, { provider: 'whatsapp', label: 'WhatsApp' }));
      return;
    }

    const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
    const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';
    if (!code || !consumeOAuthState(state, cookies[WA_STATE_COOKIE])) {
      res
        .status(400)
        .type('html')
        .send(
          renderOAuthCallbackHtml(
            { ok: false, error: 'Security state check expired or mismatched. Please click Connect WhatsApp again.' },
            { provider: 'whatsapp', label: 'WhatsApp' }
          )
        );
      return;
    }

    const { clientId, clientSecret, configured } = getWhatsappCreds();
    if (!configured) {
      res
        .status(400)
        .type('html')
        .send(
          renderOAuthCallbackHtml(
            { ok: false, error: 'WhatsApp OAuth app credentials are missing on the server.' },
            { provider: 'whatsapp', label: 'WhatsApp' }
          )
        );
      return;
    }

    try {
      const tokenUrl = new URL('https://graph.facebook.com/v21.0/oauth/access_token');
      tokenUrl.searchParams.set('client_id', clientId);
      tokenUrl.searchParams.set('client_secret', clientSecret);
      tokenUrl.searchParams.set('redirect_uri', getRedirectUri(WA_CALLBACK_PATH));
      tokenUrl.searchParams.set('code', code);

      const tokenRes = await fetch(tokenUrl.toString(), {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(15000),
      });
      const rawText = await tokenRes.text();
      let tokenJson: { access_token?: string; error?: { message?: string } } = {};
      try {
        tokenJson = JSON.parse(rawText) as typeof tokenJson;
      } catch {
        tokenJson = {};
      }
      if (!tokenRes.ok || !tokenJson.access_token) {
        res
          .status(400)
          .type('html')
          .send(
            renderOAuthCallbackHtml(
              { ok: false, error: tokenJson.error?.message || 'Meta did not return a WhatsApp access token.' },
              { provider: 'whatsapp', label: 'WhatsApp' }
            )
          );
        return;
      }

      let accountLabel = 'WhatsApp Business';
      let accountId: string | undefined;
      try {
        const meUrl = new URL('https://graph.facebook.com/v21.0/me');
        meUrl.searchParams.set('fields', 'id,name');
        meUrl.searchParams.set('access_token', tokenJson.access_token);
        const meRes = await fetch(meUrl.toString(), {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(15000),
        });
        if (meRes.ok) {
          const me = (await meRes.json()) as { id?: string; name?: string };
          if (me.name) accountLabel = me.name;
          if (me.id) accountId = String(me.id);
        }
      } catch {
        // Keep generic label
      }

      const sid = saveProviderSession({
        provider: 'whatsapp',
        accessToken: tokenJson.access_token,
        accountId,
        accountLabel,
      });
      res.cookie(WA_SESSION_COOKIE, sid, cookieOptions('/', SESSION_TTL_MS));
      res
        .status(200)
        .type('html')
        .send(renderOAuthCallbackHtml({ ok: true }, { provider: 'whatsapp', label: 'WhatsApp' }));
    } catch {
      res
        .status(500)
        .type('html')
        .send(
          renderOAuthCallbackHtml(
            { ok: false, error: 'Could not reach Meta OAuth service. Please try again.' },
            { provider: 'whatsapp', label: 'WhatsApp' }
          )
        );
    }
  });

  router.post('/api/whatsapp/send-share', async (req: Request, res: Response) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Cross-origin request rejected.' });
      return;
    }
    const cookies = parseCookies(req.headers.cookie);
    const session = getProviderSession(cookies[WA_SESSION_COOKIE], 'whatsapp');
    if (!session) {
      res.status(401).json({ error: 'Connect your WhatsApp Business account first.' });
      return;
    }
    const { phoneNumberId } = getWhatsappCreds();
    if (!phoneNumberId || !/^\d{6,30}$/.test(phoneNumberId)) {
      res.status(400).json({
        error: 'Add a valid numeric WHATSAPP_PHONE_NUMBER_ID secret to send WhatsApp Cloud API messages.',
      });
      return;
    }
    const body = req.body as { to?: unknown; message?: unknown };
    const to = sanitizeWhatsappPhone(body.to);
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    if (!to) {
      res.status(400).json({ error: 'Enter a valid recipient number with country code (8 to 15 digits).' });
      return;
    }
    if (!message || message.length > 1000) {
      res.status(400).json({ error: 'Message text must be between 1 and 1,000 characters.' });
      return;
    }

    try {
      const apiRes = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to,
          type: 'text',
          text: { body: message },
        }),
        signal: AbortSignal.timeout(15000),
      });
      const data = (await apiRes.json()) as { messages?: Array<{ id: string }>; error?: { message?: string } };
      if (!apiRes.ok) {
        res.status(400).json({ error: data.error?.message || 'WhatsApp message could not be sent.' });
        return;
      }
      res.json({ ok: true, messageId: data.messages?.[0]?.id ?? null });
    } catch {
      res.status(500).json({ error: 'Network error while sending WhatsApp message.' });
    }
  });

  router.post('/api/whatsapp/disconnect', (req: Request, res: Response) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Cross-origin request rejected.' });
      return;
    }
    const cookies = parseCookies(req.headers.cookie);
    deleteProviderSession(cookies[WA_SESSION_COOKIE]);
    res.clearCookie(WA_SESSION_COOKIE, cookieOptions('/'));
    res.json({ ok: true });
  });

  // --- ElevenLabs Server-Side Proxy (API key never leaves process.env) ---
  router.get('/api/elevenlabs/voices', async (_req: Request, res: Response) => {
    const apiKey = getElevenLabsKey();
    if (!apiKey) {
      res.status(400).json({
        error: 'ElevenLabs API key is not configured. Add ELEVENLABS_API_KEY in Settings > Secrets.',
      });
      return;
    }
    try {
      const elRes = await trackProviderCall('elevenlabs_tts', () =>
        fetch('https://api.elevenlabs.io/v1/voices', {
          headers: {
            'xi-api-key': apiKey,
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(15000),
        })
      );
      if (!elRes.ok) {
        res.status(elRes.status === 401 ? 401 : 400).json({
          error: elRes.status === 401
            ? 'ElevenLabs rejected the configured API key. Verify ELEVENLABS_API_KEY in Settings > Secrets.'
            : 'Could not load voices from your ElevenLabs account.',
        });
        return;
      }
      const data = (await elRes.json()) as {
        voices?: Array<{ voice_id: string; name: string; category?: string }>;
      };
      const voices = (Array.isArray(data.voices) ? data.voices : []).slice(0, 60).map((v) => ({
        id: String(v.voice_id),
        name: String(v.name || 'Voice'),
        category: String(v.category || 'custom'),
      }));
      res.json({ voices });
    } catch (err) {
      const status = (err as { statusCode?: number })?.statusCode === 503 ? 503 : 500;
      res.status(status).json({
        error: status === 503 && err instanceof Error ? err.message : 'Could not reach ElevenLabs right now.',
      });
    }
  });

  const handleElevenLabsTts = async (req: Request, res: Response) => {
    const apiKey = getElevenLabsKey();
    if (!apiKey) {
      res.status(400).json({
        error: 'ElevenLabs API key is not configured. Add ELEVENLABS_API_KEY in Settings > Secrets.',
      });
      return;
    }
    const body = req.body as { text?: unknown; voiceId?: unknown; stability?: unknown; similarityBoost?: unknown };
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    const defaultVoiceId = process.env.ELEVENLABS_DEFAULT_VOICE_ID?.trim() || '21m00Tcm4TlvDq8ikWAM';
    const rawVoiceId = typeof body.voiceId === 'string' && body.voiceId.trim() ? body.voiceId.trim() : defaultVoiceId;
    const voiceId = isValidElevenLabsVoiceId(rawVoiceId) ? rawVoiceId : '';
    if (!voiceId) {
      res.status(400).json({ error: 'Select a valid ElevenLabs voice before generating audio.' });
      return;
    }
    if (!text || text.length > 4500) {
      res.status(400).json({ error: 'Script text must be between 1 and 4,500 characters.' });
      return;
    }
    const stability = Math.max(0, Math.min(1, Number(body.stability ?? 0.45) || 0.45));
    const similarityBoost = Math.max(0, Math.min(1, Number(body.similarityBoost ?? 0.78) || 0.78));

    try {
      const endpoint = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`;
      const elRes = await trackProviderCall('elevenlabs_tts', () =>
        fetch(endpoint, {
          method: 'POST',
          headers: {
            'xi-api-key': apiKey,
            'Content-Type': 'application/json',
            Accept: 'audio/mpeg',
          },
          body: JSON.stringify({
            text,
            model_id: 'eleven_multilingual_v2',
            voice_settings: {
              stability,
              similarity_boost: similarityBoost,
            },
          }),
          signal: AbortSignal.timeout(40000),
        })
      );
      if (!elRes.ok) {
        const errPayload = (await elRes.json().catch(() => ({}))) as { detail?: { message?: string } | string };
        const detail = typeof errPayload.detail === 'string'
          ? errPayload.detail
          : errPayload.detail?.message;
        res.status(elRes.status === 401 ? 401 : 400).json({
          error: detail || 'ElevenLabs synthesis failed. Check your account voice permissions and character quota.',
        });
        return;
      }
      const audioBuf = Buffer.from(await elRes.arrayBuffer());
      res.json({
        audioBase64: audioBuf.toString('base64'),
        mimeType: 'audio/mpeg',
        voiceId,
      });
    } catch (err) {
      const status = (err as { statusCode?: number })?.statusCode === 503 ? 503 : 500;
      res.status(status).json({
        error: status === 503 && err instanceof Error ? err.message : 'Network error while generating ElevenLabs audio.',
      });
    }
  };

  router.post('/api/elevenlabs/tts', handleElevenLabsTts);
  router.post('/api/integrations/elevenlabs/tts', handleElevenLabsTts);

  return router;
}
