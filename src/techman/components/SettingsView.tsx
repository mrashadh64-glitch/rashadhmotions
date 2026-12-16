import { useEffect, useState } from 'react';
import { Cpu, Server, ShieldCheck, Sliders } from 'lucide-react';
import { ConnectedAccountsPanel } from '../../reelMaker/components/ConnectedAccountsPanel';
import { GitHubSyncPanel } from '../../reelMaker/components/GitHubSyncPanel';
import { DEFAULT_BRAND_SETTINGS, createSeedProject } from '../../reelMaker/rules';
import type {
  AiProviderConfig,
  ServerIntegrationSnapshot,
  StudioSectionId,
  WorkspacePreferences,
} from '../types';

interface PublicProviderSummary {
  id: string;
  name: string;
  vendor: string;
  model: string;
  category: string;
  configured: boolean;
  enabled: boolean;
  lastStatus: 'idle' | 'healthy' | 'degraded' | 'offline' | 'disabled';
}

interface ClaudePublicStatusSnapshot {
  configured: boolean;
  enabled: boolean;
  activeModel: string;
  lastStatus: string;
  lastError: string | null;
  models: Array<{
    id: string;
    label: string;
    tier: string;
    inputPerMillionUsd: number;
    outputPerMillionUsd: number;
    supportsVision: boolean;
  }>;
}

