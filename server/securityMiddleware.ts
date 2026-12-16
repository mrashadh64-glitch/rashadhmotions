import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import type { NextFunction, Request, Response } from 'express';

export type SecurityEventLevel = 'info' | 'warn' | 'critical';
export type SecurityEventCategory =
  | 'auth'
  | 'rate_limit'
  | 'webhook'
  | 'ssrf'
  | 'error'
  | 'admin'
  | 'ws';

export interface SecurityEventEntry {
  id: string;
  timestampMs: number;
  level: SecurityEventLevel;
  category: SecurityEventCategory;
  summary: string;
  path: string;
}

interface SecurityTelemetryState {
  startedAtMs: number;
  totalApiRequests: number;
  rateLimitBlocks: number;
  authRejections: number;
  webhookRejections: number;
  ssrfBlocks: number;
  upstreamErrors: number;
  events: SecurityEventEntry[];
}

const MAX_EVENTS = 150;
const FIREBASE_PROJECT_ID = 'robotic-works-h4cnq';
const SUPER_ADMIN_EMAIL = 'mrashadh64@gmail.com';
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

const globalSecStore = globalThis as typeof globalThis & {
  __techmanSecTelemetry?: SecurityTelemetryState;
  __techmanRateBuckets?: Map<string, Map<string, number[]>>;
  __techmanGoogleCerts?: { certs: Record<string, string>; expiresAtMs: number };
};

const telemetryState: SecurityTelemetryState = (globalSecStore.__techmanSecTelemetry ??= {
  startedAtMs: Date.now(),
  totalApiRequests: 0,
  rateLimitBlocks: 0,
  authRejections: 0,
  webhookRejections: 0,
  ssrfBlocks: 0,
  upstreamErrors: 0,
  events: [],
});

const rateBuckets = (globalSecStore.__techmanRateBuckets ??= new Map<
  string,
  Map<string, number[]>
>());

