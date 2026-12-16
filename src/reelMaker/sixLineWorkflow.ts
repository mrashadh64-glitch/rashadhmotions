import { sanitizeCtaKeyword, sanitizePlainText } from './rules.ts';
import type { ScriptLine, ScriptRole, TemplateId } from './types.ts';

export const SIX_LINE_SLOTS: ReadonlyArray<{
  index: number;
  label: string;
  role: ScriptRole;
  templateId: TemplateId;
  hint: string;
  invertSurface: boolean;
}> = [
  {
    index: 0,
    label: 'Hook',
    role: 'hook',
    templateId: 'hook-list',
    hint: 'Line 1 — Hook (stops the scroll, shown at frame 0)',
    invertSurface: false,
  },
  {
    index: 1,
    label: 'Point 1',
    role: 'problem',
    templateId: 'story-alt',
    hint: 'Line 2 — Point 1 (first insight or step)',
    invertSurface: true,
  },
  {
    index: 2,
    label: 'Point 2',
    role: 'solution',
    templateId: 'story-alt',
    hint: 'Line 3 — Point 2 (second insight or step)',
    invertSurface: false,
  },
  {
    index: 3,
    label: 'Point 3',
    role: 'solution',
    templateId: 'story-alt',
    hint: 'Line 4 — Point 3 (third insight or step)',
    invertSurface: true,
  },
  {
    index: 4,
    label: 'Closing',
    role: 'solution',
    templateId: 'story-alt',
    hint: 'Line 5 — Closing line (summary takeaway)',
    invertSurface: false,
  },
  {
    index: 5,
    label: 'CTA',
    role: 'cta',
    templateId: 'cta-card',
    hint: 'Line 6 — Call to action (comment keyword)',
    invertSurface: false,
  },
];

export const SAMPLE_SIX_LINE_SCRIPT = [
  'Daily AI workflow slow-aa irukka? Intha method paarunga.',
  'Step 1: Unmaiyaana topic-ai oru clear six-line script-aa ezhuthunga.',
  'Step 2: Voiceover upload panni pause cut points-ai sync pannunga.',
  'Step 3: Brand avatar matrum bold Tamil captions-ai add pannunga.',
  'Oru reel edit panna aagura time romba kuraiyum, clarity athigamaagum.',
  'Full prompt sheet venumna GUIDE nu comment pannunga, save pannikonga.',
].join('\n');

const LABEL_PREFIX_RE =
  /^(?:line\s*\d+|scene\s*\d+|hook|point\s*\d+|step\s*\d+|closing(?:\s*line)?|outro|cta|call\s*to\s*action)\s*[:\-–—.]\s*/i;

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'your',
  'you',
  'are',
  'oru',
  'intha',
  'antha',
  'nu',
  'la',
  'ai',
  'ku',
]);

