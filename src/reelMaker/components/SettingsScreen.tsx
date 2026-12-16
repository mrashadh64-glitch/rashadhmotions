import { useEffect, useRef, useState } from 'react';
import { Check, Download, RotateCcw, Trash2, Upload, User } from 'lucide-react';
import { DEFAULT_BRAND_COLORS, STYLE_PRESET_LIST, VOICE_OPTIONS } from '../rules';
import type {
  BrandAvatarBadgeMode,
  BrandKitColors,
  BrandSettings,
  ReelProject,
  ScriptLanguageMode,
  StylePresetId,
  VoiceOptionId,
} from '../types';
import { ConnectedAccountsPanel } from './ConnectedAccountsPanel';
import { GuardedInput } from './EmojiGuardInput';
import { GitHubSyncPanel } from './GitHubSyncPanel';

const BRAND_COLOR_FIELDS: Array<{ key: keyof BrandKitColors; label: string; defaultHex: string }> = [
  { key: 'primaryBlue', label: 'Primary blue', defaultHex: '#2F50FF' },
  { key: 'lime', label: 'Lime ring', defaultHex: '#C6F432' },
  { key: 'orange', label: 'Orange accent', defaultHex: '#FF581C' },
  { key: 'darkNavy', label: 'Dark navy', defaultHex: '#0B0C1E' },
  { key: 'white', label: 'White', defaultHex: '#FFFFFF' },
];

interface SettingsScreenProps {
  activeProject: ReelProject;
  brand: BrandSettings;
  projectCount: number;
  assetCount: number;
  brandPhotoUrl: string | null;
  brandAvatarUrl: string | null;
  onUploadBrandImage: (slot: 'photo' | 'avatar', file: File) => Promise<void>;
  onRemoveBrandImage: (slot: 'photo' | 'avatar') => void;
  onSaveBrand: (next: BrandSettings) => void;
  onApplyDefaultsToActiveProject: (next: BrandSettings) => void;
  onExportActiveJson: () => void;
  onImportProjectJsonText: (rawJson: string, sourceLabel: string) => void;
  onGithubConnectionChange?: (login: string | null) => void;
  onStatusMessage: (msg: string, tone?: 'info' | 'error') => void;
  onResetAllData: () => void;
  onEmojiRejected: (msg: string) => void;
}

