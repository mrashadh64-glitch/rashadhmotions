import { useEffect, useRef, useState } from 'react';
import {
  Film,
  Image as ImageIcon,
  LayoutTemplate,
  Music,
  Palette,
  Play,
  Search,
  Shapes,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import {
  ASSET_AUDIO_LIBRARY,
  LICENSED_ASSET_FONTS,
  TEMPLATE_CATEGORY_NAMES,
  TEMPLATE_LIBRARY_CATALOG,
  VECTOR_SHAPES_LIBRARY,
  type UnifiedTemplateItem,
} from '../data';
import type { MediaAssetItem } from '../types';

export type LibraryTab = 'media' | 'templates' | 'fonts' | 'shapes' | 'audio';

interface MediaLibraryViewProps {
  media: MediaAssetItem[];
  initialTab?: LibraryTab;
  onUploadMedia: (files: FileList) => Promise<void>;
  onDeleteMedia: (id: string) => void;
  onUseInImageToVideo: (asset: MediaAssetItem) => void;
  onUseInGraphicStudio?: (asset: MediaAssetItem) => void;
  onOpenGraphicStudio?: () => void;
  onOpenAudioStudio?: () => void;
  onOpenTemplate?: (tpl: UnifiedTemplateItem) => void;
}

function previewSynthesizedAudio(freqHz: number, isSfx: boolean) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isSfx ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freqHz, ctx.currentTime);
    if (isSfx) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqHz * 0.45), ctx.currentTime + 0.45);
    }
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (isSfx ? 0.5 : 1.1));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (isSfx ? 0.55 : 1.15));
  } catch {
    // Audio playback blocked or unavailable
  }
}

