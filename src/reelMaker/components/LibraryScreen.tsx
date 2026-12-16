import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Crop,
  Film,
  Loader2,
  PackagePlus,
  Plus,
  Scissors,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { applySmartCutoutKeyToCanvas } from '../creatorPack';
import type { ReferenceVideoSpec } from '../../types/studio';
import {
  ASSET_TAG_LABELS,
  getPosterMaskStatus,
  sanitizePlainText,
} from '../rules';
import {
  analyzeReferenceVideo,
  loadBinaryBlob,
  readImageMetaAndThumbnail,
  removeSolidBackgroundInBrowser,
  saveBinaryBlob,
} from '../storage';
import type { AssetTag, BgKeyMode, MediaAssetMeta, NormalizedRect, ReferenceCutLabel, StylePresetId } from '../types';
import { GuardedInput } from './EmojiGuardInput';

interface LibraryScreenProps {
  assets: MediaAssetMeta[];
  imageMap: Map<string, HTMLImageElement>;
  bundledReferences: ReferenceVideoSpec[];
  onUploadFiles: (files: FileList, defaultTag: AssetTag) => Promise<void>;
  onImportBundledReference: (ref: ReferenceVideoSpec) => Promise<void>;
  onLoadCreatorPack: () => void;
  onApplyStylePreset: (presetId: StylePresetId) => void;
  onUpdateAsset: (assetId: string, patch: Partial<MediaAssetMeta>) => void;
  onReplaceAssetImage: (assetId: string, blob: Blob, thumbnailDataUrl: string, isCutoutPng: boolean) => Promise<void>;
  onDeleteAsset: (assetId: string) => void;
  onEmojiRejected: (msg: string) => void;
  onStatusMessage: (msg: string, tone?: 'info' | 'error') => void;
}

const ALL_TAGS: AssetTag[] = [
  'poster',
  'person-photo',
  'avatar',
  'logo',
  'background',
  'reference-video',
];

const CUT_LABELS: Array<{ value: ReferenceCutLabel; label: string }> = [
  { value: '', label: 'Unlabeled' },
  { value: 'hook', label: 'Hook' },
  { value: 'list', label: 'List' },
  { value: 'story', label: 'Story' },
  { value: 'split-screen', label: 'Split screen' },
  { value: 'cta', label: 'Call to action' },
];