export function recordSecurityEvent(
  level: SecurityEventLevel,
  category: SecurityEventCategory,
  summary: string,
  path = ''
): void {
  if (category === 'rate_limit') telemetryState.rateLimitBlocks += 1;
  if (category === 'auth') telemetryState.authRejections += 1;
  if (category === 'webhook') telemetryState.webhookRejections += 1;
  if (category === 'ssrf') telemetryState.ssrfBlocks += 1;
  if (category === 'error') telemetryState.upstreamErrors += 1;

  const entry: SecurityEventEntry = {
    id: `sec-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    timestampMs: Date.now(),
    level,
    category,
    summary: summary.slice(0, 220),
    path: path.slice(0, 120),
  };

  telemetryState.events.unshift(entry);
  if (telemetryState.events.length > MAX_EVENTS) {
    telemetryState.events.length = MAX_EVENTS;
  }
}

export function trackApiRequestCounter(): void {
  telemetryState.totalApiRequests += 1;
}

export function getSecurityOverviewSnapshot() {
  return {
    startedAtMs: telemetryState.startedAtMs,
    uptimeSec: Math.floor((Date.now() - telemetryState.startedAtMs) / 1000),
    counters: {
      totalApiRequests: telemetryState.totalApiRequests,
      rateLimitBlocks: telemetryState.rateLimitBlocks,
      authRejections: telemetryState.authRejections,
      webhookRejections: telemetryState.webhookRejections,
      ssrfBlocks: telemetryState.ssrfBlocks,
      upstreamErrors: telemetryState.upstreamErrors,
    },
    recentEvents: [...telemetryState.events].slice(0, 60),
    headersActive: [
      'X-Content-Type-Options: nosniff',
      'Referrer-Policy: strict-origin-when-cross-origin',
      'Permissions-Policy: camera=(), microphone=(self), geolocation=()',
      'X-Powered-By: disabled',
    ],
  };
}

export function securityHeadersMiddleware(
  _req: Request,
  res: Response,
  next: NextFunction
): void {
  // Keep frame embedding compatible with AI Studio preview while hardening MIME/referrer/device APIs
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=()');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  next();
}

export function getClientKey(req: Request): string {
  const ip = (req.ip || req.socket.remoteAddress || 'unknown').trim();
  return ip.slice(0, 64);
}

export function createRateLimiter(options: {
  name: string;
  maxRequests: number;
  windowMs: number;
}) {
  const { name, maxRequests, windowMs } = options;
  if (!rateBuckets.has(name)) {
    rateBuckets.set(name, new Map());
  }
  const bucket = rateBuckets.get(name)!;

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const key = getClientKey(req);
    const cutoff = now - windowMs;

    // Periodic bounded cleanup if bucket grows large
    if (bucket.size > 4000) {
      for (const [k, stamps] of bucket.entries()) {
        if (stamps.length === 0 || stamps[stamps.length - 1] <= cutoff) {
          bucket.delete(k);
        }
      }
      while (bucket.size > 4000) {
        const oldestKey = bucket.keys().next().value;
        if (!oldestKey) break;
        bucket.delete(oldestKey);
      }
    }

    const existing = bucket.get(key) ?? [];
    const recent = existing.filter((t) => t > cutoff);

    if (recent.length >= maxRequests) {
      const oldestRecent = recent[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldestRecent + windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      recordSecurityEvent(
        'warn',
        'rate_limit',
        `Rate limit exceeded (${name}: ${recent.length}/${maxRequests} per ${Math.round(windowMs / 1000)}s)`,
        req.originalUrl
      );
      res.status(429).json({
        error: `Too many requests on ${name}. Please wait ${retryAfterSec}s before retrying.`,
      });
      return;
    }

    recent.push(now);
    bucket.set(key, recent);
    next();
  };
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.replace(/^::ffff:/i, '').trim();
  const ver = net.isIP(clean);
  if (ver === 4) {
    const parts = clean.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a === 169 && b === 254) return true; // Link-local & cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true; // Multicast / reserved
    return false;
  }
  if (ver === 6) {
    const lower = clean.toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // ULA
    if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) {
      return true; // Link-local
    }
    return false;
  }
  return true;
}

export function validateExternalHttpsUrl(rawUrl: string): { ok: true; url: URL } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 512) {
    return { ok: false, error: 'URL must be between 1 and 512 characters.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Malformed external URL.' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Only HTTPS outbound URLs are permitted.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Embedded URL credentials are forbidden.' };
  }
  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    return { ok: false, error: 'Internal or loopback hostnames are not permitted.' };
  }
  if (net.isIP(host) && isPrivateOrReservedIp(host)) {
    return { ok: false, error: 'Private or reserved IP ranges are blocked.' };
  }
  return { ok: true, url: parsed };
}

export async function assertSafeOutboundUrl(rawUrl: string): Promise<URL> {
  const check = validateExternalHttpsUrl(rawUrl);
  if (!check.ok) {
    recordSecurityEvent('warn', 'ssrf', `Blocked unsafe outbound URL: ${check.error}`, rawUrl);
    throw new Error(check.error);
  }
  const host = check.url.hostname;
  if (!net.isIP(host)) {
    const records = await dns.lookup(host, { all: true });
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        recordSecurityEvent('critical', 'ssrf', `Blocked DNS resolution to private IP for host ${host}`, rawUrl);
        throw new Error('Target hostname resolved to a private or reserved network address.');
      }
    }
  }
  return check.url;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return JSON.parse(Buffer.from(normalized + pad, 'base64').toString('utf8')) as T;
}

async function fetchGooglePublicCerts(): Promise<Record<string, string>> {
  const cached = globalSecStore.__techmanGoogleCerts;
  if (cached && cached.expiresAtMs > Date.now() + 30_000) {
    return cached.certs;
  }
  const res = await fetch(GOOGLE_CERTS_URL, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    throw new Error('Unable to fetch Firebase verification certificates.');
  }
  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlSec = maxAgeMatch ? Math.min(3600, Math.max(60, Number(maxAgeMatch[1]))) : 300;
  globalSecStore.__techmanGoogleCerts = {
    certs,
    expiresAtMs: Date.now() + ttlSec * 1000,
  };
  return certs;
}

export interface VerifiedFirebaseClaims {
  uid: string;
  email: string;
  emailVerified: boolean;
}

export async function verifyFirebaseIdToken(token: string): Promise<VerifiedFirebaseClaims> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed bearer token.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token signature algorithm.');
  }

  const certs = await fetchGooglePublicCerts();
  const pem = certs[header.kid];
  if (!pem) {
    throw new Error('Unknown Firebase signing key.');
  }

  const normalizedSig = sigB64.replace(/-/g, '+').replace(/_/g, '/');
  const sigPad = normalizedSig.length % 4 === 0 ? '' : '='.repeat(4 - (normalizedSig.length % 4));
  const signature = Buffer.from(normalizedSig + sigPad, 'base64');

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  if (!verifier.verify(pem, signature)) {
    throw new Error('Invalid Firebase token signature.');
  }

  const payload = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  }>(payloadB64);

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== FIREBASE_PROJECT_ID) {
    throw new Error('Token audience mismatch.');
  }
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
    throw new Error('Token issuer mismatch.');
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Missing subject claim.');
  }
  if (!Number.isFinite(payload.exp) || (payload.exp ?? 0) <= nowSec) {
    throw new Error('Token has expired.');
  }
  if (!Number.isFinite(payload.iat) || (payload.iat ?? 0) > nowSec + 300) {
    throw new Error('Invalid token issued-at timestamp.');
  }

  return {
    uid: payload.sub,
    email: String(payload.email || '').trim().toLowerCase(),
    emailVerified: Boolean(payload.email_verified),
  };
}

export async function requireSuperAdminMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = String(req.headers.authorization || '').trim();
  if (!authHeader.startsWith('Bearer ')) {
    recordSecurityEvent('warn', 'auth', 'Missing Bearer token on admin endpoint', req.originalUrl);
    res.status(401).json({ error: 'Super Admin authentication required.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  try {
    const claims = await verifyFirebaseIdToken(token);
    if (!claims.emailVerified || claims.email !== SUPER_ADMIN_EMAIL) {
      recordSecurityEvent(
        'critical',
        'auth',
        'Non-admin account attempted Super Admin API access',
        req.originalUrl
      );
      res.status(403).json({ error: 'Forbidden: Super Admin privilege required.' });
      return;
    }
    (req as Request & { adminClaims?: VerifiedFirebaseClaims }).adminClaims = claims;
    next();
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Token verification failed';
    recordSecurityEvent('warn', 'auth', `Admin token rejected: ${reason}`, req.originalUrl);
    res.status(401).json({ error: 'Invalid or expired Super Admin session token.' });
  }
}

export interface VerifiedUserRequestClaims extends VerifiedFirebaseClaims {
  isSuperAdmin: boolean;
}

export async function requireVerifiedUserMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = String(req.headers.authorization || '').trim();
  if (!authHeader.startsWith('Bearer ')) {
    recordSecurityEvent('warn', 'auth', 'Missing Bearer token on protected AI route', req.originalUrl);
    res.status(401).json({ error: 'Authentication required. Please sign in with your verified account.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  try {
    const claims = await verifyFirebaseIdToken(token);
    if (!claims.emailVerified) {
      recordSecurityEvent('warn', 'auth', 'Unverified email blocked from AI route', req.originalUrl);
      res.status(403).json({ error: 'Please verify your email address before using Claude AI tools.' });
      return;
    }
    (req as Request & { userClaims?: VerifiedUserRequestClaims }).userClaims = {
      ...claims,
      isSuperAdmin: claims.email === SUPER_ADMIN_EMAIL,
    };
    next();
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Token verification failed';
    recordSecurityEvent('warn', 'auth', `User token rejected: ${reason}`, req.originalUrl);
    res.status(401).json({ error: 'Invalid or expired session token. Please sign in again.' });
  }
}

export function sanitizeSvgMarkup(rawSvg: string): string {
  if (!rawSvg) return '';
  return rawSvg
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript\s*:/gi, 'blocked:')
    .replace(/data\s*:\s*text\/html/gi, 'blocked:');
}
