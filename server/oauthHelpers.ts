import crypto from 'node:crypto';

const DEFAULT_STATE_TTL_MS = 10 * 60 * 1000;
const DEFAULT_SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_PENDING_STATES = 1000;
const MAX_SESSIONS = 1000;

interface PendingOAuthState {
  nonceHash: Buffer;
  expiresAt: number;
}

interface StoredOAuthSession {
  accessToken: string;
  scope: string;
  expiresAt: number;
}

const globalOAuthStore = globalThis as typeof globalThis & {
  __rmsOAuthStates?: Map<string, PendingOAuthState>;
  __rmsGithubSessions?: Map<string, StoredOAuthSession>;
};

const pendingStates = (globalOAuthStore.__rmsOAuthStates ??= new Map<string, PendingOAuthState>());
const sessions = (globalOAuthStore.__rmsGithubSessions ??= new Map<string, StoredOAuthSession>());

function sha256(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

function pruneExpired<T extends { expiresAt: number }>(map: Map<string, T>, maxEntries: number): void {
  const now = Date.now();
  for (const [key, entry] of map.entries()) {
    if (entry.expiresAt <= now) {
      map.delete(key);
    }
  }
  while (map.size >= maxEntries) {
    const oldestKey = map.keys().next().value;
    if (!oldestKey) break;
    map.delete(oldestKey);
  }
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  const parts = cookieHeader.split(';');
  for (const rawPart of parts) {
    const eqIndex = rawPart.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = rawPart.slice(0, eqIndex).trim();
    const rawVal = rawPart.slice(eqIndex + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(rawVal);
    } catch {
      out[key] = rawVal;
    }
  }
  return out;
}

export function getAppUrl(envAppUrl: string | undefined = process.env.APP_URL, port: number | string = process.env.PORT || 3000): string {
  const trimmed = (envAppUrl ?? '').trim().replace(/\/+$/, '');
  if (trimmed && trimmed !== 'MY_APP_URL') {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`;
      }
    } catch {
      // Fall through to localhost fallback for local unit execution
    }
  }
  return `http://localhost:${port}`;
}

export function getExpectedOrigin(envAppUrl?: string, port?: number | string): string {
  return new URL(getAppUrl(envAppUrl, port)).origin;
}

export function getRedirectUri(callbackPath = '/auth/callback', envAppUrl?: string, port?: number | string): string {
  const normalizedPath = callbackPath.startsWith('/') ? callbackPath : `/${callbackPath}`;
  return `${getAppUrl(envAppUrl, port)}${normalizedPath}`;
}

export function isAllowedRequestOrigin(originHeader: string | undefined, expectedOrigin: string = getExpectedOrigin()): boolean {
  if (!originHeader || typeof originHeader !== 'string') return false;
  const trimmed = originHeader.trim();
  if (!trimmed) return false;
  try {
    return new URL(trimmed).origin === expectedOrigin && trimmed === expectedOrigin;
  } catch {
    return false;
  }
}

export function createOAuthState(ttlMs = DEFAULT_STATE_TTL_MS): { state: string; nonce: string } {
  pruneExpired(pendingStates, MAX_PENDING_STATES);
  const state = crypto.randomBytes(24).toString('base64url');
  const nonce = crypto.randomBytes(24).toString('base64url');
  pendingStates.set(state, {
    nonceHash: sha256(nonce),
    expiresAt: Date.now() + ttlMs,
  });
  return { state, nonce };
}

export function consumeOAuthState(state: string | undefined, nonceCookie: string | undefined): boolean {
  if (!state || !nonceCookie) return false;
  const record = pendingStates.get(state);
  pendingStates.delete(state); // Always single-use
  if (!record || record.expiresAt <= Date.now()) return false;
  const candidateHash = sha256(nonceCookie);
  if (candidateHash.length !== record.nonceHash.length) return false;
  return crypto.timingSafeEqual(candidateHash, record.nonceHash);
}

export function saveSessionToken(accessToken: string, scope = '', ttlMs = DEFAULT_SESSION_TTL_MS): string {
  pruneExpired(sessions, MAX_SESSIONS);
  const sessionId = crypto.randomBytes(32).toString('base64url');
  sessions.set(sessionId, {
    accessToken,
    scope,
    expiresAt: Date.now() + ttlMs,
  });
  return sessionId;
}

export function getSessionToken(sessionId: string | undefined): StoredOAuthSession | null {
  if (!sessionId) return null;
  const record = sessions.get(sessionId);
  if (!record) return null;
  if (record.expiresAt <= Date.now()) {
    sessions.delete(sessionId);
    return null;
  }
  return record;
}

export function deleteSessionToken(sessionId: string | undefined): void {
  if (!sessionId) return;
  sessions.delete(sessionId);
}

export function isValidGithubSegment(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9._-]{1,100}$/.test(value) && value !== '.' && value !== '..';
}

export function isValidGithubBranch(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 120) return false;
  if (trimmed.startsWith('/') || trimmed.endsWith('/') || trimmed.includes('..') || trimmed.includes('\\') || /\s/.test(trimmed)) {
    return false;
  }
  return /^[A-Za-z0-9._/-]+$/.test(trimmed);
}

