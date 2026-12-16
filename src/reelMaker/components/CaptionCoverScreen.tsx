import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, Copy, Download, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { renderCoverFrame } from '../canvasRenderer';
import { TECHMAN_AI_LABEL_REMINDER, detectGuaranteeClaims } from '../director';
import { downloadBlob, exportCoverPng, slugifyFilename } from '../exporter';
import {
  LANGUAGE_LABELS,
  buildCaptionAndCover,
  evaluateExportReadiness,
  formatFullCaption,
  isAssetSelectableForScene,
} from '../rules';
import type { BrandSettings, CaptionCoverData, ReelProject } from '../types';
import { GuardedInput, GuardedTextarea } from './EmojiGuardInput';

interface CaptionCoverScreenProps {
  project: ReelProject;
  brand: BrandSettings;
  imageMap: Map<string, HTMLImageElement>;
  onUpdateCaptionCover: (patch: Partial<CaptionCoverData>) => void;
  onEmojiRejected: (msg: string) => void;
  onStatusMessage: (msg: string, tone?: 'info' | 'error') => void;
}

export function CaptionCoverScreen({
  project,
  brand,
  imageMap,
  onUpdateCaptionCover,
  onEmojiRejected,
  onStatusMessage,
}: CaptionCoverScreenProps) {
  const [copied, setCopied] = useState(false);
  const [downloadingCover, setDownloadingCover] = useState(false);
  const coverCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const data = project.captionCover;
  const readiness = evaluateExportReadiness(project);
  const fullCaption = formatFullCaption(data);
  const guaranteeWarnings = detectGuaranteeClaims(fullCaption);
  const imageAssets = project.assets.filter((a) => a.kind === 'image');

  useEffect(() => {
    const ctx = coverCanvasRef.current?.getContext('2d');
    if (!ctx) return;
    renderCoverFrame({
      ctx,
      width: 360,
      height: 640,
      project,
      brand,
      imageMap,
    });
  }, [project, brand, imageMap]);

  const handleRegenerate = () => {
    const fresh = buildCaptionAndCover({
      topic: project.topic,
      audience: project.audience,
      language: project.language,
      ctaKeyword: project.ctaKeyword,
      brand,
      coverAssetId: data.coverAssetId,
    });
    onUpdateCaptionCover(fresh);
    onStatusMessage(`Generated caption and cover copy in ${LANGUAGE_LABELS[project.language]}.`);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fullCaption);
      setCopied(true);
      onStatusMessage('Copied full Instagram caption to clipboard.');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onStatusMessage('Clipboard copy was blocked by the browser. Select the text box manually.', 'error');
    }
  };

  const handleDownloadCover = async () => {
    if (!readiness.canExport) {
      onStatusMessage(readiness.blockers[0] || 'Clear Fact Check first.', 'error');
      return;
    }
    setDownloadingCover(true);
    try {
      const blob = await exportCoverPng(project, brand, imageMap);
      downloadBlob(blob, `${slugifyFilename(project.name)}-cover-1080x1920.png`);
      onStatusMessage('Downloaded 1080×1920 cover PNG.');
    } catch (err) {
      onStatusMessage(err instanceof Error ? err.message : 'Cover download failed.', 'error');
    } finally {
      setDownloadingCover(false);
    }
  };

  return (
    <div className="space-y-7">
      <div className="flex flex-col gap-3 border-b border-white/10 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#9CA3AF]">
            Module G · {LANGUAGE_LABELS[project.language]} · Plain text, no emoji
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#F5F6F3] sm:text-3xl">
            Caption and cover
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#A1A6B3]">
            Structured for clarity: hook line, two to four short value lines, one call to action, one save-and-share line, and three to five hashtags with zero reach or income promises.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRegenerate}
          className="inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-lg bg-[#C6FF3D] px-4 py-2 text-xs font-bold text-[#090A0C] hover:bg-[#D5FF6B] cursor-pointer whitespace-nowrap"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Regenerate copy
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        <div className="xl:col-span-7 space-y-5">
          {/* 3 Hook Variants */}
          <section className="rounded-xl border border-white/10 bg-[#111317] p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[#F5F6F3]">Hook variants (choose one)</h2>
            <div className="space-y-2.5">
              {data.hookVariants.map((variant, idx) => {
                const selected = data.selectedHookIndex === idx;
                return (
                  <div
                    key={idx}
                    className={`rounded-lg border p-3 space-y-2 ${
                      selected
                        ? 'border-[#C6FF3D] bg-[#161B12]'
                        : 'border-white/10 bg-[#090A0C]'
                    }`}
                  >
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#D5D9E2] cursor-pointer">
                      <input
                        type="radio"
                        name="caption-hook-variant"
                        checked={selected}
                        onChange={() => onUpdateCaptionCover({ selectedHookIndex: idx })}
                        className="accent-[#C6FF3D]"
                      />
                      Hook variant {idx + 1}
                    </label>
                    <GuardedInput
                      type="text"
                      aria-label={`Hook variant ${idx + 1} text`}
                      value={variant}
                      onChangeValue={(nextVal) => {
                        const copy: [string, string, string] = [...data.hookVariants] as [
                          string,
                          string,
                          string,
                        ];
                        copy[idx] = nextVal;
                        onUpdateCaptionCover({ hookVariants: copy });
                      }}
                      onEmojiRejected={onEmojiRejected}
                      className="w-full min-h-[38px] rounded-md border border-white/12 bg-[#111317] px-3 py-1.5 text-sm text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
                    />
                  </div>
                );
              })}
            </div>
          </section>

          {/* Value lines, CTA, save/share, hashtags */}
          <section className="rounded-xl border border-white/10 bg-[#111317] p-5 space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#F5F6F3]">
                  Short value lines ({data.valueLines.length} of 4)
                </span>
                {data.valueLines.length < 4 && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateCaptionCover({ valueLines: [...data.valueLines, ''] })
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#C6FF3D] hover:underline cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add line
                  </button>
                )}
              </div>
              {data.valueLines.map((line, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <GuardedInput
                    type="text"
                    aria-label={`Value line ${idx + 1}`}
                    value={line}
                    onChangeValue={(next) =>
                      onUpdateCaptionCover({
                        valueLines: data.valueLines.map((item, i) => (i === idx ? next : item)),
                      })
                    }
                    onEmojiRejected={onEmojiRejected}
                    className="flex-1 min-h-[38px] rounded-lg border border-white/12 bg-[#090A0C] px-3 py-1.5 text-xs text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
                  />
                  {data.valueLines.length > 2 && (
                    <button
                      type="button"
                      aria-label={`Remove value line ${idx + 1}`}
                      onClick={() =>
                        onUpdateCaptionCover({
                          valueLines: data.valueLines.filter((_, i) => i !== idx),
                        })
                      }
                      className="rounded p-2 text-[#9CA3AF] hover:text-red-300 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {data.commentQuestion !== undefined && (
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#F5F6F3]">Comment question</span>
                <GuardedInput
                  type="text"
                  value={data.commentQuestion}
                  onChangeValue={(commentQuestion) => onUpdateCaptionCover({ commentQuestion })}
                  onEmojiRejected={onEmojiRejected}
                  className="w-full min-h-[38px] rounded-lg border border-white/12 bg-[#090A0C] px-3 py-1.5 text-xs text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
                />
              </label>
            )}

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#F5F6F3]">Call-to-action line</span>
              <GuardedInput
                type="text"
                value={data.ctaLine}
                onChangeValue={(ctaLine) => onUpdateCaptionCover({ ctaLine })}
                onEmojiRejected={onEmojiRejected}
                className="w-full min-h-[38px] rounded-lg border border-white/12 bg-[#090A0C] px-3 py-1.5 text-xs text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#F5F6F3]">
                {data.sendLine !== undefined ? 'SAVE line' : 'Save and share line'}
              </span>
              <GuardedInput
                type="text"
                value={data.saveShareLine}
                onChangeValue={(saveShareLine) => onUpdateCaptionCover({ saveShareLine })}
                onEmojiRejected={onEmojiRejected}
                className="w-full min-h-[38px] rounded-lg border border-white/12 bg-[#090A0C] px-3 py-1.5 text-xs text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
              />
            </label>

            {data.sendLine !== undefined && (
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#F5F6F3]">SEND line</span>
                <GuardedInput
                  type="text"
                  value={data.sendLine}
                  onChangeValue={(sendLine) => onUpdateCaptionCover({ sendLine })}
                  onEmojiRejected={onEmojiRejected}
                  className="w-full min-h-[38px] rounded-lg border border-white/12 bg-[#090A0C] px-3 py-1.5 text-xs text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
                />
              </label>
            )}

            <label className="block space-y-1.5">
              <span className="flex justify-between text-xs font-semibold text-[#F5F6F3]">
                <span>Hashtags (3 to 5, space-separated)</span>
                <span
                  className={`font-mono font-normal tabular-nums ${
                    data.hashtags.length >= 3 && data.hashtags.length <= 5
                      ? 'text-[#C6FF3D]'
                      : 'text-amber-300'
                  }`}
                >
                  {data.hashtags.length} / 5
                </span>
              </span>
              <GuardedInput
                type="text"
                data-testid="caption-hashtags-input"
                value={data.hashtags.join(' ')}
                onChangeValue={(raw) =>
                  onUpdateCaptionCover({
                    hashtags: raw
                      .split(/\s+/)
                      .filter(Boolean)
                      .map((t) => (t.startsWith('#') ? t : `#${t}`))
                      .slice(0, 5),
                  })
                }
                onEmojiRejected={onEmojiRejected}
                className="w-full min-h-[38px] rounded-lg border border-white/12 bg-[#090A0C] px-3 py-1.5 font-mono text-xs text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
              />
            </label>

            <label className="flex items-start gap-2.5 rounded-lg border border-white/10 bg-[#090A0C] p-3 text-xs text-[#D5D9E2] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(data.containsRealisticAi)}
                onChange={(e) =>
                  onUpdateCaptionCover({
                    containsRealisticAi: e.target.checked,
                    aiLabelReminder: e.target.checked ? TECHMAN_AI_LABEL_REMINDER : null,
                  })
                }
                className="mt-0.5 accent-[#C6FF3D]"
              />
              <span>
                Video contains AI-generated people or realistic AI content (Instagram AI label required).
              </span>
            </label>
          </section>

          {data.containsRealisticAi && (
            <div
              role="alert"
              data-testid="caption-ai-label-reminder"
              className="flex items-start gap-2.5 rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-100"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
              <span>{data.aiLabelReminder || TECHMAN_AI_LABEL_REMINDER}</span>
            </div>
          )}

          {guaranteeWarnings.length > 0 && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-xs text-red-200"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" aria-hidden="true" />
              <span>
                Remove reach or income guarantee phrases before posting: {guaranteeWarnings.join(', ')}.
              </span>
            </div>
          )}

          {/* Ready-to-paste preview */}
          <section className="rounded-xl border border-white/10 bg-[#111317] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#F5F6F3]">Final assembled caption</h2>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-[#F5F6F3] hover:border-[#C6FF3D] hover:text-[#C6FF3D] cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#C6FF3D]" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Copy caption
                  </>
                )}
              </button>
            </div>
            <GuardedTextarea
              readOnly
              aria-label="Final assembled caption"
              data-testid="caption-final-output"
              rows={8}
              value={fullCaption}
              onChangeValue={() => undefined}
              onEmojiRejected={onEmojiRejected}
              className="w-full rounded-lg border border-white/10 bg-[#090A0C] p-3.5 text-xs leading-relaxed text-[#E5E7EB]"
            />
          </section>
        </div>

        {/* Live Cover Preview + Fields */}
        <aside className="xl:col-span-5 rounded-xl border border-white/10 bg-[#111317] p-5 space-y-4">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold text-[#F5F6F3]">Cover art suggestion</h2>
            <span className="font-mono text-[11px] text-[#9CA3AF] tabular-nums">1080×1920 PNG</span>
          </div>

          <div className="flex justify-center rounded-lg border border-white/10 bg-[#090A0C] p-3">
            <canvas
              ref={coverCanvasRef}
              width={360}
              height={640}
              className="aspect-[9/16] w-full max-w-[240px] rounded"
            />
          </div>

          <label className="block space-y-1">
            <span className="text-xs text-[#A1A6B3]">Cover headline</span>
            <GuardedInput
              type="text"
              value={data.coverHeadline}
              onChangeValue={(coverHeadline) => onUpdateCaptionCover({ coverHeadline })}
              onEmojiRejected={onEmojiRejected}
              className="w-full min-h-[38px] rounded-lg border border-white/12 bg-[#090A0C] px-3 text-sm text-[#F5F6F3]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs text-[#A1A6B3]">Cover subtitle</span>
            <GuardedInput
              type="text"
              value={data.coverSubline}
              onChangeValue={(coverSubline) => onUpdateCaptionCover({ coverSubline })}
              onEmojiRejected={onEmojiRejected}
              className="w-full min-h-[38px] rounded-lg border border-white/12 bg-[#090A0C] px-3 text-xs text-[#F5F6F3]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs text-[#A1A6B3]">Cover image (real uploaded media)</span>
            <select
              value={data.coverAssetId ?? ''}
              onChange={(e) => onUpdateCaptionCover({ coverAssetId: e.target.value || null })}
              className="w-full min-h-[38px] rounded-lg border border-white/12 bg-[#090A0C] px-2.5 text-xs text-[#F5F6F3]"
            >
              <option value="">Typography only</option>
              {imageAssets.map((asset) => {
                const ok = isAssetSelectableForScene(asset);
                return (
                  <option key={asset.id} value={asset.id} disabled={!ok}>
                    {asset.name}
                    {!ok ? ' — Mask date first' : ''}
                  </option>
                );
              })}
            </select>
          </label>

          <button
            type="button"
            disabled={!readiness.canExport || downloadingCover}
            onClick={() => void handleDownloadCover()}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[#C6FF3D] px-4 py-2 text-xs font-bold text-[#090A0C] hover:bg-[#D5FF6B] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {readiness.canExport
              ? downloadingCover
                ? 'Exporting cover...'
                : 'Download cover PNG'
              : 'Clear Fact Check to download'}
          </button>
          <p className="text-center text-[11px] text-[#8E95A3]">
            Reach depends on watch time, saves and shares.
          </p>
        </aside>
      </div>
    </div>
  );
}