interface SettingsViewProps {
  providers: AiProviderConfig[];
  onUpdateProvider: (id: AiProviderConfig['id'], patch: Partial<AiProviderConfig>) => void;
  workspacePrefs: WorkspacePreferences;
  onUpdateWorkspacePrefs: (next: WorkspacePreferences) => void;
  serverSnapshot: ServerIntegrationSnapshot;
  onNavigate: (section: StudioSectionId) => void;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

export function SettingsView({
  providers,
  onUpdateProvider,
  workspacePrefs,
  onUpdateWorkspacePrefs,
  serverSnapshot,
  onNavigate,
  onNotify,
}: SettingsViewProps) {
  const [tab, setTab] = useState<'providers' | 'accounts' | 'preferences'>('providers');
  const [registrySummary, setRegistrySummary] = useState<PublicProviderSummary[]>([]);
  const [claudeStatus, setClaudeStatus] = useState<ClaudePublicStatusSnapshot | null>(null);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      fetch('/api/providers/public').then((res) => (res.ok ? res.json() : null)),
      fetch('/api/claude/status').then((res) => (res.ok ? res.json() : null)),
    ])
      .then(([provRes, claudeRes]) => {
        if (!active) return;
        if (provRes.status === 'fulfilled' && Array.isArray(provRes.value?.providers)) {
          setRegistrySummary(provRes.value.providers as PublicProviderSummary[]);
        }
        if (claudeRes.status === 'fulfilled' && claudeRes.value?.activeModel) {
          setClaudeStatus(claudeRes.value as ClaudePublicStatusSnapshot);
        }
      })
      .catch(() => {
        // Offline / fallback handled gracefully
      });
    return () => {
      active = false;
    };
  }, []);

  const getProviderStatus = (provider: AiProviderConfig): { label: string; connected: boolean } => {
    if (provider.serverStatusKey === 'claude') {
      const reg = registrySummary.find((p) => p.id === 'anthropic_claude');
      const enabled = claudeStatus ? claudeStatus.enabled : reg ? reg.enabled : true;
      if (!enabled) {
        return { label: 'Paused by Super Admin', connected: false };
      }
      const configured = Boolean(claudeStatus?.configured || serverSnapshot.claudeConfigured);
      return configured
        ? {
            label: `Connected via server proxy (${claudeStatus?.activeModel ?? provider.defaultModel})`,
            connected: true,
          }
        : { label: 'Server secret not set (ANTHROPIC_API_KEY)', connected: false };
    }
    if (provider.serverStatusKey === 'gemini') {
      const reg = registrySummary.find((p) => p.id === 'gemini_text_vision');
      if (reg && !reg.enabled) {
        return { label: 'Paused by Super Admin', connected: false };
      }
      return serverSnapshot.geminiConfigured
        ? {
            label: `Connected via server proxy${reg ? ` (${reg.lastStatus})` : ''}`,
            connected: true,
          }
        : { label: 'Server secret not set (Demo fallback)', connected: false };
    }
    if (provider.serverStatusKey === 'elevenlabs') {
      const reg = registrySummary.find((p) => p.id === 'elevenlabs_tts');
      if (reg && !reg.enabled) {
        return { label: 'Paused by Super Admin', connected: false };
      }
      return serverSnapshot.elevenlabsConfigured
        ? {
            label: `Connected via server proxy${reg ? ` (${reg.lastStatus})` : ''}`,
            connected: true,
          }
        : { label: 'Server secret not set', connected: false };
    }
    if (provider.customEndpoint.trim()) {
      return { label: 'Relay endpoint configured (verify server)', connected: false };
    }
    return { label: 'Connector ready (endpoint unconfigured)', connected: false };
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#3B82F6]">Studio Configuration</p>
          <h1 className="text-2xl font-bold text-white">Settings</h1>
          <p className="text-sm text-[#A1A1AA]">
            Configure AI model endpoints, connected social and audio integrations, and default studio render preferences.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('account-billing')}
            className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-white/12 bg-[#17181C] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#25262B] cursor-pointer whitespace-nowrap"
          >
            <span>Account &amp; Plans</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('admin-panel')}
            className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-white/12 bg-[#17181C] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#25262B] cursor-pointer whitespace-nowrap"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#3B82F6]" />
            <span>Open Admin Panel</span>
          </button>
        </div>
      </div>

      {/* Settings Sub-Navigation */}
      <div className="inline-flex flex-wrap gap-1 rounded-xl border border-white/10 bg-[#17181C] p-1">
        {(
          [
            { id: 'providers', label: 'AI Model Providers', Icon: Cpu },
            { id: 'accounts', label: 'Connected Accounts', Icon: Server },
            { id: 'preferences', label: 'Workspace Preferences', Icon: Sliders },
          ] as const
        ).map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            data-testid={`settings-tab-${id}`}
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              tab === id ? 'bg-[#3B82F6] text-white' : 'text-white/65 hover:text-white'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {tab === 'providers' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-[#7C3AED]/30 bg-[#7C3AED]/10 p-4 text-xs text-white/85">
            API keys and secret tokens are never entered or stored in browser frontend code. Configure provider credentials in server environment secrets and connect external workers through authenticated server endpoints.
          </div>

          {claudeStatus && (
            <section
              data-testid="settings-claude-overview"
              className="techman-surface rounded-2xl border border-[#7C3AED]/35 p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#A78BFA]">
                    Central Intelligence · Anthropic Claude SDK
                  </p>
                  <h2 className="text-base font-bold text-white">
                    TECHMAN AI Runtime ({claudeStatus.activeModel})
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                      claudeStatus.configured && claudeStatus.enabled
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'bg-amber-500/15 text-amber-200 border border-amber-500/30'
                    }`}
                  >
                    {claudeStatus.configured
                      ? claudeStatus.enabled
                        ? `Ready · ${claudeStatus.lastStatus}`
                        : 'Paused by Admin'
                      : 'ANTHROPIC_API_KEY not configured'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('admin-panel')}
                    className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-white/10 cursor-pointer"
                  >
                    Model &amp; Cost Controls
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 text-xs">
                {claudeStatus.models.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-xl border p-3 ${
                      m.id === claudeStatus.activeModel
                        ? 'border-[#3B82F6] bg-[#3B82F6]/10'
                        : 'border-white/10 bg-[#101114]'
                    }`}
                  >
                    <p className="font-semibold text-white">{m.label}</p>
                    <p className="font-mono text-[10px] text-white/55 mt-0.5">{m.id}</p>
                    <p className="text-[11px] text-white/70 mt-1.5">
                      ${m.inputPerMillionUsd}/M in · ${m.outputPerMillionUsd}/M out ·{' '}
                      {m.supportsVision ? 'Vision + OCR' : 'Text'}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {providers.map((provider) => {
              const status = getProviderStatus(provider);
              return (
                <section key={provider.id} className="techman-glass rounded-2xl p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-medium text-[#A78BFA]">{provider.vendor}</p>
                      <h2 className="text-base font-semibold text-white">{provider.name}</h2>
                      <p className="text-xs text-white/55">{provider.category}</p>
                    </div>
                    <span
                      className={`text-xs font-medium shrink-0 ${
                        status.connected ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                    >
                      {status.label}
                    </span>
                  </div>

                  <p className="text-xs text-white/65">
                    Capabilities: {provider.capabilities.join(' · ')}
                  </p>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label className="block text-[11px] text-white/65">Backend Proxy / Relay URL</label>
                      <input
                        type="text"
                        value={provider.customEndpoint}
                        placeholder={provider.endpointPlaceholder}
                        onChange={(e) =>
                          onUpdateProvider(provider.id, { customEndpoint: e.target.value })
                        }
                        className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-1.5 font-mono text-xs text-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] text-white/65">Target Model Identifier</label>
                      <input
                        type="text"
                        value={provider.defaultModel}
                        onChange={(e) =>
                          onUpdateProvider(provider.id, { defaultModel: e.target.value })
                        }
                        className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-1.5 font-mono text-xs text-white"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-white/50 border-t border-white/8 pt-3">
                    <span>Timeout {provider.timeoutSec}s · Max {provider.maxResolution}</span>
                    <span>{provider.mode}</span>
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'accounts' && (
        <div className="space-y-6">
          <ConnectedAccountsPanel
            activeProjectName="TECHMAN AI VIDEO STUDIO"
            ctaKeyword="STUDIO"
            onStatusMessage={onNotify}
          />
          <GitHubSyncPanel
            activeProject={createSeedProject(DEFAULT_BRAND_SETTINGS)}
            brand={DEFAULT_BRAND_SETTINGS}
            onImportProjectJsonText={(_raw, source) => onNotify(`Imported draft from ${source}.`)}
            onStatusMessage={onNotify}
          />
        </div>
      )}

      {tab === 'preferences' && (
        <section className="techman-glass rounded-2xl p-5 sm:p-6 max-w-2xl space-y-5">
          <h2 className="text-base font-semibold text-white">Default Studio Render Preferences</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label className="block text-xs text-white/75">Default Aspect Ratio</label>
              <select
                value={workspacePrefs.defaultAspectRatio}
                onChange={(e) =>
                  onUpdateWorkspacePrefs({
                    ...workspacePrefs,
                    defaultAspectRatio: e.target.value as WorkspacePreferences['defaultAspectRatio'],
                  })
                }
                className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
              >
                <option value="16:9">16:9 Widescreen</option>
                <option value="9:16">9:16 Vertical</option>
                <option value="1:1">1:1 Square</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs text-white/75">Default Frame Rate</label>
              <select
                value={workspacePrefs.defaultExportFps}
                onChange={(e) =>
                  onUpdateWorkspacePrefs({
                    ...workspacePrefs,
                    defaultExportFps: Number(e.target.value) as 24 | 30 | 60,
                  })
                }
                className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
              >
                <option value={24}>24 fps</option>
                <option value={30}>30 fps</option>
                <option value={60}>60 fps</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs text-white/75">Default Quality</label>
              <select
                value={workspacePrefs.defaultQuality}
                onChange={(e) =>
                  onUpdateWorkspacePrefs({
                    ...workspacePrefs,
                    defaultQuality: e.target.value as WorkspacePreferences['defaultQuality'],
                  })
                }
                className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
              >
                <option value="720p">720p HD</option>
                <option value="1080p">1080p Full HD</option>
                <option value="4k">4K Master</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-xs text-white/85 cursor-pointer">
            <input
              type="checkbox"
              checked={workspacePrefs.allowDemoFallback}
              onChange={(e) =>
                onUpdateWorkspacePrefs({ ...workspacePrefs, allowDemoFallback: e.target.checked })
              }
              className="rounded border-white/20 bg-[#101114] accent-[#3B82F6]"
            />
            <span>Show labeled interactive Demo Motion Previews when external video APIs are not connected</span>
          </label>
        </section>
      )}
    </div>
  );
}