function pickHighlightWord(line: string, fallback = ''): string {
  const tokens = line
    .replace(/["""'.,!?;:()[\]]+/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);
  const upperToken = tokens.find((t) => /^[A-Z]{2,12}$/.test(t));
  if (upperToken) return upperToken;
  const meaningful = tokens
    .filter((t) => t.length >= 4 && !STOP_WORDS.has(t.toLowerCase()))
    .sort((a, b) => b.length - a.length);
  return meaningful[0] || tokens[0] || fallback;
}

function extractKeywordFromCta(ctaLine: string, fallbackKeyword: string): string {
  const quoted = ctaLine.match(/["'“”]([A-Za-z][A-Za-z0-9_-]{1,14})["'“”]/);
  if (quoted?.[1]) return sanitizeCtaKeyword(quoted[1]);
  const commentPhrase = ctaLine.match(/(?:comment|type|reply|dm)\s+([A-Za-z][A-Za-z0-9_-]{1,14})/i);
  if (commentPhrase?.[1] && !['pannunga', 'below', 'here', 'now', 'this'].includes(commentPhrase[1].toLowerCase())) {
    return sanitizeCtaKeyword(commentPhrase[1]);
  }
  const tamilNu = ctaLine.match(/\b([A-Z]{2,14})\s+(?:nu|endru|ennu|comment)\b/);
  if (tamilNu?.[1]) return sanitizeCtaKeyword(tamilNu[1]);
  return sanitizeCtaKeyword(fallbackKeyword || 'GUIDE');
}

function compactOnScreenHeadline(line: string): string {
  const words = line.split(/\s+/).filter(Boolean);
  if (words.length <= 6) return line;
  const mid = Math.ceil(Math.min(words.length, 10) / 2);
  const kept = words.slice(0, 10);
  return `${kept.slice(0, mid).join(' ')}\n${kept.slice(mid).join(' ')}`;
}

export function splitNonEmptyScriptLines(rawText: string): string[] {
  return rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => sanitizePlainText(line).replace(LABEL_PREFIX_RE, '').trim())
    .filter(Boolean);
}

export function parseSixLineScript(
  rawText: string,
  options?: {
    targetDurationSec?: number;
    fallbackKeyword?: string;
    existingLines?: ScriptLine[];
  }
):
  | { ok: true; lines: ScriptLine[]; ctaKeyword: string; totalDurationSec: number; hadExtraLinesMerged: boolean }
  | { ok: false; error: string; lineCount: number } {
  const cleanedLines = splitNonEmptyScriptLines(rawText);
  if (cleanedLines.length < 6) {
    return {
      ok: false,
      lineCount: cleanedLines.length,
      error: `Found ${cleanedLines.length} of 6 lines. Paste 6 separate lines: Hook, Point 1, Point 2, Point 3, Closing line, and CTA.`,
    };
  }

  let sixLines = cleanedLines.slice(0, 6);
  let hadExtraLinesMerged = false;
  if (cleanedLines.length > 6) {
    sixLines = [
      cleanedLines[0],
      cleanedLines[1],
      cleanedLines[2],
      cleanedLines[3],
      cleanedLines[4],
      cleanedLines.slice(5).join(' '),
    ];
    hadExtraLinesMerged = true;
  }

  const targetTotal = Math.max(20, Math.min(35, Number(options?.targetDurationSec ?? 26) || 26));
  const weights = sixLines.map((text, idx) => {
    const words = text.split(/\s+/).filter(Boolean).length;
    const baseWeight = idx === 0 ? 0.85 : idx === 5 ? 1.0 : 1.05;
    return Math.max(2.5, words * 0.42) * baseWeight;
  });
  const totalWeight = weights.reduce((sum, w) => sum + w, 0) || 6;

  let cursor = 0;
  const durations = weights.map((w, idx) => {
    const raw = (w / totalWeight) * targetTotal;
    const minDur = idx === 0 ? 2.5 : idx === 5 ? 3.2 : 3.0;
    return Number(Math.max(minDur, Math.min(8.5, raw)).toFixed(1));
  });

  // Normalize exact sum softly back toward targetTotal (staying within [20, 35])
  const currentSum = durations.reduce((sum, d) => sum + d, 0);
  if (Math.abs(currentSum - targetTotal) > 0.2) {
    const scale = targetTotal / currentSum;
    for (let i = 0; i < durations.length; i += 1) {
      durations[i] = Number(Math.max(2.2, durations[i] * scale).toFixed(1));
    }
  }

  const ctaKeyword = extractKeywordFromCta(sixLines[5], options?.fallbackKeyword || 'GUIDE');
  const existing = options?.existingLines ?? [];

  const lines: ScriptLine[] = SIX_LINE_SLOTS.map((slot, idx) => {
    const fullLine = sixLines[idx];
    const startSec = idx === 0 ? 0 : Number(cursor.toFixed(1));
    const endSec = Number((startSec + durations[idx]).toFixed(1));
    cursor = endSec;
    const prev = existing[idx];
    const onScreen = idx === 5 ? `Comment "${ctaKeyword}"` : compactOnScreenHeadline(fullLine);

    return {
      id: `six-line-${idx + 1}`,
      role: slot.role,
      label: slot.label,
      refStartSec: startSec,
      refEndSec: endSec,
      onScreenText: onScreen,
      secondaryText: idx === 5 ? fullLine : '',
      highlightWord: idx === 5 ? ctaKeyword : pickHighlightWord(fullLine, slot.label),
      voiceoverText: fullLine,
      captionTa: fullLine,
      assetId: prev?.assetId ?? null,
      secondaryAssetIds: [],
      listItems: [],
      leftHeading: 'Before',
      leftText: '',
      rightHeading: 'After',
      rightText: '',
      counterTarget: null,
      counterSuffix: '',
      animation: 'word-pop',
      cutoutMotion: prev?.cutoutMotion,
      templateId: slot.templateId,
      invertSurface: slot.invertSurface,
    };
  });

  return {
    ok: true,
    lines,
    ctaKeyword,
    totalDurationSec: Number(cursor.toFixed(1)),
    hadExtraLinesMerged,
  };
}