export function SettingsScreen({
  activeProject,
  brand,
  projectCount,
  assetCount,
  brandPhotoUrl,
  brandAvatarUrl,
  onUploadBrandImage,
  onRemoveBrandImage,
  onSaveBrand,
  onApplyDefaultsToActiveProject,
  onExportActiveJson,
  onImportProjectJsonText,
  onGithubConnectionChange,
  onStatusMessage,
  onResetAllData,
  onEmojiRejected,
}: SettingsScreenProps) {
  const [draft, setDraft] = useState<BrandSettings>(brand);
  const [savedFlag, setSavedFlag] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<'photo' | 'avatar' | null>(null);
  const [serverHealth, setServerHealth] = useState<'checking' | 'ready' | 'offline'>('checking');
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const colors: BrandKitColors = {
    ...DEFAULT_BRAND_COLORS,
    ...(draft.colors ?? {}),
  };
  const badgeMode: BrandAvatarBadgeMode = draft.avatarBadgeMode ?? 'photo';

  const handleSlotFile = async (slot: 'photo' | 'avatar', file: File) => {
    setUploadingSlot(slot);
    try {
      await onUploadBrandImage(slot, file);
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleSetBadgeMode = (mode: BrandAvatarBadgeMode) => {
    const next: BrandSettings = { ...draft, avatarBadgeMode: mode };
    setDraft(next);
    onSaveBrand(next);
  };

  useEffect(() => {
    setDraft(brand);
  }, [brand]);

  useEffect(() => {
    let active = true;
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('unavailable'))))
      .then(() => {
        if (active) setServerHealth('ready');
      })
      .catch(() => {
        if (active) setServerHealth('offline');
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveBrand(draft);
    setSavedFlag(true);
    window.setTimeout(() => setSavedFlag(false), 1800);
  };

  const remainingCredits = Math.max(0, draft.ttsMonthlyQuotaChars - draft.ttsUsedChars);

  return (
    <div className="space-y-7 max-w-4xl">
      <div className="border-b border-white/10 pb-6">
        <p className="text-xs font-medium text-[#9CA3AF]">
          Screen 8 · Brand defaults and voice credit budget
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#F5F6F3] sm:text-3xl">
          Studio settings
        </h1>
        <p className="mt-1.5 text-sm text-[#A1A6B3]">
          Edit your brand details, default language, visual preset, studio voice, and character credit budget stored in this browser.
        </p>
      </div>

      <ConnectedAccountsPanel
        activeProjectName={activeProject.name}
        ctaKeyword={activeProject.ctaKeyword}
        onStatusMessage={onStatusMessage}
      />

      <GitHubSyncPanel
        activeProject={activeProject}
        brand={brand}
        onImportProjectJsonText={onImportProjectJsonText}
        onConnectionChange={onGithubConnectionChange}
        onStatusMessage={onStatusMessage}
      />

      {/* Brand Kit: Creator photo & cartoon avatar (IndexedDB) + dotted ring badge + palette + fonts */}
      <section
        data-testid="brand-kit-panel"
        className="rounded-xl border border-[#2F50FF]/40 bg-[#0E1122] p-5 sm:p-6 space-y-6"
      >
        <div className="flex flex-col gap-1 border-b border-white/10 pb-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wide text-[#C6F432]">
              Saved once · Reused in every reel
            </p>
            <h2 className="mt-1 text-base font-bold text-[#F5F6F3]">Brand Kit</h2>
            <p className="mt-0.5 text-xs text-[#B4BBCB]">
              Store your creator photo and cartoon avatar in browser IndexedDB to show a circle avatar with a dotted ring inside the 9:16 reel preview and exports.
            </p>
          </div>
          <span className="font-mono text-xs text-[#C5C9D3] shrink-0">
            {draft.handle} · {draft.tagline}
          </span>
        </div>

        {/* Photo + Cartoon Avatar uploads */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {(
            [
              {
                slot: 'photo' as const,
                title: 'Creator photo',
                subtitle: 'Real portrait (PNG, JPG, or WebP)',
                url: brandPhotoUrl,
                inputRef: photoInputRef,
                inputTestId: 'brand-photo-input',
                previewTestId: 'brand-photo-preview',
              },
              {
                slot: 'avatar' as const,
                title: 'Cartoon avatar',
                subtitle: 'Illustrated avatar badge (PNG, JPG, or WebP)',
                url: brandAvatarUrl,
                inputRef: avatarInputRef,
                inputTestId: 'brand-avatar-input',
                previewTestId: 'brand-avatar-preview',
              },
            ]
          ).map((item) => {
            const isActiveBadge = badgeMode === item.slot && Boolean(item.url);
            return (
              <div
                key={item.slot}
                className={`flex items-center gap-4 rounded-xl border p-4 ${
                  isActiveBadge
                    ? 'border-[#C6F432]/65 bg-[#121927]'
                    : 'border-white/12 bg-[#080915]'
                }`}
              >
                <div
                  style={{ borderColor: colors.lime }}
                  className="relative flex h-20 w-20 shrink-0 items-center justify-center rounded-full border-2 border-dashed p-1"
                >
                  {item.url ? (
                    <img
                      src={item.url}
                      alt={item.title}
                      data-testid={item.previewTestId}
                      style={{ borderColor: colors.primaryBlue }}
                      className="h-full w-full rounded-full border-2 object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center rounded-full bg-[#151828] text-[#7D8598]">
                      <User className="h-7 w-7" aria-hidden="true" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-2">
                  <div>
                    <p className="text-sm font-semibold text-[#F5F6F3]">{item.title}</p>
                    <p className="text-[11px] text-[#9CA3AF]">{item.subtitle}</p>
                  </div>
                  <input
                    ref={item.inputRef}
                    type="file"
                    accept="image/*"
                    data-testid={item.inputTestId}
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleSlotFile(item.slot, file);
                      e.target.value = '';
                    }}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={uploadingSlot !== null}
                      onClick={() => item.inputRef.current?.click()}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md bg-[#C6F432] px-3 py-1 text-xs font-bold text-[#0B0C1E] hover:bg-[#D5FA5D] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      {uploadingSlot === item.slot
                        ? 'Saving...'
                        : item.url
                          ? 'Replace'
                          : 'Upload'}
                    </button>
                    {item.url && (
                      <button
                        type="button"
                        onClick={() => onRemoveBrandImage(item.slot)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-white/15 px-2.5 py-1 text-xs text-[#A1A6B3] hover:border-red-400/50 hover:text-red-300 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Badge display mode selector */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-xs font-medium text-[#C5C9D3]">
            Circle avatar with dotted ring in 9:16 preview
          </span>
          <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-white/12 bg-[#080915] p-1">
            {(
              [
                { id: 'photo', label: 'Show photo' },
                { id: 'avatar', label: 'Show avatar' },
                { id: 'off', label: 'Hide badge' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-testid={`brand-badge-mode-${opt.id}`}
                onClick={() => handleSetBadgeMode(opt.id)}
                className={`min-h-[32px] rounded-md px-3 py-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  badgeMode === opt.id
                    ? 'bg-[#2F50FF] text-white'
                    : 'text-[#A1A6B3] hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Brand colors */}
        <div className="space-y-2.5 border-t border-white/10 pt-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#F5F6F3]">Brand palette</span>
            <button
              type="button"
              onClick={() => {
                const next = { ...draft, colors: { ...DEFAULT_BRAND_COLORS } };
                setDraft(next);
                onSaveBrand(next);
              }}
              className="text-[11px] font-medium text-[#C6F432] hover:underline cursor-pointer"
            >
              Reset palette
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            {BRAND_COLOR_FIELDS.map((field) => {
              const value = colors[field.key].toUpperCase();
              return (
                <label
                  key={field.key}
                  className="flex items-center gap-2.5 rounded-lg border border-white/12 bg-[#080915] px-2.5 py-2 cursor-pointer"
                >
                  <input
                    type="color"
                    aria-label={field.label}
                    value={value}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        colors: {
                          ...DEFAULT_BRAND_COLORS,
                          ...(d.colors ?? {}),
                          [field.key]: e.target.value.toUpperCase(),
                        },
                      }))
                    }
                    className="h-7 w-7 shrink-0 cursor-pointer rounded border border-white/20 bg-transparent p-0"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-[11px] font-medium text-[#F5F6F3]">{field.label}</p>
                    <p className="font-mono text-[10px] text-[#9CA3AF] tabular-nums">{value}</p>
                  </div>
                </label>
              );
            })}
          </div>
        </div>

        {/* Loaded brand fonts */}
        <div className="grid grid-cols-1 gap-3 border-t border-white/10 pt-4 sm:grid-cols-3">
          <div className="rounded-lg border border-white/10 bg-[#080915] px-3 py-2.5">
            <p className="font-mono text-[10px] text-[#9CA3AF]">Tamil · Hind Madurai</p>
            <p className="mt-1 text-sm font-semibold text-[#F5F6F3] font-['Hind_Madurai','Noto_Sans_Tamil',sans-serif]">
              எளிய AI கருவிகள் தினமும்
            </p>
          </div>
          <div className="rounded-lg border border-white/10 bg-[#080915] px-3 py-2.5">
            <p className="font-mono text-[10px] text-[#9CA3AF]">English · Poppins</p>
            <p className="mt-1 text-sm font-semibold text-[#F5F6F3] font-['Poppins',sans-serif]">
              AI Tools Made Simple
            </p>
          </div>
          <div className="rounded-lg border border-white/10 bg-[#080915] px-3 py-2.5">
            <p className="font-mono text-[10px] text-[#9CA3AF]">Display · Fira Sans Condensed</p>
            <p className="mt-1 text-base font-extrabold uppercase tracking-wide text-[#C6F432] font-['Fira_Sans_Condensed',sans-serif]">
              RASHADH MOTION STUDIO
            </p>
          </div>
        </div>
      </section>

      <form
        onSubmit={handleSave}
        className="rounded-xl border border-white/10 bg-[#111317] p-5 sm:p-6 space-y-5"
      >
        <h2 className="text-base font-semibold text-[#F5F6F3]">Brand identity defaults</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#C5C9D3]">Brand or creator name</span>
            <GuardedInput
              type="text"
              value={draft.brandName}
              onChangeValue={(brandName) => setDraft((d) => ({ ...d, brandName }))}
              onEmojiRejected={onEmojiRejected}
              className="w-full min-h-[40px] rounded-lg border border-white/12 bg-[#090A0C] px-3 text-sm text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#C5C9D3]">Social handle</span>
            <GuardedInput
              type="text"
              value={draft.handle}
              onChangeValue={(handle) => setDraft((d) => ({ ...d, handle }))}
              onEmojiRejected={onEmojiRejected}
              className="w-full min-h-[40px] rounded-lg border border-white/12 bg-[#090A0C] px-3 font-mono text-sm text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#C5C9D3]">Website</span>
            <GuardedInput
              type="text"
              value={draft.website}
              onChangeValue={(website) => setDraft((d) => ({ ...d, website }))}
              onEmojiRejected={onEmojiRejected}
              className="w-full min-h-[40px] rounded-lg border border-white/12 bg-[#090A0C] px-3 font-mono text-sm text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#C5C9D3]">
              Contact number (optional, shown on Promo card)
            </span>
            <GuardedInput
              type="text"
              value={draft.contactNumber}
              onChangeValue={(contactNumber) => setDraft((d) => ({ ...d, contactNumber }))}
              onEmojiRejected={onEmojiRejected}
              placeholder="Leave blank if not needed"
              className="w-full min-h-[40px] rounded-lg border border-white/12 bg-[#090A0C] px-3 font-mono text-sm text-[#F5F6F3] placeholder:text-[#6B7280] focus:border-[#C6FF3D] focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5 sm:col-span-2">
            <span className="text-xs font-medium text-[#C5C9D3]">Tagline</span>
            <GuardedInput
              type="text"
              value={draft.tagline}
              onChangeValue={(tagline) => setDraft((d) => ({ ...d, tagline }))}
              onEmojiRejected={onEmojiRejected}
              className="w-full min-h-[40px] rounded-lg border border-white/12 bg-[#090A0C] px-3 text-sm text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#C5C9D3]">Default language</span>
            <select
              value={draft.defaultLanguage}
              onChange={(e) =>
                setDraft((d) => ({ ...d, defaultLanguage: e.target.value as ScriptLanguageMode }))
              }
              className="w-full min-h-[40px] rounded-lg border border-white/12 bg-[#090A0C] px-3 text-sm text-[#F5F6F3]"
            >
              <option value="ta-en">Tamil + English</option>
              <option value="ta">Tamil</option>
              <option value="en">English</option>
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#C5C9D3]">Default visual style</span>
            <select
              value={draft.defaultStyle}
              onChange={(e) =>
                setDraft((d) => ({ ...d, defaultStyle: e.target.value as StylePresetId }))
              }
              className="w-full min-h-[40px] rounded-lg border border-white/12 bg-[#090A0C] px-3 text-sm text-[#F5F6F3]"
            >
              {STYLE_PRESET_LIST.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#C5C9D3]">Default studio voice</span>
            <select
              value={draft.defaultVoice}
              onChange={(e) =>
                setDraft((d) => ({ ...d, defaultVoice: e.target.value as VoiceOptionId }))
              }
              className="w-full min-h-[40px] rounded-lg border border-white/12 bg-[#090A0C] px-3 text-sm text-[#F5F6F3]"
            >
              {VOICE_OPTIONS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label} — {v.note}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Voice proxy credentials notice & credit cap (zero raw API key inputs in browser) */}
        <div className="border-t border-white/10 pt-5 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#F5F6F3]">
                Voice synthesis proxy and credit limit
              </h3>
              <p className="mt-0.5 text-xs text-[#9CA3AF]">
                Provider credentials stay configured securely on the server side rather than stored in browser localStorage. Set your character budget below so Voice refuses generation when remaining credits are too low.
              </p>
            </div>
            <span className="font-mono text-xs tabular-nums text-[#C5C9D3]">
              Server proxy:{' '}
              <span className={serverHealth === 'ready' ? 'text-[#C6FF3D]' : 'text-amber-300'}>
                {serverHealth === 'checking'
                  ? 'Checking'
                  : serverHealth === 'ready'
                    ? 'Connected'
                    : 'Offline'}
              </span>
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#C5C9D3]">Character credit limit</span>
              <input
                type="number"
                min={0}
                step={100}
                data-testid="settings-credit-quota"
                value={draft.ttsMonthlyQuotaChars}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    ttsMonthlyQuotaChars: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="w-full min-h-[40px] rounded-lg border border-white/12 bg-[#090A0C] px-3 font-mono text-sm tabular-nums text-[#F5F6F3]"
              />
            </label>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-[#C5C9D3]">Used characters</span>
              <div className="flex min-h-[40px] items-center justify-between rounded-lg border border-white/10 bg-[#090A0C] px-3 font-mono text-sm tabular-nums text-[#D5D9E2]">
                <span>{draft.ttsUsedChars}</span>
                {draft.ttsUsedChars > 0 && (
                  <button
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, ttsUsedChars: 0 }))}
                    className="font-sans text-[11px] text-[#C6FF3D] hover:underline cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-[#C5C9D3]">Remaining credits</span>
              <div className="flex min-h-[40px] items-center rounded-lg border border-white/10 bg-[#090A0C] px-3 font-mono text-sm font-semibold tabular-nums text-[#C6FF3D]">
                {remainingCredits} chars
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="submit"
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#C6FF3D] px-5 py-2 text-xs font-bold text-[#090A0C] hover:bg-[#D5FF6B] cursor-pointer"
          >
            {savedFlag && <Check className="h-4 w-4" aria-hidden="true" />}
            {savedFlag ? 'Saved defaults' : 'Save settings'}
          </button>
          <button
            type="button"
            onClick={() => onApplyDefaultsToActiveProject(draft)}
            className="inline-flex min-h-[42px] items-center rounded-lg border border-white/15 px-4 py-2 text-xs font-semibold text-[#F5F6F3] hover:border-white/35 cursor-pointer"
          >
            Apply style &amp; language to active reel
          </button>
        </div>
      </form>

      {/* Local storage maintenance */}
      <section className="flex flex-col gap-4 rounded-xl border border-white/10 bg-[#111317] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-[#F5F6F3]">Local browser storage</h2>
          <p className="mt-0.5 font-mono text-xs text-[#9CA3AF] tabular-nums">
            {projectCount} project{projectCount === 1 ? '' : 's'} · {assetCount} media asset
            {assetCount === 1 ? '' : 's'} in active project
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onExportActiveJson}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 px-3.5 py-1.5 text-xs font-semibold text-[#F5F6F3] hover:border-[#C6FF3D] hover:text-[#C6FF3D] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Backup project JSON
          </button>
          {confirmReset ? (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onResetAllData();
                  setConfirmReset(false);
                }}
                className="min-h-[38px] rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500 cursor-pointer"
              >
                Confirm reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[38px] rounded-lg border border-white/15 px-3 py-1.5 text-xs text-[#A1A6B3] hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 px-3.5 py-1.5 text-xs text-[#A1A6B3] hover:border-red-400/50 hover:text-red-300 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset local data
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
