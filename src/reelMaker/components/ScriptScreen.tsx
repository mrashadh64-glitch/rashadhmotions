import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ListOrdered,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  SAMPLE_SIX_LINE_SCRIPT,
  SIX_LINE_SLOTS,
  splitNonEmptyScriptLines,
} from '../sixLineWorkflow';
import {
  ANIMATION_LABELS,
  TEMPLATE_DEFINITIONS,
  detectCtaDeliveryPromises,
  extractFactCheckItems,
  getPosterMaskStatus,
  getReferenceTotalDuration,
  isAssetSelectableForScene,
  removeFactTextFromLine,
} from '../rules';
import type {
  AnimationType,
  ReelProject,
  ScriptLanguageMode,
  ScriptLine,
  ScriptRole,
  TemplateId,
} from '../types';
import { GuardedInput, GuardedTextarea } from './EmojiGuardInput';

interface ScriptScreenProps {
  project: ReelProject;
  onUpdateProject: (patch: Partial<ReelProject>) => void;
  onRegenerateScript: () => void;
  onSelectHookOption: (index: number) => void;
  onUpdateLine: (lineId: string, patch: Partial<ScriptLine>) => void;
  onAddLine: () => void;
  onDeleteLine: (lineId: string) => void;
  onToggleFactVerified: (factId: string) => void;
  onApplySixLineScript: (
    rawText: string,
    autoPair: boolean
  ) =>
    | { ok: true; totalDurationSec: number; hadExtraLinesMerged: boolean }
    | { ok: false; error: string };
  onGoToVoice: () => void;
  onGoToTimeline: () => void;
  onGoToLibrary: () => void;
  onEmojiRejected: (msg: string) => void;
}

const ROLE_LABELS: Record<ScriptRole, string> = {
  hook: 'Hook',
  problem: 'Problem / Agitation',
  solution: 'Solution / Proof',
  cta: 'Call to action',
};