export function LibraryScreen({
  assets,
  imageMap,
  bundledReferences,
  onUploadFiles,
  onImportBundledReference,
  onLoadCreatorPack,
  onApplyStylePreset,
  onUpdateAsset,
  onReplaceAssetImage,
  onDeleteAsset,
  onEmojiRejected,
  onStatusMessage,
}: LibraryScreenProps) {
  const [filterTag, setFilterTag] = useState<AssetTag | 'all'>('all');
  const [uploadTag, setUploadTag] = useState<AssetTag>('poster');
  const [selectedId, setSelectedId] = useState<string | null>(assets[0]?.id ?? null);
  const [isUploading, setIsUploading] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzePct, setAnalyzePct] = useState(0);
  const [isCuttingOut, setIsCuttingOut] = useState(false);
  const [cutoutTolerance, setCutoutTolerance] = useState(42);
  const [dragMask, setDragMask] = useState<NormalizedRect | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cutoutInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const selectedAsset = assets.find((a) => a.id === selectedId) ?? assets[0] ?? null;

  useEffect(() => {
    if (!selectedId && assets[0]) {
      setSelectedId(assets[0].id);
    } else if (selectedId && !assets.some((a) => a.id === selectedId)) {
      setSelectedId(assets[0]?.id ?? null);
    }
  }, [assets, selectedId]);

  const filteredAssets =
    filterTag === 'all' ? assets : assets.filter((a) => a.tag === filterTag);

  // Draw poster / image with active crop outline and opaque black mask rectangles
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !selectedAsset || selectedAsset.kind !== 'image') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = imageMap.get(selectedAsset.id);
    const w = 520;
    const ratio = (selectedAsset.height || 520) / Math.max(1, selectedAsset.width || 520);
    const h = Math.max(220, Math.min(520, Math.round(w * ratio)));
    canvas.width = w;
    canvas.height = h;

    // Subtle checkerboard so cutout PNG transparency is unmistakably visible
    const cell = 14;
    for (let y = 0; y < h; y += cell) {
      for (let x = 0; x < w; x += cell) {
        ctx.fillStyle = ((x / cell + y / cell) & 1) === 0 ? '#181B21' : '#111318';
        ctx.fillRect(x, y, cell, cell);
      }
    }

    if (img) {
      const mode = selectedAsset.bgKeyMode ?? 'none';
      if (mode !== 'none') {
        const keyed = applySmartCutoutKeyToCanvas(img, mode, 560);
        const s = Math.min((w * 0.9) / keyed.width, (h * 0.9) / keyed.height);
        const dw = keyed.width * s;
        const dh = keyed.height * s;
        ctx.drawImage(keyed, (w - dw) / 2, (h - dh) / 2, dw, dh);
      } else {
        ctx.drawImage(img, 0, 0, w, h);
      }
    }

    // Dim area outside crop rect
    const crop = selectedAsset.crop;
    const cx = crop.x * w;
    const cy = crop.y * h;
    const cw = crop.w * w;
    const ch = crop.h * h;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
    ctx.fillRect(0, 0, w, cy);
    ctx.fillRect(0, cy + ch, w, h - (cy + ch));
    ctx.fillRect(0, cy, cx, ch);
    ctx.fillRect(cx + cw, cy, w - (cx + cw), ch);

    ctx.strokeStyle = '#C6FF3D';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx + 1, cy + 1, Math.max(0, cw - 2), Math.max(0, ch - 2));

    // Saved mask rectangles
    for (const mask of selectedAsset.masks) {
      ctx.fillStyle = '#090A0C';
      ctx.fillRect(mask.x * w, mask.y * h, mask.w * w, mask.h * h);
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(mask.x * w, mask.y * h, mask.w * w, mask.h * h);
    }

    // In-progress drag mask rectangle
    if (dragMask) {
      ctx.fillStyle = 'rgba(198, 255, 61, 0.25)';
      ctx.fillRect(dragMask.x * w, dragMask.y * h, dragMask.w * w, dragMask.h * h);
      ctx.strokeStyle = '#C6FF3D';
      ctx.lineWidth = 2;
      ctx.strokeRect(dragMask.x * w, dragMask.y * h, dragMask.w * w, dragMask.h * h);
    }
  }, [selectedAsset, imageMap, dragMask]);

  const toNormalizedCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!selectedAsset || selectedAsset.kind !== 'image') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toNormalizedCoords(e);
    dragStartRef.current = pt;
    setDragMask({ id: 'draft', x: pt.x, y: pt.y, w: 0, h: 0 });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const start = dragStartRef.current;
    if (!start) return;
    const pt = toNormalizedCoords(e);
    setDragMask({
      id: 'draft',
      x: Math.min(start.x, pt.x),
      y: Math.min(start.y, pt.y),
      w: Math.abs(pt.x - start.x),
      h: Math.abs(pt.y - start.y),
    });
  };

  const handlePointerUp = () => {
    if (dragMask && selectedAsset && dragMask.w >= 0.025 && dragMask.h >= 0.025) {
      const nextMask: NormalizedRect = {
        id: `mask-${Date.now()}`,
        x: Number(dragMask.x.toFixed(3)),
        y: Number(dragMask.y.toFixed(3)),
        w: Number(dragMask.w.toFixed(3)),
        h: Number(dragMask.h.toFixed(3)),
      };
      onUpdateAsset(selectedAsset.id, { masks: [...selectedAsset.masks, nextMask] });
      onStatusMessage('Added hide mask rectangle to poster.');
    }
    dragStartRef.current = null;
    setDragMask(null);
  };

  const handleAddPresetMask = () => {
    if (!selectedAsset) return;
    const nextMask: NormalizedRect = {
      id: `mask-${Date.now()}`,
      x: 0.08,
      y: 0.76,
      w: 0.84,
      h: 0.14,
    };
    onUpdateAsset(selectedAsset.id, { masks: [...selectedAsset.masks, nextMask] });
    onStatusMessage('Added bottom banner hide mask. Adjust coordinates or draw directly on the image.');
  };

  const handleAnalyzeVideo = async (asset: MediaAssetMeta) => {
    setIsAnalyzing(true);
    setAnalyzePct(0);
    try {
      const blob = await loadBinaryBlob(asset.id);
      const source = blob ?? asset.sourceUrl;
      if (!source) {
        throw new Error('Original video file is not available in IndexedDB. Re-upload the video to analyze.');
      }
      const result = await analyzeReferenceVideo(source, 2, setAnalyzePct);
      onUpdateAsset(asset.id, {
        durationSec: result.durationSec,
        referenceFrames: result.frames,
      });
      const cutCount = result.frames.filter((f) => f.isCut).length;
      onStatusMessage(
        `Extracted ${result.frames.length} frames (${result.durationSec.toFixed(1)}s) and detected ${cutCount} scene cut marks.`
      );
    } catch (err) {
      onStatusMessage(
        err instanceof Error ? err.message : 'Reference video analysis failed.',
        'error'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleAutoCutout = async (asset: MediaAssetMeta) => {
    setIsCuttingOut(true);
    try {
      const blob = await loadBinaryBlob(asset.id);
      if (!blob) {
        throw new Error('Image file missing from IndexedDB. Upload a cutout PNG directly instead.');
      }
      const result = await removeSolidBackgroundInBrowser(blob, cutoutTolerance);
      await onReplaceAssetImage(asset.id, result.blob, result.thumbnailDataUrl, true);
      onStatusMessage('Removed solid outer backdrop and saved transparent PNG cutout.');
    } catch (err) {
      onStatusMessage(
        err instanceof Error ? err.message : 'Automatic cutout failed. Use Upload cutout PNG instead.',
        'error'
      );
    } finally {
      setIsCuttingOut(false);
    }
  };

  const handleUploadCutoutPng = async (asset: MediaAssetMeta, file: File) => {
    try {
      const meta = await readImageMetaAndThumbnail(file, 360);
      await saveBinaryBlob(asset.id, file);
      await onReplaceAssetImage(asset.id, file, meta.thumbnailDataUrl, true);
      onStatusMessage(`Replaced "${asset.name}" with transparent cutout PNG.`);
    } catch (err) {
      onStatusMessage(
        err instanceof Error ? err.message : 'Could not load cutout PNG.',
        'error'
      );
    }
  };

  const maskCheck = selectedAsset ? getPosterMaskStatus(selectedAsset) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-white/10 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#9CA3AF]">Module A · Real user media only</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#F5F6F3] sm:text-3xl">
            Asset library
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#A1A6B3]">
            Upload real photos, posters, avatars, logos, backgrounds, and reference videos. Full files stay in IndexedDB; posters containing dates must be masked before use.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <label className="sr-only" htmlFor="upload-asset-tag">
            Tag for uploaded files
          </label>
          <select
            id="upload-asset-tag"
            value={uploadTag}
            onChange={(e) => setUploadTag(e.target.value as AssetTag)}
            className="min-h-[42px] rounded-lg border border-white/15 bg-[#14171C] px-3 py-2 text-xs font-medium text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
          >
            {ALL_TAGS.map((tag) => (
              <option key={tag} value={tag}>
                Tag as: {ASSET_TAG_LABELS[tag]}
              </option>
            ))}
          </select>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,video/*"
            className="hidden"
            data-testid="library-upload-input"
            onChange={async (e) => {
              if (e.target.files && e.target.files.length > 0) {
                setIsUploading(true);
                try {
                  await onUploadFiles(e.target.files, uploadTag);
                } finally {
                  setIsUploading(false);
                  e.target.value = '';
                }
              }
            }}
          />
          <button
            type="button"
            data-testid="library-load-pack-btn"
            onClick={onLoadCreatorPack}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-white/18 bg-[#111317] px-3 py-2 text-xs font-semibold text-[#F5F6F3] hover:border-[#C6FF3D] hover:text-[#C6FF3D] cursor-pointer whitespace-nowrap"
          >
            <PackagePlus className="h-3.5 w-3.5" aria-hidden="true" />
            Load uploaded pack
          </button>
          <button
            type="button"
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#C6FF3D] px-4 py-2 text-xs font-bold text-[#090A0C] hover:bg-[#D5FF6B] disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            {isUploading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Upload images or video
          </button>
        </div>
      </div>

      {/* Filter segmented bar */}
      <div className="flex items-center gap-1 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setFilterTag('all')}
          className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            filterTag === 'all'
              ? 'bg-[#F5F6F3] text-[#090A0C] font-semibold'
              : 'text-[#A1A6B3] hover:bg-white/6 hover:text-white'
          }`}
        >
          All ({assets.length})
        </button>
        {ALL_TAGS.map((tag) => {
          const count = assets.filter((a) => a.tag === tag).length;
          return (
            <button
              key={tag}
              type="button"
              onClick={() => setFilterTag(tag)}
              className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filterTag === tag
                  ? 'bg-[#F5F6F3] text-[#090A0C] font-semibold'
                  : 'text-[#A1A6B3] hover:bg-white/6 hover:text-white'
              }`}
            >
              {ASSET_TAG_LABELS[tag]} ({count})
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        {/* Asset grid */}
        <div className="xl:col-span-6 space-y-5">
          {filteredAssets.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/15 bg-[#111317] p-8 text-center">
              <p className="text-sm font-semibold text-[#F5F6F3]">
                No real media files in this view yet
              </p>
              <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#9CA3AF]">
                Reel Maker never generates clip-art or stock icons. Upload your own photos, posters, avatars, logos, or reference clips to attach them to scenes.
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-white/20 px-4 py-2 text-xs font-semibold text-[#F5F6F3] hover:border-[#C6FF3D] hover:text-[#C6FF3D] cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                Choose files
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {filteredAssets.map((asset) => {
                const isSelected = selectedAsset?.id === asset.id;
                const status = getPosterMaskStatus(asset).status;
                return (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => setSelectedId(asset.id)}
                    className={`group overflow-hidden rounded-xl border text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[#C6FF3D] bg-[#161920]'
                        : 'border-white/10 bg-[#111317] hover:border-white/25'
                    }`}
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#090A0C]">
                      {asset.thumbnailDataUrl ? (
                        <img
                          src={asset.thumbnailDataUrl}
                          alt={asset.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover bg-[#181B21]"
                        />
                      ) : asset.kind === 'video' && asset.sourceUrl ? (
                        <video
                          src={asset.sourceUrl}
                          muted
                          playsInline
                          preload="metadata"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-xs text-[#6B7280]">
                          {asset.kind === 'video' ? 'Video' : 'Image'}
                        </div>
                      )}
                    </div>
                    <div className="p-2.5 space-y-0.5">
                      <p className="truncate text-xs font-semibold text-[#F5F6F3]">{asset.name}</p>
                      <p className="truncate text-[11px] text-[#9CA3AF] tabular-nums">
                        {ASSET_TAG_LABELS[asset.tag]}
                        {asset.durationSec ? ` · ${asset.durationSec.toFixed(1)}s` : ''}
                      </p>
                      {status === 'needs-mask' && (
                        <p className="text-[11px] font-semibold text-amber-300">
                          Mask date before use
                        </p>
                      )}
                      {status === 'masked' && (
                        <p className="text-[11px] font-medium text-[#C6FF3D]">
                          Masked · Ready
                        </p>
                      )}
                      {asset.isCutoutPng && (
                        <p className="text-[11px] text-[#C6FF3D]">Cutout PNG</p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {bundledReferences.length > 0 && (
            <div className="border-t border-white/10 pt-5 space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#F5F6F3]">
                  Uploaded reference videos in workspace
                </h2>
                <span className="text-xs text-[#9CA3AF] tabular-nums">
                  {bundledReferences.length} clips
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {bundledReferences.slice(0, 6).map((ref) => {
                  const alreadyAdded = assets.some((a) => a.sourceUrl === ref.videoUrl);
                  return (
                    <div
                      key={ref.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#111317] px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-[#F5F6F3]">
                          {sanitizePlainText(`${ref.code} · ${ref.shortName}`)}
                        </p>
                        <p className="font-mono text-[11px] text-[#9CA3AF] tabular-nums">
                          {ref.durationLabel} · {ref.resolutionLabel}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={alreadyAdded}
                        onClick={() => void onImportBundledReference(ref)}
                        className="min-h-[34px] shrink-0 rounded-md border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-[#F5F6F3] hover:border-[#C6FF3D] hover:text-[#C6FF3D] disabled:opacity-45 cursor-pointer whitespace-nowrap"
                      >
                        {alreadyAdded ? 'Added' : 'Add clip'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Asset Inspector */}
        <div className="xl:col-span-6">
          {!selectedAsset ? (
            <div className="rounded-xl border border-white/10 bg-[#111317] p-6 text-sm text-[#9CA3AF]">
              Select any uploaded image or reference video to tag it, crop and mask dates, replace a person cutout PNG, or inspect frame-by-frame video cuts.
            </div>
          ) : (
            <div className="rounded-xl border border-white/10 bg-[#111317] p-5 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
                <div className="min-w-0">
                  <h2 className="truncate text-base font-semibold text-[#F5F6F3]">
                    {selectedAsset.name}
                  </h2>
                  <p className="mt-0.5 font-mono text-xs text-[#9CA3AF] tabular-nums">
                    {selectedAsset.width}×{selectedAsset.height}
                    {selectedAsset.durationSec ? ` · ${selectedAsset.durationSec.toFixed(1)}s` : ''}
                    {' · '}
                    {Math.max(1, Math.round(selectedAsset.sizeBytes / 1024))} KB
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <label className="sr-only" htmlFor="selected-asset-tag">
                    Asset tag
                  </label>
                  <select
                    id="selected-asset-tag"
                    value={selectedAsset.tag}
                    onChange={(e) =>
                      onUpdateAsset(selectedAsset.id, { tag: e.target.value as AssetTag })
                    }
                    className="min-h-[38px] rounded-lg border border-white/15 bg-[#090A0C] px-3 py-1.5 text-xs font-medium text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
                  >
                    {ALL_TAGS.map((tag) => (
                      <option key={tag} value={tag}>
                        {ASSET_TAG_LABELS[tag]}
                      </option>
                    ))}
                  </select>
                  {selectedAsset.referenceStyleId && (
                    <button
                      type="button"
                      onClick={() => onApplyStylePreset(selectedAsset.referenceStyleId!)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#C6FF3D] px-3 text-xs font-bold text-[#090A0C] hover:bg-[#D5FF6B] cursor-pointer whitespace-nowrap"
                    >
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      Use style
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={`Delete asset ${selectedAsset.name}`}
                    onClick={() => onDeleteAsset(selectedAsset.id)}
                    className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-white/12 px-2.5 text-[#A1A6B3] hover:border-red-400/50 hover:text-red-300 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {selectedAsset.kind === 'image' && (
                <div className="space-y-5">
                  {maskCheck && maskCheck.status === 'needs-mask' && (
                    <div
                      role="alert"
                      data-testid="poster-date-warning"
                      className="flex items-start gap-2.5 rounded-lg border border-amber-400/35 bg-amber-500/10 p-3.5 text-xs text-amber-200"
                    >
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                      <div className="space-y-1">
                        <p className="font-semibold text-amber-100">
                          Date or expiry text detected on this poster ({maskCheck.matches.join(', ')}).
                        </p>
                        <p className="text-amber-200/85">
                          Drag a rectangle on the image below (or click Add hide mask) to cover dates, seat counts, or offers before assigning this poster to a scene.
                        </p>
                      </div>
                    </div>
                  )}

                  {maskCheck && maskCheck.status === 'masked' && (
                    <div className="flex items-center gap-2 rounded-lg border border-[#C6FF3D]/35 bg-[#C6FF3D]/10 px-3.5 py-2.5 text-xs font-medium text-[#C6FF3D]">
                      <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                      Mask applied ({selectedAsset.masks.length} rectangle
                      {selectedAsset.masks.length === 1 ? '' : 's'}). This poster is unlocked for scenes and export.
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-[#9CA3AF]">
                      <span className="inline-flex items-center gap-1.5">
                        <Square className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                        Drag on preview to add an opaque mask box
                      </span>
                      <button
                        type="button"
                        onClick={handleAddPresetMask}
                        className="inline-flex items-center gap-1 font-semibold text-[#C6FF3D] hover:underline cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Add hide mask
                      </button>
                    </div>
                    <canvas
                      ref={previewCanvasRef}
                      onPointerDown={handlePointerDown}
                      onPointerMove={handlePointerMove}
                      onPointerUp={handlePointerUp}
                      data-testid="poster-mask-canvas"
                      className="w-full touch-none rounded-lg border border-white/12 cursor-crosshair"
                    />
                  </div>

                  {/* Live non-destructive smart cutout background keying */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#090A0C] p-3">
                    <div>
                      <p className="text-xs font-semibold text-[#F5F6F3]">Smart cutout background key</p>
                      <p className="text-[11px] text-[#8E95A4]">
                        Clears solid or checkerboard backdrops live on the 9:16 canvas without losing your original file.
                      </p>
                    </div>
                    <select
                      aria-label="Smart cutout background key"
                      value={selectedAsset.bgKeyMode ?? 'none'}
                      onChange={(e) => {
                        const bgKeyMode = e.target.value as BgKeyMode;
                        onUpdateAsset(selectedAsset.id, {
                          bgKeyMode,
                          isCutoutPng: bgKeyMode !== 'none',
                        });
                      }}
                      className="min-h-[36px] rounded-md border border-white/15 bg-[#111317] px-2.5 text-xs text-[#F5F6F3]"
                    >
                      <option value="none">Off (keep background)</option>
                      <option value="white">White backdrop</option>
                      <option value="green">Green screen</option>
                      <option value="grey">Grey studio matte</option>
                      <option value="checker">Baked checkerboard</option>
                      <option value="dark">Dark backdrop</option>
                    </select>
                  </div>

                  {/* Poster date text check & manual flag */}
                  {selectedAsset.tag === 'poster' && (
                    <div className="space-y-3 border-t border-white/10 pt-4">
                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-[#C5C9D3]">
                          Visible text on poster (checked automatically for dates, seats, and offers)
                        </span>
                        <GuardedInput
                          type="text"
                          value={selectedAsset.posterText}
                          onChangeValue={(v) =>
                            onUpdateAsset(selectedAsset.id, { posterText: v })
                          }
                          onEmojiRejected={onEmojiRejected}
                          placeholder="Example: Workshop 18 May 2026, Limited seats"
                          className="w-full min-h-[40px] rounded-lg border border-white/12 bg-[#090A0C] px-3 py-2 text-xs text-[#F5F6F3] placeholder:text-[#6B7280] focus:border-[#C6FF3D] focus:outline-none"
                        />
                      </label>
                      <label className="inline-flex items-center gap-2 text-xs text-[#C5C9D3] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedAsset.flagDateManually}
                          onChange={(e) =>
                            onUpdateAsset(selectedAsset.id, { flagDateManually: e.target.checked })
                          }
                          className="h-4 w-4 accent-[#C6FF3D]"
                        />
                        Poster contains visible date, seat count, or expiring offer text
                      </label>
                    </div>
                  )}

                  {/* Active masks list */}
                  {selectedAsset.masks.length > 0 && (
                    <div className="space-y-2 border-t border-white/10 pt-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-semibold text-[#F5F6F3]">
                          Hide masks ({selectedAsset.masks.length})
                        </h3>
                        <button
                          type="button"
                          onClick={() => onUpdateAsset(selectedAsset.id, { masks: [] })}
                          className="text-xs text-[#9CA3AF] hover:text-red-300 cursor-pointer"
                        >
                          Clear all
                        </button>
                      </div>
                      <div className="space-y-2">
                        {selectedAsset.masks.map((mask, idx) => (
                          <div
                            key={mask.id}
                            className="flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-[#090A0C] p-2.5 text-[11px]"
                          >
                            <span className="font-mono text-amber-300 w-12">Mask {idx + 1}</span>
                            {(['x', 'y', 'w', 'h'] as const).map((axis) => (
                              <label key={axis} className="inline-flex items-center gap-1 font-mono text-[#9CA3AF]">
                                <span className="uppercase">{axis}</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  value={Math.round(mask[axis] * 100)}
                                  onChange={(e) => {
                                    const pct = Math.max(0, Math.min(100, Number(e.target.value) || 0)) / 100;
                                    onUpdateAsset(selectedAsset.id, {
                                      masks: selectedAsset.masks.map((m) =>
                                        m.id === mask.id ? { ...m, [axis]: pct } : m
                                      ),
                                    });
                                  }}
                                  className="w-12 rounded border border-white/12 bg-[#111317] px-1.5 py-0.5 text-[#F5F6F3] tabular-nums"
                                />
                              </label>
                            ))}
                            <button
                              type="button"
                              aria-label={`Remove mask ${idx + 1}`}
                              onClick={() =>
                                onUpdateAsset(selectedAsset.id, {
                                  masks: selectedAsset.masks.filter((m) => m.id !== mask.id),
                                })
                              }
                              className="ml-auto text-[#9CA3AF] hover:text-red-300 cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Crop sliders */}
                  <div className="space-y-3 border-t border-white/10 pt-4">
                    <div className="flex items-center justify-between">
                      <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F5F6F3]">
                        <Crop className="h-3.5 w-3.5 text-[#C6FF3D]" aria-hidden="true" />
                        Crop frame (%)
                      </h3>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateAsset(selectedAsset.id, {
                            crop: { id: 'crop', x: 0, y: 0, w: 1, h: 1 },
                          })
                        }
                        className="text-xs text-[#9CA3AF] hover:text-white cursor-pointer"
                      >
                        Reset crop
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      {(
                        [
                          ['x', 'Left inset', 0, 80],
                          ['y', 'Top inset', 0, 80],
                          ['w', 'Width', 20, 100],
                          ['h', 'Height', 20, 100],
                        ] as const
                      ).map(([field, label, min, max]) => (
                        <label key={field} className="space-y-1">
                          <span className="flex justify-between text-[#A1A6B3] tabular-nums">
                            <span>{label}</span>
                            <span className="font-mono">{Math.round(selectedAsset.crop[field] * 100)}%</span>
                          </span>
                          <input
                            type="range"
                            min={min}
                            max={max}
                            value={Math.round(selectedAsset.crop[field] * 100)}
                            onChange={(e) => {
                              const val = Number(e.target.value) / 100;
                              const next = { ...selectedAsset.crop, [field]: val };
                              if (next.x + next.w > 1) {
                                if (field === 'x') next.w = Math.max(0.2, 1 - next.x);
                                else next.x = Math.max(0, 1 - next.w);
                              }
                              if (next.y + next.h > 1) {
                                if (field === 'y') next.h = Math.max(0.2, 1 - next.y);
                                else next.y = Math.max(0, 1 - next.h);
                              }
                              onUpdateAsset(selectedAsset.id, { crop: next });
                            }}
                            className="w-full accent-[#C6FF3D] cursor-pointer"
                          />
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Person photo background removal options */}
                  {(selectedAsset.tag === 'person-photo' || selectedAsset.tag === 'avatar') && (
                    <div className="space-y-3 border-t border-white/10 pt-4">
                      <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F5F6F3]">
                        <Scissors className="h-3.5 w-3.5 text-[#C6FF3D]" aria-hidden="true" />
                        Background cutout (optional)
                      </h3>
                      <p className="text-xs text-[#9CA3AF]">
                        Upload a clean transparent cutout PNG anytime, or try local border-color removal for photos against a plain wall.
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          ref={cutoutInputRef}
                          type="file"
                          accept="image/png"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadCutoutPng(selectedAsset, f);
                            e.target.value = '';
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => cutoutInputRef.current?.click()}
                          className="min-h-[38px] rounded-lg border border-white/15 bg-[#090A0C] px-3 py-1.5 text-xs font-semibold text-[#F5F6F3] hover:border-white/35 cursor-pointer"
                        >
                          Upload cutout PNG
                        </button>
                        <button
                          type="button"
                          disabled={isCuttingOut}
                          onClick={() => void handleAutoCutout(selectedAsset)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#C6FF3D]/40 bg-[#C6FF3D]/10 px-3 py-1.5 text-xs font-semibold text-[#C6FF3D] hover:bg-[#C6FF3D]/20 disabled:opacity-55 cursor-pointer"
                        >
                          {isCuttingOut && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                          Auto-remove solid backdrop
                        </button>
                      </div>
                      <label className="flex items-center gap-3 text-xs text-[#A1A6B3]">
                        <span>Edge tolerance</span>
                        <input
                          type="range"
                          min={16}
                          max={95}
                          value={cutoutTolerance}
                          onChange={(e) => setCutoutTolerance(Number(e.target.value))}
                          className="flex-1 accent-[#C6FF3D] cursor-pointer"
                        />
                        <span className="font-mono tabular-nums w-8 text-right">{cutoutTolerance}</span>
                      </label>
                    </div>
                  )}
                </div>
              )}

              {selectedAsset.kind === 'video' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs text-[#A1A6B3]">
                      Extract 1 frame every 2 seconds, detect scene cuts automatically, and label each beat structure.
                    </div>
                    <button
                      type="button"
                      disabled={isAnalyzing}
                      onClick={() => void handleAnalyzeVideo(selectedAsset)}
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#C6FF3D] px-4 py-2 text-xs font-bold text-[#090A0C] hover:bg-[#D5FF6B] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                    >
                      {isAnalyzing ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Film className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {isAnalyzing ? `Analyzing ${analyzePct}%` : 'Analyze frames (every 2s)'}
                    </button>
                  </div>

                  {selectedAsset.referenceFrames.length > 0 ? (
                    <div className="space-y-3">
                      <p className="font-mono text-xs text-[#9CA3AF] tabular-nums">
                        Duration {selectedAsset.durationSec?.toFixed(1) ?? '0.0'}s ·{' '}
                        {selectedAsset.referenceFrames.length} sampled frames ·{' '}
                        {selectedAsset.referenceFrames.filter((f) => f.isCut).length} cut markers
                      </p>
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {selectedAsset.referenceFrames.map((frame) => (
                          <div
                            key={frame.id}
                            className={`overflow-hidden rounded-lg border bg-[#090A0C] ${
                              frame.isCut ? 'border-[#C6FF3D]/60' : 'border-white/10'
                            }`}
                          >
                            {frame.dataUrl ? (
                              <img
                                src={frame.dataUrl}
                                alt={`Frame at ${frame.timeSec} seconds`}
                                referrerPolicy="no-referrer"
                                className="aspect-[9/14] w-full object-cover"
                              />
                            ) : (
                              <div className="flex aspect-[9/14] items-center justify-center text-[11px] text-[#6B7280]">
                                Thumbnail trimmed
                              </div>
                            )}
                            <div className="p-2 space-y-1.5">
                              <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                                <span className="text-[#F5F6F3]">{frame.timeSec.toFixed(1)}s</span>
                                {frame.isCut && (
                                  <span className="text-[#C6FF3D] font-semibold">Cut</span>
                                )}
                              </div>
                              <select
                                aria-label={`Structure label for frame at ${frame.timeSec}s`}
                                value={frame.label}
                                onChange={(e) => {
                                  const nextLabel = e.target.value as ReferenceCutLabel;
                                  onUpdateAsset(selectedAsset.id, {
                                    referenceFrames: selectedAsset.referenceFrames.map((f) =>
                                      f.id === frame.id ? { ...f, label: nextLabel } : f
                                    ),
                                  });
                                }}
                                className="w-full rounded border border-white/12 bg-[#111317] px-1.5 py-1 text-[11px] text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
                              >
                                {CUT_LABELS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="rounded-lg border border-dashed border-white/12 bg-[#090A0C] p-6 text-center text-xs text-[#9CA3AF]">
                      Run Analyze frames to inspect the 2-second contact sheet and label hook, list, story, split screen, or call to action beats.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