export function MediaLibraryView({
  media,
  initialTab = 'media',
  onUploadMedia,
  onDeleteMedia,
  onUseInImageToVideo,
  onUseInGraphicStudio,
  onOpenGraphicStudio,
  onOpenAudioStudio,
  onOpenTemplate,
}: MediaLibraryViewProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<LibraryTab>(initialTab);
  const [filter, setFilter] = useState<'all' | 'image' | 'video' | 'audio'>('all');
  const [templateCatFilter, setTemplateCatFilter] = useState<string>('All');
  const [templateTierFilter, setTemplateTierFilter] = useState<'All' | 'Free' | 'Pro'>('All');
  const [query, setQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const hiddenTemplateCategories: string[] = (() => {
    try {
      const raw = localStorage.getItem('techman_hidden_template_cats_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  })();

  const visibleTemplateCategories = TEMPLATE_CATEGORY_NAMES.filter(
    (c) => !hiddenTemplateCategories.includes(c)
  );

  const filteredTemplates = TEMPLATE_LIBRARY_CATALOG.filter((tpl) => {
    if (hiddenTemplateCategories.includes(tpl.category)) return false;
    if (templateCatFilter !== 'All' && tpl.category !== templateCatFilter) return false;
    if (templateTierFilter !== 'All' && tpl.tier !== templateTierFilter) return false;
    if (
      query.trim() &&
      !`${tpl.title} ${tpl.category} ${tpl.summary}`
        .toLowerCase()
        .includes(query.trim().toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const filtered = media.filter((item) => {
    if (filter !== 'all' && item.kind !== filter) return false;
    if (query.trim() && !item.name.toLowerCase().includes(query.trim().toLowerCase())) return false;
    return true;
  });

  const deleteTarget = media.find((m) => m.id === confirmDeleteId);

  return (
    <div className="space-y-6" data-testid="asset-library-view">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#A78BFA]">Module 6 · Unified Asset Library</p>
          <h1 className="text-2xl font-bold text-white">Media, Fonts, Vectors &amp; Audio</h1>
          <p className="text-sm text-white/60">
            Manage uploaded media, open-licensed Tamil/English fonts, vector shapes, and synthesized SFX/music beds.
          </p>
        </div>

        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/*,video/*,audio/*"
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              void onUploadMedia(e.target.files);
            }
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB] cursor-pointer whitespace-nowrap"
        >
          <Upload className="h-3.5 w-3.5" />
          <span>Upload Media</span>
        </button>
      </div>

      {/* Asset Category Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
        {[
          { id: 'media' as const, label: 'Images, Video & Audio', Icon: ImageIcon, testId: 'library-tab-media' },
          { id: 'templates' as const, label: 'Templates (11 Categories)', Icon: LayoutTemplate, testId: 'library-tab-templates' },
          { id: 'fonts' as const, label: 'Licensed Fonts', Icon: Type, testId: 'library-tab-fonts' },
          { id: 'shapes' as const, label: 'Shapes & Vectors', Icon: Shapes, testId: 'library-tab-shapes' },
          { id: 'audio' as const, label: 'Audio SFX & Music', Icon: Music, testId: 'library-tab-audio' },
        ].map(({ id, label, Icon, testId }) => (
          <button
            key={id}
            type="button"
            data-testid={testId}
            onClick={() => setActiveTab(id)}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer border transition-colors ${
              activeTab === id
                ? 'border-[#3B82F6] bg-[#3B82F6]/18 text-white'
                : 'border-white/10 bg-[#17181C] text-white/65 hover:text-white'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {activeTab === 'templates' && (
        <div className="space-y-4" data-testid="templates-library-panel">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex rounded-xl border border-white/10 bg-[#17181C] p-1">
              {(['All', 'Free', 'Pro'] as const).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => setTemplateTierFilter(tier)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                    templateTierFilter === tier ? 'bg-[#3B82F6] text-white' : 'text-white/65 hover:text-white'
                  }`}
                >
                  {tier}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search templates…"
                className="w-full rounded-lg border border-white/12 bg-[#17181C] py-2 pl-8 pr-3 text-xs text-white placeholder:text-white/40 focus:border-[#3B82F6] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {['All', ...visibleTemplateCategories].map((cat) => (
              <button
                key={cat}
                type="button"
                data-testid={`tpl-cat-${cat.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                onClick={() => setTemplateCatFilter(cat)}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                  templateCatFilter === cat
                    ? 'border-[#7C3AED] bg-[#7C3AED]/20 text-white'
                    : 'border-white/10 bg-[#17181C] text-white/65 hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {filteredTemplates.length === 0 ? (
            <div className="techman-surface rounded-2xl p-10 text-center space-y-2">
              <p className="text-sm font-medium text-white">No templates match this filter</p>
              <p className="text-xs text-white/55">Try switching category or tier filters above.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredTemplates.map((tpl) => (
                <div
                  key={tpl.id}
                  data-testid={`template-card-${tpl.id}`}
                  className="techman-surface rounded-2xl p-5 flex flex-col justify-between gap-4 border border-white/10"
                >
                  <div className="space-y-2.5">
                    <div
                      className="h-2 w-12 rounded-full"
                      style={{ backgroundColor: tpl.accentHex }}
                    />
                    <p className="text-[11px] font-medium text-white/60">
                      {tpl.category} · <span className={tpl.tier === 'Pro' ? 'text-[#A78BFA]' : 'text-emerald-300'}>{tpl.tier}</span> · {tpl.dimensionsLabel}
                    </p>
                    <h3 className="text-sm font-bold text-white">{tpl.title}</h3>
                    <p className="text-xs leading-relaxed text-white/65">{tpl.summary}</p>
                  </div>
                  <button
                    type="button"
                    data-testid={`open-template-btn-${tpl.id}`}
                    onClick={() => onOpenTemplate?.(tpl)}
                    className="w-full rounded-lg bg-[#3B82F6] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2563EB] cursor-pointer"
                  >
                    Open Template
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'media' && (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex rounded-xl border border-white/10 bg-[#17181C] p-1">
              {(['all', 'image', 'video', 'audio'] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setFilter(kind)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize cursor-pointer ${
                    filter === kind ? 'bg-[#3B82F6] text-white' : 'text-white/65 hover:text-white'
                  }`}
                >
                  {kind}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search assets…"
                className="w-full rounded-lg border border-white/12 bg-[#17181C] py-2 pl-8 pr-3 text-xs text-white placeholder:text-white/40 focus:border-[#3B82F6] focus:outline-none"
              />
            </div>
          </div>

          {deleteTarget && (
            <div
              role="dialog"
              aria-modal="true"
              className="rounded-xl border border-red-500/40 bg-red-950/35 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <span className="text-xs text-white">
                Delete media asset <strong>{deleteTarget.name}</strong> from your library?
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(null)}
                  className="rounded-lg border border-white/15 bg-white/6 px-3 py-1.5 text-xs text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteMedia(deleteTarget.id);
                    setConfirmDeleteId(null);
                  }}
                  className="rounded-lg bg-[#3B82F6] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  Delete Asset
                </button>
              </div>
            </div>
          )}

          {filtered.length === 0 ? (
            <div className="techman-surface rounded-2xl p-12 text-center space-y-2">
              <p className="text-sm font-medium text-white">No matching assets</p>
              <p className="text-xs text-white/55">
                Upload images, videos, or audio files to build your studio library.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filtered.map((item) => (
                <div
                  key={item.id}
                  className="techman-glass overflow-hidden rounded-xl flex flex-col justify-between"
                >
                  <div>
                    <div className="relative h-40 bg-[#101114] flex items-center justify-center">
                      {item.kind === 'image' && item.url ? (
                        <img
                          src={item.url}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : item.kind === 'video' && item.url ? (
                        <video src={item.url} controls className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex flex-col items-center gap-2 text-white/55">
                          {item.kind === 'audio' ? (
                            <Music className="h-7 w-7 text-[#A78BFA]" />
                          ) : item.kind === 'video' ? (
                            <Film className="h-7 w-7 text-[#3B82F6]" />
                          ) : (
                            <ImageIcon className="h-7 w-7" />
                          )}
                          <span className="text-[11px] font-mono">{item.mimeType}</span>
                        </div>
                      )}
                    </div>
                    <div className="p-3.5 space-y-1">
                      <p className="truncate text-xs font-semibold text-white">{item.name}</p>
                      <p className="font-mono text-[11px] text-white/50 tabular-nums">
                        {item.kind} · {Math.max(1, Math.round(item.sizeBytes / 1024))} KB
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-white/8 px-3.5 py-2.5">
                    {item.kind === 'image' ? (
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onUseInImageToVideo(item)}
                          className="text-xs font-medium text-[#3B82F6] hover:text-white cursor-pointer"
                        >
                          Animate
                        </button>
                        {onUseInGraphicStudio && (
                          <button
                            type="button"
                            onClick={() => onUseInGraphicStudio(item)}
                            className="text-xs font-medium text-[#A78BFA] hover:text-white cursor-pointer"
                          >
                            Design
                          </button>
                        )}
                      </div>
                    ) : (
                      <span className="text-[11px] text-white/45">Ready</span>
                    )}

                    {!item.isStarter && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        aria-label={`Delete ${item.name}`}
                        className="rounded p-1 text-white/55 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {activeTab === 'fonts' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {LICENSED_ASSET_FONTS.map((font) => (
            <div key={font.id} className="techman-surface rounded-2xl p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white">{font.family}</h3>
                  <p className="text-[11px] text-white/55">{font.category}</p>
                </div>
                <span className="rounded border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] text-emerald-300">
                  {font.license}
                </span>
              </div>
              <p
                style={{ fontFamily: `"${font.family}", sans-serif` }}
                className="rounded-xl border border-white/10 bg-[#101114] p-3 text-lg font-bold text-white"
              >
                {font.sample}
              </p>
              <div className="flex items-center justify-between text-[11px] text-white/55">
                <span>{font.languages}</span>
                {onOpenGraphicStudio && (
                  <button
                    type="button"
                    onClick={onOpenGraphicStudio}
                    className="font-semibold text-[#3B82F6] hover:text-white cursor-pointer"
                  >
                    Use in Graphic Studio
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'shapes' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {VECTOR_SHAPES_LIBRARY.map((shape) => (
            <div key={shape.id} className="techman-glass rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-white">{shape.name}</h3>
                  <p className="text-[11px] text-white/50">{shape.category}</p>
                </div>
                <Palette className="h-4 w-4 text-[#A78BFA]" />
              </div>
              <div className="flex h-24 items-center justify-center rounded-xl border border-white/10 bg-[#101114]">
                <svg viewBox="0 0 100 80" className="h-16 w-24">
                  <path d={shape.svgPath} fill={shape.defaultColor} />
                </svg>
              </div>
              {onOpenGraphicStudio && (
                <button
                  type="button"
                  onClick={onOpenGraphicStudio}
                  className="w-full rounded-lg border border-white/15 bg-white/8 py-1.5 text-xs font-semibold text-white hover:bg-white/15 cursor-pointer"
                >
                  Open in Graphic Design Studio
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {activeTab === 'audio' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {ASSET_AUDIO_LIBRARY.map((track) => (
            <div
              key={track.id}
              className="techman-surface rounded-2xl p-5 flex items-center justify-between gap-4"
            >
              <div className="space-y-1 min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#A78BFA]">
                  {track.category} · {track.durationSec}s{track.bpm ? ` · ${track.bpm} BPM` : ''}
                </p>
                <h3 className="text-sm font-bold text-white truncate">{track.title}</h3>
                <p className="text-xs text-white/60">{track.description}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    previewSynthesizedAudio(track.freqHz, track.category === 'SFX')
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-3 py-2 text-xs font-semibold text-white hover:bg-[#2563EB] cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5" />
                  Preview
                </button>
                {onOpenAudioStudio && (
                  <button
                    type="button"
                    onClick={onOpenAudioStudio}
                    className="rounded-lg border border-white/15 bg-white/8 px-3 py-2 text-xs font-medium text-white hover:bg-white/15 cursor-pointer"
                  >
                    Audio Studio
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
