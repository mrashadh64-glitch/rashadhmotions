export interface ClientRuntimeErrorEntry {
  id: string;
  timestampMs: number;
  kind: 'runtime_error' | 'unhandled_rejection' | 'react_boundary';
  message: string;
  source: string;
  routeHash: string;
}

const MAX_CLIENT_ERRORS = 40;
const clientErrorBuffer: ClientRuntimeErrorEntry[] = [];
let collectorsInstalled = false;

function redactSensitiveTokens(text: string): string {
  return text
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_API_KEY]')
    .replace(/sk_(?:live|test)_[0-9A-Za-z]{16,}/g, '[REDACTED_STRIPE_KEY]')
    .slice(0, 320);
}

export function getClientTelemetryErrors(): ClientRuntimeErrorEntry[] {
  return [...clientErrorBuffer];
}

export function clearClientTelemetryErrors(): void {
  clientErrorBuffer.length = 0;
}

export function recordClientRuntimeError(params: {
  kind: ClientRuntimeErrorEntry['kind'];
  message: string;
  source?: string;
}): void {
  const cleanMessage = redactSensitiveTokens(params.message || 'Unknown client runtime error');
  const cleanSource = redactSensitiveTokens(params.source || 'window').slice(0, 140);
  const routeHash =
    typeof window !== 'undefined' ? (window.location.hash || '#/').slice(0, 80) : '#/';

  const entry: ClientRuntimeErrorEntry = {
    id: `cli-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestampMs: Date.now(),
    kind: params.kind,
    message: cleanMessage,
    source: cleanSource,
    routeHash,
  };

  clientErrorBuffer.unshift(entry);
  if (clientErrorBuffer.length > MAX_CLIENT_ERRORS) {
    clientErrorBuffer.length = MAX_CLIENT_ERRORS;
  }

  if (typeof fetch === 'function') {
    void fetch('/api/telemetry/client-error', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: entry.kind,
        message: entry.message,
        source: entry.source,
        routeHash: entry.routeHash,
      }),
    }).catch(() => {
      // Non-blocking diagnostic telemetry
    });
  }
}

export function installClientErrorCollectors(): void {
  if (collectorsInstalled || typeof window === 'undefined') return;
  collectorsInstalled = true;

  window.addEventListener('error', (event) => {
    const msg = event.message || event.error?.message || 'Uncaught runtime error';
    const src = event.filename ? `${event.filename}:${event.lineno || 0}` : 'window.onerror';
    recordClientRuntimeError({
      kind: 'runtime_error',
      message: String(msg),
      source: src,
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const msg =
      reason instanceof Error
        ? reason.message
        : typeof reason === 'string'
          ? reason
          : 'Unhandled promise rejection';
    recordClientRuntimeError({
      kind: 'unhandled_rejection',
      message: String(msg),
      source: 'unhandledrejection',
    });
  });
}