export function ScriptScreen({
  project,
  onUpdateProject,
  onRegenerateScript,
  onSelectHookOption,
  onUpdateLine,
  onAddLine,
  onDeleteLine,
  onToggleFactVerified,
  onApplySixLineScript,
  onGoToVoice,
  onGoToTimeline,
  onGoToLibrary,
  onEmojiRejected,
}: ScriptScreenProps) {
  const [sixLineInput, setSixLineInput] = useState('');
  const [autoPairVisuals, setAutoPairVisuals] = useState(true);
  const [sixLineError, setSixLineError] = useState<string | null>(null);
  const [sixLineCreatedNote, setSixLineCreatedNote] = useState<string | null>(null);
  const parsedPreviewLines = splitNonEmptyScriptLines(sixLineInput);
  const parsedLineCount = parsedPreviewLines.length;

  const handleBuildSixScenes = () => {
    const res = onApplySixLineScript(sixLineInput, autoPairVisuals);
    if (!res.ok) {
      setSixLineError(res.error);
      setSixLineCreatedNote(null);
      return;
    }
    setSixLineError(null);
    setSixLineCreatedNote(
      `Created 6 timed scenes (${res.totalDurationSec.toFixed(1)} s total) with each line mapped to the bottom caption bar.${res.hadExtraLinesMerged ? ' Extra lines beyond 6 were combined into the CTA line.' : ''}`
    );
  };
  const factItems = extractFactCheckItems(project.lines, project.captionCover);
  const verifiedSet = new Set(project.verifiedFactIds);
  const unverifiedCount = factItems.filter((f) => !verifiedSet.has(f.id)).length;
  const ctaPromises = detectCtaDeliveryPromises(
    project.ctaKeyword,
    project.lines,
    project.captionCover.ctaLine
  );
  const refTotal = getReferenceTotalDuration(project.lines);
  const imageAssets = project.assets.filter((a) => a.kind === 'image');
  const unmaskedPosters = imageAssets.filter(
    (a) => getPosterMaskStatus(a).status === 'needs-mask'
  );

  const handleRemoveClaim = (factId: string, sourceId: string, matchedText: string) => {
    if (sourceId === 'caption-cover') {
      const escaped = matchedText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(escaped, 'gi');
      const clean = (s: string) => s.replace(re, '').replace(/\s{2,}/g, ' ').trim();
      const cap = project.captionCover;
      onUpdateProject({
        captionCover: {
          ...cap,
          hookVariants: [
            clean(cap.hookVariants[0]),
            clean(cap.hookVariants[1]),
            clean(cap.hookVariants[2]),
          ],
          valueLines: cap.valueLines.map(clean),
          ctaLine: clean(cap.ctaLine),
          coverHeadline: clean(cap.coverHeadline),
          coverSubline: clean(cap.coverSubline),
        },
        verifiedFactIds: project.verifiedFactIds.filter((id) => id !== factId),
      });
      return;
    }
    const target = project.lines.find((l) => l.id === sourceId);
    if (!target) return;
    onUpdateLine(sourceId, removeFactTextFromLine(target, matchedText));
  };

  return (
    <div className="space-y-7">
      <div className="flex flex-col gap-3 border-b border-white/10 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#9CA3AF]">Module B · Timed structure and fact gate</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#F5F6F3] sm:text-3xl">
            Script builder
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#A1A6B3]">
            Build a 20 to 35 second script with the hook on screen at frame 0. Every number, price, date, percentage, or claim must be confirmed before export unlocks.
          </p>
        </div>
        <span className="font-mono text-xs text-[#C5C9D3] tabular-nums shrink-0">
          Reference total: {refTotal.toFixed(1)} s · {project.lines.length} lines
        </span>
      </div>

      {/* Feature 1: Quick-paste 6-line Tamil/Tanglish script to 6 timed scenes */}
      <section
        data-testid="six-line-script-panel"
        className="rounded-xl border border-[#2F50FF]/45 bg-[#0E1122] p-5 space-y-4"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wide text-[#C6F432]">
              <ListOrdered className="h-3.5 w-3.5" aria-hidden="true" />
              Feature 1 · 6-line script to 6 scenes
            </p>
            <h2 className="mt-1 text-base font-bold text-[#F5F6F3]">
              Paste a 6-line Tamil or Tanglish script
            </h2>
            <p className="mt-1 text-xs text-[#B7BECD]">
              Put one line per scene in order: {SIX_LINE_SLOTS.map((s, i) => `${i + 1} ${s.label}`).join(' · ')}. Each line becomes its own timed scene and bottom caption bar.
            </p>
          </div>
          <span
            data-testid="six-line-counter"
            className={`font-mono text-xs font-semibold tabular-nums shrink-0 ${
              parsedLineCount >= 6 ? 'text-[#C6F432]' : 'text-[#A1A6B3]'
            }`}
          >
            {parsedLineCount} / 6 lines
          </span>
        </div>

        <GuardedTextarea
          rows={6}
          data-testid="six-line-textarea"
          value={sixLineInput}
          onChangeValue={(value) => {
            setSixLineInput(value);
            if (sixLineError) setSixLineError(null);
          }}
          onEmojiRejected={onEmojiRejected}
          placeholder={[
            '1. Hook — scroll-stopping opening question or statement',
            '2. Point 1 — first practical step or insight',
            '3. Point 2 — second step or tool tip',
            '4. Point 3 — third step or example',
            '5. Closing line — short clear takeaway',
            '6. CTA — ask viewers to comment one keyword',
          ].join('\n')}
          className="w-full rounded-lg border border-white/15 bg-[#080915] px-3.5 py-2.5 text-sm leading-relaxed text-[#F5F6F3] font-['Hind_Madurai','Noto_Sans_Tamil',sans-serif] placeholder:text-[#6C7486] focus:border-[#C6F432] focus:outline-none"
        />

        {sixLineError && (
          <p
            role="alert"
            data-testid="six-line-error"
            className="rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-2 text-xs text-red-200"
          >
            {sixLineError}
          </p>
        )}

        {sixLineCreatedNote && (
          <div
            role="status"
            data-testid="six-line-success"
            className="flex flex-col gap-2.5 rounded-lg border border-[#C6F432]/40 bg-[#C6F432]/10 px-3.5 py-2.5 text-xs text-[#E8FCA6] sm:flex-row sm:items-center sm:justify-between"
          >
            <span>{sixLineCreatedNote}</span>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onGoToVoice}
                className="inline-flex items-center gap-1 font-semibold text-[#C6F432] hover:underline cursor-pointer"
              >
                Upload voiceover
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <span aria-hidden="true" className="text-white/25">
                ·
              </span>
              <button
                type="button"
                onClick={onGoToTimeline}
                className="inline-flex items-center gap-1 font-semibold text-white hover:underline cursor-pointer"
              >
                Preview timeline
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <label className="inline-flex items-center gap-2 text-xs text-[#CBD0DC] cursor-pointer">
            <input
              type="checkbox"
              checked={autoPairVisuals}
              onChange={(e) => setAutoPairVisuals(e.target.checked)}
              className="h-4 w-4 accent-[#C6F432]"
            />
            Auto-pair uploaded visuals across the 6 scenes
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="six-line-sample-btn"
              onClick={() => {
                setSixLineInput(SAMPLE_SIX_LINE_SCRIPT);
                setSixLineError(null);
              }}
              className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-white/15 bg-[#090B16] px-3.5 py-1.5 text-xs font-semibold text-[#E5E7EB] hover:border-white/35 cursor-pointer whitespace-nowrap"
            >
              Load sample 6-line script
            </button>
            <button
              type="button"
              data-testid="six-line-build-btn"
              onClick={handleBuildSixScenes}
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-[#C6F432] px-4 py-1.5 text-xs font-bold text-[#0B0C1E] hover:bg-[#D5FA5D] cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Create 6 scenes
            </button>
          </div>
        </div>
      </section>

      {/* Script brief & generator */}
      <section className="rounded-xl border border-white/10 bg-[#111317] p-5 space-y-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#C5C9D3]">Topic</span>
            <GuardedInput
              type="text"
              data-testid="script-topic-input"
              value={project.topic}
              onChangeValue={(topic) => onUpdateProject({ topic })}
              onEmojiRejected={onEmojiRejected}
              className="w-full min-h-[40px] rounded-lg border border-white/12 bg-[#090A0C] px-3 py-2 text-sm text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#C5C9D3]">Audience</span>
            <GuardedInput
              type="text"
              value={project.audience}
              onChangeValue={(audience) => onUpdateProject({ audience })}
              onEmojiRejected={onEmojiRejected}
              className="w-full min-h-[40px] rounded-lg border border-white/12 bg-[#090A0C] px-3 py-2 text-sm text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#C5C9D3]">Language</span>
            <select
              value={project.language}
              onChange={(e) =>
                onUpdateProject({ language: e.target.value as ScriptLanguageMode })
              }
              className="w-full min-h-[40px] rounded-lg border border-white/12 bg-[#090A0C] px-3 py-2 text-sm text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
            >
              <option value="ta-en">Tamil + English</option>
              <option value="ta">Tamil</option>
              <option value="en">English</option>
            </select>
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#C5C9D3]">
              Length ({project.targetDurationSec} s)
            </span>
            <div className="flex min-h-[40px] items-center gap-3 rounded-lg border border-white/12 bg-[#090A0C] px-3">
              <input
                type="range"
                min={20}
                max={35}
                value={project.targetDurationSec}
                onChange={(e) => onUpdateProject({ targetDurationSec: Number(e.target.value) })}
                className="w-full accent-[#C6FF3D] cursor-pointer"
              />
              <span className="font-mono text-xs tabular-nums text-[#F5F6F3]">
                {project.targetDurationSec}s
              </span>
            </div>
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#C5C9D3]">Call-to-action keyword</span>
            <GuardedInput
              type="text"
              value={project.ctaKeyword}
              onChangeValue={(v) => onUpdateProject({ ctaKeyword: v.toUpperCase() })}
              onEmojiRejected={onEmojiRejected}
              className="w-full min-h-[40px] rounded-lg border border-white/12 bg-[#090A0C] px-3 py-2 font-mono text-sm uppercase text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
            />
          </label>
          <div className="flex items-end">
            <button
              type="button"
              onClick={onRegenerateScript}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-[#C6FF3D] px-4 py-2 text-xs font-bold text-[#090A0C] hover:bg-[#D5FF6B] cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Rebuild timed script
            </button>
          </div>
        </div>
      </section>

      {/* 3 Hook Options (frame 0) */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-semibold text-[#F5F6F3]">
            Opening hook options
          </h2>
          <span className="font-mono text-xs text-[#C6FF3D] tabular-nums">
            Visible at frame 0 (0.0 s)
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {project.hookOptions.map((option, idx) => {
            const active = project.selectedHookIndex === idx;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => onSelectHookOption(idx)}
                className={`rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-[#C6FF3D] bg-[#161B12]'
                    : 'border-white/10 bg-[#111317] hover:border-white/25'
                }`}
              >
                <p className="font-mono text-[11px] font-semibold text-[#9CA3AF] tabular-nums">
                  Option {idx + 1} {active ? '· Selected' : ''}
                </p>
                <p className="mt-1.5 text-sm font-medium leading-snug text-[#F5F6F3]">
                  {option}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* CTA delivery promise reminder */}
      {ctaPromises.length > 0 && (
        <div
          role="status"
          data-testid="cta-promise-warning"
          className="flex items-start gap-3 rounded-xl border border-amber-400/35 bg-amber-500/10 p-4 text-xs text-amber-100"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
          <div>
            <p className="font-semibold">
              Delivery reminder: your call to action mentions {ctaPromises.join(', ')}.
            </p>
            <p className="mt-1 text-amber-200/85">
              Make sure that resource or reply flow is ready before publishing this reel.
            </p>
          </div>
        </div>
      )}

      {/* Unmasked posters notice */}
      {unmaskedPosters.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-100">
          <span>
            {unmaskedPosters.length} poster{unmaskedPosters.length === 1 ? ' has' : 's have'} unmasked date text and cannot be selected until masked in Library.
          </span>
          <button
            type="button"
            onClick={onGoToLibrary}
            className="font-semibold text-[#C6FF3D] hover:underline cursor-pointer"
          >
            Mask in Library
          </button>
        </div>
      )}

      {/* Main split: Timed lines + Fact-check panel */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        <div className="xl:col-span-8 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#F5F6F3]">Timed script lines</h2>
            <button
              type="button"
              onClick={onAddLine}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-[#F5F6F3] hover:border-[#C6FF3D] hover:text-[#C6FF3D] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add line
            </button>
          </div>

          <div className="space-y-3">
            {project.lines.map((line, idx) => (
              <div
                key={line.id}
                className="rounded-xl border border-white/10 bg-[#111317] p-4 space-y-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#C6FF3D] tabular-nums">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <select
                      aria-label={`Role for line ${idx + 1}`}
                      value={line.role}
                      onChange={(e) => {
                        const role = e.target.value as ScriptRole;
                        onUpdateLine(line.id, {
                          role,
                          label:
                            role === 'hook'
                              ? 'Hook'
                              : role === 'problem'
                                ? 'Problem'
                                : role === 'cta'
                                  ? 'CTA'
                                  : 'Solution',
                        });
                      }}
                      className="rounded-md border border-white/12 bg-[#090A0C] px-2 py-1 text-xs font-medium text-[#F5F6F3]"
                    >
                      {(['hook', 'problem', 'solution', 'cta'] as ScriptRole[]).map((role) => (
                        <option key={role} value={role}>
                          {ROLE_LABELS[role]}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label={`Template for line ${idx + 1}`}
                      value={line.templateId}
                      onChange={(e) =>
                        onUpdateLine(line.id, { templateId: e.target.value as TemplateId })
                      }
                      className="rounded-md border border-white/12 bg-[#090A0C] px-2 py-1 text-xs text-[#C5C9D3]"
                    >
                      {TEMPLATE_DEFINITIONS.map((tpl) => (
                        <option key={tpl.id} value={tpl.id}>
                          {tpl.shortLabel}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label={`Animation for line ${idx + 1}`}
                      value={line.animation}
                      onChange={(e) =>
                        onUpdateLine(line.id, { animation: e.target.value as AnimationType })
                      }
                      className="rounded-md border border-white/12 bg-[#090A0C] px-2 py-1 text-xs text-[#C5C9D3]"
                    >
                      {(Object.keys(ANIMATION_LABELS) as AnimationType[]).map((anim) => (
                        <option key={anim} value={anim}>
                          {ANIMATION_LABELS[anim]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
                    <label className="inline-flex items-center gap-1 text-[#9CA3AF]">
                      <span>Start</span>
                      <input
                        type="number"
                        step="0.5"
                        min={idx === 0 ? 0 : 0.1}
                        max={idx === 0 ? 0 : 60}
                        readOnly={idx === 0}
                        value={line.refStartSec}
                        onChange={(e) => {
                          const v = Math.max(0, Number(e.target.value) || 0);
                          onUpdateLine(line.id, {
                            refStartSec: idx === 0 ? 0 : v,
                            refEndSec: Math.max((idx === 0 ? 0 : v) + 0.8, line.refEndSec),
                          });
                        }}
                        className="w-16 rounded border border-white/12 bg-[#090A0C] px-1.5 py-1 text-[#F5F6F3] read-only:opacity-65"
                      />
                    </label>
                    <label className="inline-flex items-center gap-1 text-[#9CA3AF]">
                      <span>End</span>
                      <input
                        type="number"
                        step="0.5"
                        min={line.refStartSec + 0.8}
                        max={60}
                        value={line.refEndSec}
                        onChange={(e) => {
                          const v = Math.max(line.refStartSec + 0.8, Number(e.target.value) || 3);
                          onUpdateLine(line.id, { refEndSec: v });
                        }}
                        className="w-16 rounded border border-white/12 bg-[#090A0C] px-1.5 py-1 text-[#F5F6F3]"
                      />
                    </label>
                    {idx > 0 && project.lines.length > 2 && (
                      <button
                        type="button"
                        aria-label={`Delete line ${idx + 1}`}
                        onClick={() => onDeleteLine(line.id)}
                        className="rounded p-1 text-[#9CA3AF] hover:text-red-300 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[#9CA3AF]">On-screen text</span>
                    <GuardedInput
                      type="text"
                      data-testid={`script-line-onscreen-${idx}`}
                      value={line.onScreenText}
                      onChangeValue={(onScreenText) => onUpdateLine(line.id, { onScreenText })}
                      onEmojiRejected={onEmojiRejected}
                      className="w-full min-h-[38px] rounded-lg border border-white/12 bg-[#090A0C] px-3 py-1.5 text-sm text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[#9CA3AF]">
                      Highlight word (optional)
                    </span>
                    <GuardedInput
                      type="text"
                      value={line.highlightWord}
                      onChangeValue={(highlightWord) => onUpdateLine(line.id, { highlightWord })}
                      onEmojiRejected={onEmojiRejected}
                      className="w-full min-h-[38px] rounded-lg border border-white/12 bg-[#090A0C] px-3 py-1.5 text-sm text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[#9CA3AF]">Voiceover text</span>
                    <GuardedTextarea
                      rows={2}
                      data-testid={`script-line-vo-${idx}`}
                      value={line.voiceoverText}
                      onChangeValue={(voiceoverText) => onUpdateLine(line.id, { voiceoverText })}
                      onEmojiRejected={onEmojiRejected}
                      className="w-full rounded-lg border border-white/12 bg-[#090A0C] px-3 py-1.5 text-xs leading-relaxed text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[#9CA3AF]">
                      Tamil caption (sound-off dark pill at 72%)
                    </span>
                    <GuardedTextarea
                      rows={2}
                      value={line.captionTa}
                      onChangeValue={(captionTa) => onUpdateLine(line.id, { captionTa })}
                      onEmojiRejected={onEmojiRejected}
                      className="w-full rounded-lg border border-white/12 bg-[#090A0C] px-3 py-1.5 text-xs leading-relaxed text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[#9CA3AF]">
                      Asset to show (real uploaded images only)
                    </span>
                    <select
                      aria-label={`Asset for line ${idx + 1}`}
                      data-testid={`script-line-asset-${idx}`}
                      value={line.assetId ?? ''}
                      onChange={(e) =>
                        onUpdateLine(line.id, { assetId: e.target.value || null })
                      }
                      className="w-full min-h-[38px] rounded-lg border border-white/12 bg-[#090A0C] px-2.5 py-1.5 text-xs text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
                    >
                      <option value="">Typography only (no image)</option>
                      {imageAssets.map((asset) => {
                        const usable = isAssetSelectableForScene(asset);
                        return (
                          <option key={asset.id} value={asset.id} disabled={!usable}>
                            {asset.name}
                            {!usable ? ' — Mask date in Library first' : ''}
                          </option>
                        );
                      })}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[#9CA3AF]">Supporting line</span>
                    <GuardedInput
                      type="text"
                      value={line.secondaryText}
                      onChangeValue={(secondaryText) => onUpdateLine(line.id, { secondaryText })}
                      onEmojiRejected={onEmojiRejected}
                      className="w-full min-h-[38px] rounded-lg border border-white/12 bg-[#090A0C] px-3 py-1.5 text-xs text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
                    />
                  </label>
                </div>

                {(line.templateId === 'hook-list' || line.templateId === 'promo-poster') && (
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[#9CA3AF]">
                      {line.templateId === 'hook-list'
                        ? 'Numbered list items (one per line, up to 5)'
                        : 'Benefit chips (one per line, up to 3)'}
                    </span>
                    <GuardedTextarea
                      rows={3}
                      value={line.listItems.join('\n')}
                      onChangeValue={(raw) =>
                        onUpdateLine(line.id, {
                          listItems: raw.split('\n').slice(0, 5),
                        })
                      }
                      onEmojiRejected={onEmojiRejected}
                      className="w-full rounded-lg border border-white/12 bg-[#090A0C] px-3 py-1.5 text-xs text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
                    />
                  </label>
                )}

                {line.templateId === 'manual-vs-ai' && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <GuardedInput
                      type="text"
                      aria-label={`Left column text for line ${idx + 1}`}
                      value={line.leftText}
                      onChangeValue={(leftText) => onUpdateLine(line.id, { leftText })}
                      onEmojiRejected={onEmojiRejected}
                      placeholder="Manual column point"
                      className="w-full min-h-[36px] rounded-lg border border-white/12 bg-[#090A0C] px-3 py-1.5 text-xs text-[#F5F6F3]"
                    />
                    <GuardedInput
                      type="text"
                      aria-label={`Right column text for line ${idx + 1}`}
                      value={line.rightText}
                      onChangeValue={(rightText) => onUpdateLine(line.id, { rightText })}
                      onEmojiRejected={onEmojiRejected}
                      placeholder="AI workflow column point"
                      className="w-full min-h-[36px] rounded-lg border border-white/12 bg-[#090A0C] px-3 py-1.5 text-xs text-[#F5F6F3]"
                    />
                  </div>
                )}

                {line.templateId === 'story-alt' && (
                  <label className="inline-flex items-center gap-2 text-xs text-[#C5C9D3] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={line.invertSurface}
                      onChange={(e) => onUpdateLine(line.id, { invertSurface: e.target.checked })}
                      className="h-4 w-4 accent-[#C6FF3D]"
                    />
                    Flip background to alternating light/dark panel for contrast
                  </label>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Sticky Fact Check Panel */}
        <aside
          aria-labelledby="fact-check-heading"
          data-testid="fact-check-panel"
          className="xl:col-span-4 xl:sticky xl:top-20 rounded-xl border border-white/10 bg-[#111317] p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3.5">
            <div>
              <h2 id="fact-check-heading" className="text-base font-semibold text-[#F5F6F3]">
                Fact check gate
              </h2>
              <p className="mt-0.5 text-xs text-[#9CA3AF]">
                Export stays locked until every detected number, price, date, percentage, or claim is ticked or removed.
              </p>
            </div>
            {unverifiedCount === 0 ? (
              <Check className="h-5 w-5 shrink-0 text-[#C6FF3D]" aria-hidden="true" />
            ) : (
              <ShieldAlert className="h-5 w-5 shrink-0 text-amber-300" aria-hidden="true" />
            )}
          </div>

          {factItems.length === 0 ? (
            <p className="rounded-lg border border-[#C6FF3D]/30 bg-[#C6FF3D]/8 p-3.5 text-xs leading-relaxed text-[#D8F98B]">
              No numbers, prices, dates, percentages, or result claims detected. Fact check is clear for export.
            </p>
          ) : (
            <div className="space-y-3">
              <p className="font-mono text-xs tabular-nums text-[#C5C9D3]">
                {factItems.length - unverifiedCount} of {factItems.length} confirmed ·{' '}
                <span className={unverifiedCount === 0 ? 'text-[#C6FF3D]' : 'text-amber-300'}>
                  {unverifiedCount === 0 ? 'Clear' : `${unverifiedCount} blocking export`}
                </span>
              </p>

              <ul className="space-y-2.5">
                {factItems.map((item) => {
                  const checked = verifiedSet.has(item.id);
                  return (
                    <li
                      key={item.id}
                      className={`rounded-lg border p-3 space-y-2 ${
                        checked
                          ? 'border-white/10 bg-[#090A0C]/60'
                          : 'border-amber-400/35 bg-amber-500/8'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#F5F6F3]">
                            {item.matchedText}
                          </p>
                          <p className="text-[11px] text-[#9CA3AF]">
                            {item.category} · {item.sourceLabel}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveClaim(item.id, item.sourceId, item.matchedText)}
                          className="shrink-0 text-[11px] font-medium text-red-300 hover:underline cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                      <p className="text-[11px] text-[#A1A6B3] leading-snug">{item.snippet}</p>
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-[#F5F6F3] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => onToggleFactVerified(item.id)}
                          className="h-4 w-4 accent-[#C6FF3D]"
                        />
                        I can prove this
                      </label>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
