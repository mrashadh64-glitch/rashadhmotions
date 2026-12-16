import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  LogOut,
  MessageCircle,
  Mic,
  RefreshCw,
  Send,
} from 'lucide-react';

interface OAuthAccountStatus {
  configured: boolean;
  connected: boolean;
  redirectUri: string;
  accountLabel: string | null;
  hasPhoneNumberId?: boolean;
}

export interface IntegrationsStatusResponse {
  instagram: OAuthAccountStatus;
  whatsapp: OAuthAccountStatus;
  elevenlabs: {
    configured: boolean;
    connected: boolean;
  };
}

interface InstagramMediaItem {
  id: string;
  caption?: string;
  media_type?: string;
  permalink?: string;
}

interface ConnectedAccountsPanelProps {
  activeProjectName: string;
  ctaKeyword: string;
  onStatusMessage: (msg: string, tone?: 'info' | 'error') => void;
}

export function ConnectedAccountsPanel({
  activeProjectName,
  ctaKeyword,
  onStatusMessage,
}: ConnectedAccountsPanelProps) {
  const [status, setStatus] = useState<IntegrationsStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState<'instagram' | 'whatsapp' | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [igMedia, setIgMedia] = useState<InstagramMediaItem[]>([]);
  const [loadingIgMedia, setLoadingIgMedia] = useState(false);

  const [elVoicesCount, setElVoicesCount] = useState<number | null>(null);
  const [checkingEl, setCheckingEl] = useState(false);

  const [waTo, setWaTo] = useState('');
  const [waMessage, setWaMessage] = useState(
    `New reel ready: ${activeProjectName}. Reply YES for free prompts or comment ${ctaKeyword || 'GUIDE'}.`
  );
  const [sendingWa, setSendingWa] = useState(false);

  const popupRef = useRef<Window | null>(null);
  const pollRef = useRef<number | null>(null);

  const stopPolling = () => {
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  useEffect(() => {
    setWaMessage(
      `New reel ready: ${activeProjectName}. Reply YES for free prompts or comment ${ctaKeyword || 'GUIDE'}.`
    );
  }, [activeProjectName, ctaKeyword]);

  const refreshStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/integrations/status', { credentials: 'include' });
      if (!res.ok) throw new Error('status failed');
      const data = (await res.json()) as IntegrationsStatusResponse;
      setStatus(data);
    } catch {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      setStatus({
        instagram: {
          configured: false,
          connected: false,
          redirectUri: `${origin}/auth/instagram/callback`,
          accountLabel: null,
        },
        whatsapp: {
          configured: false,
          connected: false,
          hasPhoneNumberId: false,
          redirectUri: `${origin}/auth/whatsapp/callback`,
          accountLabel: null,
        },
        elevenlabs: { configured: false, connected: false },
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (popupRef.current && event.source !== popupRef.current) return;
      const data = event.data as { type?: string; provider?: string; error?: string } | null;
      if (!data || (data.provider !== 'instagram' && data.provider !== 'whatsapp')) return;
      stopPolling();
      popupRef.current = null;
      setConnecting(null);
      if (data.type === 'OAUTH_AUTH_SUCCESS') {
        setErrorMsg(null);
        void refreshStatus();
        onStatusMessage(
          `Connected your ${data.provider === 'instagram' ? 'Instagram' : 'WhatsApp Business'} account.`
        );
      } else if (data.type === 'OAUTH_AUTH_ERROR') {
        const text = data.error || `Could not finish ${data.provider} sign-in.`;
        setErrorMsg(text);
        onStatusMessage(text, 'error');
      }
    };
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
      stopPolling();
    };
  }, [onStatusMessage, refreshStatus]);

  const startOAuth = async (provider: 'instagram' | 'whatsapp') => {
    setErrorMsg(null);
    setConnecting(provider);
    try {
      const res = await fetch(`/api/${provider}/auth/url`, { credentials: 'include' });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setConnecting(null);
        const msg = data.error || `Could not start ${provider} sign-in.`;
        setErrorMsg(msg);
        onStatusMessage(msg, 'error');
        return;
      }
      const popup = window.open(data.url, `${provider}_oauth_popup`, 'width=620,height=720');
      if (!popup) {
        setConnecting(null);
        setErrorMsg('Popup was blocked by your browser. Allow popups for this site and click Connect again.');
        return;
      }
      popupRef.current = popup;
      stopPolling();
      pollRef.current = window.setInterval(() => {
        if (!popupRef.current || popupRef.current.closed) {
          stopPolling();
          popupRef.current = null;
          setConnecting(null);
          void refreshStatus();
        }
      }, 500);
    } catch {
      setConnecting(null);
      setErrorMsg(`Network error while contacting ${provider} sign-in route.`);
    }
  };

  const disconnectOAuth = async (provider: 'instagram' | 'whatsapp') => {
    setErrorMsg(null);
    try {
      await fetch(`/api/${provider}/disconnect`, { method: 'POST', credentials: 'include' });
      if (provider === 'instagram') setIgMedia([]);
      await refreshStatus();
      onStatusMessage(
        `Disconnected ${provider === 'instagram' ? 'Instagram' : 'WhatsApp Business'} from this session.`
      );
    } catch {
      setErrorMsg(`Could not disconnect ${provider}.`);
    }
  };

  const copyUrl = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
      onStatusMessage('Copied callback URL.');
    } catch {
      onStatusMessage('Select and copy the callback URL manually.', 'error');
    }
  };

  const handleLoadInstagramMedia = async () => {
    setLoadingIgMedia(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/instagram/media', { credentials: 'include' });
      const data = (await res.json()) as { items?: InstagramMediaItem[]; error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not load recent Instagram media.');
        return;
      }
      setIgMedia(data.items ?? []);
    } catch {
      setErrorMsg('Network error loading Instagram posts.');
    } finally {
      setLoadingIgMedia(false);
    }
  };

  const handleCheckElevenLabs = async () => {
    setCheckingEl(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/elevenlabs/voices');
      const data = (await res.json()) as { voices?: Array<{ id: string }>; error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not fetch ElevenLabs voices.');
        setElVoicesCount(null);
        return;
      }
      const count = data.voices?.length ?? 0;
      setElVoicesCount(count);
      onStatusMessage(`ElevenLabs ready: found ${count} voice${count === 1 ? '' : 's'} in your account.`);
    } catch {
      setErrorMsg('Network error checking ElevenLabs voices.');
    } finally {
      setCheckingEl(false);
    }
  };

  const handleSendWhatsapp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingWa(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/whatsapp/send-share', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: waTo, message: waMessage }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not send WhatsApp message.');
        return;
      }
      onStatusMessage('Sent WhatsApp share message.');
      setWaTo('');
    } catch {
      setErrorMsg('Network error sending WhatsApp message.');
    } finally {
      setSendingWa(false);
    }
  };

  const ig = status?.instagram;
  const wa = status?.whatsapp;
  const el = status?.elevenlabs;

  return (
    <section
      id="connected-accounts-panel"
      data-testid="connected-accounts-panel"
      className="rounded-xl border border-white/12 bg-[#111317] p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
        <div>
          <h2 className="text-base font-semibold text-[#F5F6F3]">
            Connected creator accounts
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[#A1A6B3]">
            Connect Instagram, ElevenLabs, and WhatsApp Business securely on the server. All tokens and API keys stay in environment secrets and protected session cookies — never inside browser storage.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refreshStatus()}
          disabled={loading}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs font-medium text-[#D5D9E2] hover:border-white/35 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Refresh
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg border border-red-400/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200"
        >
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4">
        {/* Instagram */}
        <div
          data-testid="account-card-instagram"
          className="rounded-lg border border-white/10 bg-[#090A0C] p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#2F50FF]/18 text-[#9DB0FF]">
                <Camera className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#F5F6F3]">Instagram Business / Creator</p>
                <p className="text-[11px] text-[#9CA3AF]">
                  {ig?.connected
                    ? `Connected as ${ig.accountLabel || 'Instagram account'}`
                    : ig?.configured
                      ? 'Ready to authorize via Meta Instagram Login'
                      : 'Add INSTAGRAM_CLIENT_ID and INSTAGRAM_CLIENT_SECRET in environment secrets'}
                </p>
              </div>
            </div>
            {ig?.connected ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleLoadInstagramMedia()}
                  disabled={loadingIgMedia}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs font-medium text-[#F5F6F3] hover:border-[#C6F432] cursor-pointer"
                >
                  {loadingIgMedia ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
                  Recent posts
                </button>
                <button
                  type="button"
                  onClick={() => void disconnectOAuth('instagram')}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs text-[#A1A6B3] hover:border-red-400/50 hover:text-red-300 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  Disconnect
                </button>
              </div>
            ) : (
              <button
                type="button"
                data-testid="instagram-connect-btn"
                disabled={connecting !== null || !ig?.configured}
                onClick={() => void startOAuth('instagram')}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#C6F432] px-3.5 text-xs font-bold text-[#0B0C1E] hover:bg-[#D5FF6B] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                {connecting === 'instagram' ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
                Connect Instagram
              </button>
            )}
          </div>
          {!ig?.connected && ig?.redirectUri && (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <code
                data-testid="instagram-callback-uri"
                className="flex-1 overflow-x-auto rounded border border-white/10 bg-[#111317] px-2.5 py-1.5 font-mono text-[11px] text-[#D5D9E2] whitespace-nowrap"
              >
                {ig.redirectUri}
              </code>
              <button
                type="button"
                onClick={() => void copyUrl('ig', ig.redirectUri)}
                className="inline-flex min-h-[32px] shrink-0 items-center justify-center gap-1 rounded border border-white/15 px-2.5 text-[11px] text-[#E5E7EB] hover:border-[#C6F432] cursor-pointer"
              >
                {copiedKey === 'ig' ? <Check className="h-3 w-3 text-[#C6F432]" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
                {copiedKey === 'ig' ? 'Copied' : 'Copy URI'}
              </button>
            </div>
          )}
          {igMedia.length > 0 && (
            <div className="divide-y divide-white/8 rounded border border-white/10 bg-[#111317]">
              {igMedia.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
                  <span className="truncate text-[#E5E7EB]">
                    {item.caption || `${item.media_type || 'Post'} #${item.id}`}
                  </span>
                  {item.permalink && (
                    <a
                      href={item.permalink}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 text-[11px] text-[#C6F432] hover:underline"
                    >
                      Open
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ElevenLabs */}
        <div
          data-testid="account-card-elevenlabs"
          className="rounded-lg border border-white/10 bg-[#090A0C] p-4 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#C6F432]/16 text-[#C6F432]">
                <Mic className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#F5F6F3]">ElevenLabs Voice</p>
                <p className="text-[11px] text-[#9CA3AF]">
                  {el?.configured
                    ? elVoicesCount !== null
                      ? `Connected · ${elVoicesCount} voices available in the Voice tab`
                      : 'API key detected on server · switch to ElevenLabs inside the Voice tab'
                    : 'Add ELEVENLABS_API_KEY in environment secrets (server-side proxy only)'}
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="elevenlabs-check-btn"
              disabled={checkingEl || !el?.configured}
              onClick={() => void handleCheckElevenLabs()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs font-semibold text-[#F5F6F3] hover:border-[#C6F432] hover:text-[#C6F432] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              {checkingEl ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
              {el?.configured ? 'Verify voices' : 'Waiting for secret'}
            </button>
          </div>
          <p className="text-[11px] text-[#7D8594]">
            You can also upload any downloaded ElevenLabs MP3 or WAV directly on the Voice screen completely offline.
          </p>
        </div>

        {/* WhatsApp Business */}
        <div
          data-testid="account-card-whatsapp"
          className="rounded-lg border border-white/10 bg-[#090A0C] p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/18 text-emerald-300">
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#F5F6F3]">WhatsApp Business Cloud</p>
                <p className="text-[11px] text-[#9CA3AF]">
                  {wa?.connected
                    ? `Connected as ${wa.accountLabel || 'WhatsApp Business'}`
                    : wa?.configured
                      ? 'Ready to authorize via Meta Business Login'
                      : 'Add WHATSAPP_CLIENT_ID, WHATSAPP_CLIENT_SECRET, and WHATSAPP_PHONE_NUMBER_ID in secrets'}
                </p>
              </div>
            </div>
            {wa?.connected ? (
              <button
                type="button"
                onClick={() => void disconnectOAuth('whatsapp')}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs text-[#A1A6B3] hover:border-red-400/50 hover:text-red-300 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Disconnect
              </button>
            ) : (
              <button
                type="button"
                data-testid="whatsapp-connect-btn"
                disabled={connecting !== null || !wa?.configured}
                onClick={() => void startOAuth('whatsapp')}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#C6F432] px-3.5 text-xs font-bold text-[#0B0C1E] hover:bg-[#D5FF6B] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                {connecting === 'whatsapp' ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
                Connect WhatsApp
              </button>
            )}
          </div>
          {!wa?.connected && wa?.redirectUri && (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <code
                data-testid="whatsapp-callback-uri"
                className="flex-1 overflow-x-auto rounded border border-white/10 bg-[#111317] px-2.5 py-1.5 font-mono text-[11px] text-[#D5D9E2] whitespace-nowrap"
              >
                {wa.redirectUri}
              </code>
              <button
                type="button"
                onClick={() => void copyUrl('wa', wa.redirectUri)}
                className="inline-flex min-h-[32px] shrink-0 items-center justify-center gap-1 rounded border border-white/15 px-2.5 text-[11px] text-[#E5E7EB] hover:border-[#C6F432] cursor-pointer"
              >
                {copiedKey === 'wa' ? <Check className="h-3 w-3 text-[#C6F432]" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
                {copiedKey === 'wa' ? 'Copied' : 'Copy URI'}
              </button>
            </div>
          )}
          {wa?.connected && (
            <form onSubmit={(e) => void handleSendWhatsapp(e)} className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-12">
              <input
                type="tel"
                required
                value={waTo}
                onChange={(e) => setWaTo(e.target.value)}
                placeholder="Recipient e.g. 919876543210"
                className="sm:col-span-4 min-h-[36px] rounded border border-white/12 bg-[#111317] px-2.5 font-mono text-xs text-[#F5F6F3] placeholder:text-[#6B7280]"
              />
              <input
                type="text"
                required
                value={waMessage}
                onChange={(e) => setWaMessage(e.target.value)}
                className="sm:col-span-6 min-h-[36px] rounded border border-white/12 bg-[#111317] px-2.5 text-xs text-[#F5F6F3]"
              />
              <button
                type="submit"
                disabled={sendingWa}
                className="sm:col-span-2 inline-flex min-h-[36px] items-center justify-center gap-1 rounded bg-emerald-400 px-3 text-xs font-bold text-[#090A0C] hover:bg-emerald-300 disabled:opacity-45 cursor-pointer"
              >
                {sendingWa ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Send className="h-3.5 w-3.5" aria-hidden="true" />}
                Send
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