export function sanitizeGithubRepoPath(rawPath: unknown): string | null {
  if (typeof rawPath !== 'string') return null;
  const trimmed = rawPath.trim();
  if (!trimmed || trimmed.length > 220) return null;
  if (trimmed.startsWith('/') || trimmed.endsWith('/') || trimmed.includes('\\') || trimmed.includes('\0')) {
    return null;
  }
  const segments = trimmed.split('/');
  if (segments.some((seg) => !seg || seg === '.' || seg === '..' || !/^[A-Za-z0-9._-]+$/.test(seg))) {
    return null;
  }
  return segments.join('/');
}

function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isValidElevenLabsVoiceId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(value.trim());
}

export function sanitizeWhatsappPhone(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const digits = value.replace(/[\s+().-]+/g, '');
  if (!/^\d{8,15}$/.test(digits)) return null;
  return digits;
}

export function renderOAuthCallbackHtml(
  result: { ok: true } | { ok: false; error: string },
  options?: { provider?: string; label?: string }
): string {
  const provider = options?.provider;
  const label = options?.label || 'GitHub';
  const payload = result.ok
    ? provider
      ? { type: 'OAUTH_AUTH_SUCCESS', provider }
      : { type: 'OAUTH_AUTH_SUCCESS' }
    : provider
      ? { type: 'OAUTH_AUTH_ERROR', provider, error: result.error.slice(0, 180) }
      : { type: 'OAUTH_AUTH_ERROR', error: result.error.slice(0, 180) };
  const serializedPayload = JSON.stringify(payload).replace(/</g, '\\u003c');
  const heading = escapeHtmlText(result.ok ? `${label} connected` : `${label} sign-in cancelled`);
  const note = result.ok
    ? 'Returning to Rashadh Motion Studio. This window will close automatically.'
    : escapeHtmlText(result.error.slice(0, 180));

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${heading}</title>
  <style>
    body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0b0c;color:#f4f4f5;font-family:system-ui,-apple-system,sans-serif;padding:24px;}
    .card{max-width:380px;border:1px solid #27272a;background:#141416;padding:24px;}
    h1{margin:0 0 8px;font-size:16px;font-weight:700;}
    p{margin:0;font-size:13px;line-height:1.5;color:#a1a1aa;}
  </style>
</head>
<body>
  <div class="card">
    <h1>${heading}</h1>
    <p>${note}</p>
  </div>
  <script>
    (function(){
      var msg = ${serializedPayload};
      try {
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(msg, window.location.origin);
        }
      } catch (e) {}
      setTimeout(function(){ window.close(); }, 180);
    })();
  </script>
</body>
</html>`;
}
