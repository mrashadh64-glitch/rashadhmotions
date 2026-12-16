import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_BRAND_SETTINGS,
  FINAL_CTA_TAIL_SEC,
  buildCaptionAndCover,
  buildStructuredScript,
  buildTimeWarpAnchors,
  canAffordTts,
  compileTimelineScenes,
  computePunchZoom,
  containsEmoji,
  createProject,
  detectCtaDeliveryPromises,
  detectSpeechSegmentsFromRms,
  easeOutBack,
  easeOutCubic,
  evaluateExportReadiness,
  extractFactCheckItems,
  formatFullCaption,
  getEffectiveTotalDuration,
  getPosterMaskStatus,
  mapOutputTimeToReferenceTime,
  mapSegmentsToScriptLines,
  parseProjectBundle,
  serializeProjectBundle,
  stripEmojis,
} from './rules';
import type { MediaAssetMeta } from './types';

function makePosterAsset(overrides: Partial<MediaAssetMeta> = {}): MediaAssetMeta {
  return {
    id: 'asset-poster-1',
    name: 'ai-workshop-march-2026.png',
    mimeType: 'image/png',
    kind: 'image',
    tag: 'poster',
    sizeBytes: 12000,
    width: 1080,
    height: 1350,
    thumbnailDataUrl: 'data:image/png;base64,',
    crop: { id: 'crop', x: 0, y: 0, w: 1, h: 1 },
    masks: [],
    posterText: '',
    flagDateManually: false,
    isCutoutPng: false,
    referenceFrames: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

test('emoji guardrail rejects and strips emojis while preserving Tamil Unicode', () => {
  const input = 'தமிழ் AI workflow \u{1F525} guide \u{1F680}';
  assert.equal(containsEmoji(input), true);
  const { cleaned, removed } = stripEmojis(input);
  assert.equal(removed, true);
  assert.equal(containsEmoji(cleaned), false);
  assert.equal(cleaned, 'தமிழ் AI workflow guide ');
  assert.equal(containsEmoji('வணக்கம் Mohammed Rashadh'), false);
});

test('poster date detection requires at least one mask before poster is usable', () => {
  const datedPoster = makePosterAsset();
  const beforeMask = getPosterMaskStatus(datedPoster);
  assert.equal(beforeMask.status, 'needs-mask');
  assert.ok(beforeMask.matches.length >= 1);

  const maskedPoster = makePosterAsset({
    masks: [{ id: 'm1', x: 0.1, y: 0.75, w: 0.5, h: 0.12 }],
  });
  assert.equal(getPosterMaskStatus(maskedPoster).status, 'masked');

  const cleanPoster = makePosterAsset({ name: 'studio-desk.png', posterText: 'Simple diagram' });
  assert.equal(getPosterMaskStatus(cleanPoster).status, 'clear');
});

test('generated 30s script starts hook at frame 0, offers 3 hooks, and contains no emojis or fake stats', () => {
  const built = buildStructuredScript({
    topic: 'Prompt organization',
    audience: 'students',
    language: 'ta-en',
    targetDurationSec: 30,
    ctaKeyword: 'START',
    templateId: 'hook-list',
    brand: DEFAULT_BRAND_SETTINGS,
  });
  assert.equal(built.hookOptions.length, 3);
  assert.equal(built.lines[0].refStartSec, 0);
  assert.equal(built.lines[built.lines.length - 1].refEndSec, 30);

  for (const line of built.lines) {
    assert.equal(containsEmoji(line.onScreenText), false);
    assert.equal(containsEmoji(line.voiceoverText), false);
    assert.equal(containsEmoji(line.captionTa), false);
  }
  const facts = extractFactCheckItems(built.lines);
  assert.equal(facts.length, 0);
});

test('fact-check panel catches numbers, percentages, and prices and gates export until verified', () => {
  const project = createProject({
    topic: 'Voice editing routine',
    audience: 'creators',
    language: 'en',
    targetDurationSec: 30,
    ctaKeyword: 'PDF',
    brand: DEFAULT_BRAND_SETTINGS,
  });
  assert.equal(evaluateExportReadiness(project).canExport, true);

  project.lines[1].onScreenText = 'Save 50% time for Rs 999 in 7 days';
  const blocked = evaluateExportReadiness(project);
  assert.equal(blocked.canExport, false);
  assert.ok(blocked.unverifiedFacts.some((f) => f.category === 'percentage'));
  assert.ok(blocked.unverifiedFacts.some((f) => f.category === 'price'));
  assert.ok(blocked.unverifiedFacts.some((f) => f.category === 'number'));
  assert.ok(blocked.ctaPromises.includes('PDF resource'));

  project.verifiedFactIds = blocked.unverifiedFacts.map((f) => f.id);
  assert.equal(evaluateExportReadiness(project).canExport, true);

  // Delivery promise helper flags DM and template wording
  const promises = detectCtaDeliveryPromises('TEMPLATE', project.lines, 'Send DM for template link');
  assert.ok(promises.includes('Template file'));
  assert.ok(promises.includes('Direct message (DM)'));
});

test('RMS speech detector uses -38 dB threshold and merges gaps shorter than 0.15 s', () => {
  // 20 ms hop: 10 frames silence, 20 frames speech, 4 frames dip (0.08s -> merge), 20 frames speech, 15 frames silence (0.30s -> split), 15 frames speech
  const frames = [
    ...Array(10).fill(-60),
    ...Array(20).fill(-22),
    ...Array(4).fill(-52),
    ...Array(20).fill(-24),
    ...Array(15).fill(-58),
    ...Array(15).fill(-20),
    ...Array(5).fill(-62),
  ];
  const segments = detectSpeechSegmentsFromRms(frames, 0.02, -38, 0.15, 0.08);
  assert.equal(segments.length, 2);
  assert.equal(segments[0].startSec, 0.2);
  assert.equal(segments[0].endSec, 1.08);
  assert.equal(segments[1].startSec, 1.38);
  assert.equal(segments[1].endSec, 1.68);
});

test('segment mapping and piecewise-linear time warp lead scenes by 0.05s and hold final CTA >= 2s', () => {
  const project = createProject({
    topic: 'Camera framing tips',
    audience: 'creators',
    language: 'en',
    targetDurationSec: 28,
    brand: DEFAULT_BRAND_SETTINGS,
  });
  const segments = project.lines.map((_, idx) => ({
    id: `seg-${idx + 1}`,
    startSec: idx * 3.0 + 0.3,
    endSec: idx * 3.0 + 2.4,
    rmsDb: -18,
    peakDb: -4,
  }));
  const voiceDuration = 18.6;
  const mappings = mapSegmentsToScriptLines(project.lines, segments, voiceDuration);
  assert.equal(mappings.length, project.lines.length);
  assert.equal(mappings[0].sceneStartSec, 0);
  assert.equal(mappings[1].sceneStartSec, Number((segments[1].startSec - 0.05).toFixed(3)));

  project.voice = {
    id: 'v-1',
    name: 'take.wav',
    source: 'uploaded',
    mimeType: 'audio/wav',
    durationSec: voiceDuration,
    sampleRate: 44100,
    originalLufs: -21,
    normalizedLufs: -15,
    peakDb: -1.6,
    createdAt: '2026-01-01T00:00:00.000Z',
    segments,
    mappings,
    waveformPeaks: [0.5],
  };

  const totalOut = getEffectiveTotalDuration(project.lines, project.voice);
  assert.ok(totalOut >= voiceDuration + FINAL_CTA_TAIL_SEC);

  const anchors = buildTimeWarpAnchors(project.lines, project.voice);
  const mappedRef = mapOutputTimeToReferenceTime(mappings[1].sceneStartSec, anchors);
  assert.ok(Math.abs(mappedRef - project.lines[1].refStartSec) < 0.01);

  const scenes = compileTimelineScenes(project, DEFAULT_BRAND_SETTINGS);
  assert.equal(scenes[0].outStartSec, 0);
  assert.equal(scenes[scenes.length - 1].outEndSec, totalOut);
});

test('TTS credit estimator blocks generation plainly when credits are insufficient', () => {
  const ok = canAffordTts(240, { ttsMonthlyQuotaChars: 1000, ttsUsedChars: 400 });
  assert.equal(ok.allowed, true);
  assert.equal(ok.remaining, 600);

  const denied = canAffordTts(700, { ttsMonthlyQuotaChars: 1000, ttsUsedChars: 400 });
  assert.equal(denied.allowed, false);
  assert.equal(denied.shortfall, 100);
  assert.match(denied.message, /Not enough voice credits/i);
});

test('caption generator produces 3 hooks, 3-5 hashtags, and zero emojis', () => {
  const cap = buildCaptionAndCover({
    topic: 'Meeting notes automation',
    audience: 'engineers',
    language: 'ta-en',
    ctaKeyword: 'NOTES',
    brand: DEFAULT_BRAND_SETTINGS,
  });
  assert.equal(cap.hookVariants.length, 3);
  assert.ok(cap.hashtags.length >= 3 && cap.hashtags.length <= 5);
  assert.equal(containsEmoji(formatFullCaption(cap)), false);
});

test('project JSON bundle round-trips timings, edits, and verified facts deterministically', () => {
  const project = createProject({
    name: 'Roundtrip Test Reel',
    topic: 'Clean audio setup',
    audience: 'podcasters',
    language: 'ta-en',
    targetDurationSec: 25,
    ctaKeyword: 'AUDIO',
    brand: DEFAULT_BRAND_SETTINGS,
  });
  project.lines[0].onScreenText = 'Updated hook at frame zero';
  project.verifiedFactIds = ['line-1:number:2'];

  const json = serializeProjectBundle(project, DEFAULT_BRAND_SETTINGS);
  const restored = parseProjectBundle(json);
  assert.equal(restored.project.name, 'Roundtrip Test Reel');
  assert.equal(restored.project.lines[0].onScreenText, 'Updated hook at frame zero');
  assert.deepEqual(restored.project.verifiedFactIds, ['line-1:number:2']);
  assert.equal(restored.project.targetDurationSec, 25);
});

test('easing and punch zoom helpers produce deterministic cinema curve endpoints', () => {
  assert.equal(easeOutCubic(0), 0);
  assert.equal(easeOutCubic(1), 1);
  assert.ok(easeOutBack(0.6) > 1);
  assert.equal(easeOutBack(1), 1);
  assert.equal(computePunchZoom(0), 1.05);
  assert.equal(computePunchZoom(0.5), 1);
});
