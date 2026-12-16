import assert from 'node:assert/strict';
import test from 'node:test';
import {
  TECHMAN_AI_LABEL_REMINDER,
  TECHMAN_BRAND_NAME,
  TECHMAN_COURSES,
  applyDirectorPlanToProject,
  buildDirectorPlan,
  detectGuaranteeClaims,
  normalizeAiDirectorPayload,
  parseVoiceTimingInput,
  validateDirectorPlan,
} from './director.ts';
import { DEFAULT_BRAND_SETTINGS, containsEmoji as hasEmoji, createSeedProject } from './rules.ts';

test('all 7 Techman College courses generate valid 24-35s JSON passing all 13 director rules', () => {
  assert.equal(TECHMAN_COURSES.length, 7);
  for (const course of TECHMAN_COURSES) {
    for (const contentCount of [3, 4, 5] as const) {
      const plan = buildDirectorPlan({
        courseArea: course.id,
        topic: course.defaultTopic,
        stylePreset: 'dark-lime',
        transition: 'circle-wipe',
        contentSceneCount: contentCount,
        ctaKeyword: course.defaultKeyword,
        availableAssets: [],
        containsRealisticAi: false,
      });

      assert.equal(plan.brand, TECHMAN_BRAND_NAME);
      assert.equal(plan.format.width, 1080);
      assert.equal(plan.format.height, 1920);
      assert.equal(plan.format.safe_zone_px.top, 150);
      assert.equal(plan.format.safe_zone_px.bottom, 400);
      assert.equal(hasEmoji(JSON.stringify(plan)), false, `${course.id} must not emit emojis`);
      assert.equal(plan.caption.hashtags.length, 5);
      assert.ok(plan.missing_assets.length > 0, `${course.id} should list missing assets when library is empty`);

      const checks = validateDirectorPlan(plan, []);
      const failed = checks.filter((c) => !c.passed);
      assert.deepEqual(
        failed,
        [],
        `Course ${course.id} (${contentCount} beats) failed checks: ${JSON.stringify(failed)}`
      );
    }
  }
});

test('real uploaded assets are reused honestly while missing slots stay typographic', () => {
  const assets = [
    { id: 'a1', name: 'pos-counter-barcode.png', tag: 'person-photo' as const, kind: 'image' as const },
    { id: 'a2', name: 'techman-logo.png', tag: 'logo' as const, kind: 'image' as const },
  ];
  const plan = buildDirectorPlan({
    courseArea: 'pos-billing',
    topic: 'கடைக்கு POS Billing ஏன் முக்கியம்',
    stylePreset: 'black-red',
    transition: 'whoosh',
    contentSceneCount: 4,
    ctaKeyword: 'POS',
    availableAssets: assets,
    containsRealisticAi: false,
  });

  assert.ok(plan.available_assets_used.includes('pos-counter-barcode.png'));
  assert.ok(plan.available_assets_used.includes('techman-logo.png'));
  const checks = validateDirectorPlan(
    plan,
    assets.map((a) => a.name)
  );
  assert.equal(checks.find((c) => c.id === 'real-assets')?.passed, true);
  assert.ok(plan.scenes.some((s) => s.visual.mode === 'typographic'));
});

test('voice-over start timings lock scene starts and word reveal timestamps sequentially', () => {
  const parsed = parseVoiceTimingInput('0.0, 3.2, 8.0, 12.8, 17.5, 22.1');
  assert.deepEqual(parsed, [0, 3.2, 8, 12.8, 17.5, 22.1]);

  const plan = buildDirectorPlan({
    courseArea: 'web-development',
    topic: 'Business Website உருவாக்கும் படிகள்',
    stylePreset: 'dark-lime',
    transition: 'circle-wipe',
    contentSceneCount: 4,
    ctaKeyword: 'WEB',
    availableAssets: [],
    voiceStartTimings: parsed,
    containsRealisticAi: true,
  });

  assert.equal(plan.voice_over.synced_to_timings, true);
  assert.deepEqual(
    plan.scenes.map((s) => s.start_sec),
    parsed
  );
  assert.equal(plan.ai_label_reminder, TECHMAN_AI_LABEL_REMINDER);
  for (const scene of plan.scenes) {
    for (const line of scene.lines) {
      assert.ok(line.reveal_sec >= scene.start_sec);
      assert.ok(line.reveal_sec <= scene.end_sec);
    }
  }
});

test('validator flags fabricated assets, guarantee phrases, emojis, and wrong hashtag counts', () => {
  const plan = buildDirectorPlan({
    courseArea: 'freelancing',
    topic: 'முதல் Freelance Client தேடும் வழி',
    stylePreset: 'dark-lime',
    transition: 'whoosh',
    contentSceneCount: 3,
    ctaKeyword: 'CLIENT',
    availableAssets: [],
    containsRealisticAi: true,
  });

  plan.scenes[1].visual.mode = 'asset';
  plan.scenes[1].visual.asset_name = 'invented-photo.jpg';
  plan.caption.hook_line = 'Go viral and get rich fast 🔥';
  plan.caption.hashtags = ['#One', '#Two', '#Three', '', ''] as unknown as [string, string, string, string, string];
  plan.ai_label_reminder = null;

  assert.ok(detectGuaranteeClaims(plan.caption.hook_line).length >= 2);
  const checks = validateDirectorPlan(plan, []);
  assert.equal(checks.find((c) => c.id === 'real-assets')?.passed, false);
  assert.equal(checks.find((c) => c.id === 'no-guarantees')?.passed, false);
  assert.equal(checks.find((c) => c.id === 'no-emoji')?.passed, false);
  assert.equal(checks.find((c) => c.id === 'caption-hashtags')?.passed, false);
  assert.equal(checks.find((c) => c.id === 'ai-label')?.passed, false);
});

test('normalizeAiDirectorPayload rejects invented asset names and applyDirectorPlanToProject populates ReelProject', () => {
  const input = {
    courseArea: 'ai' as const,
    topic: 'AI Prompt தெளிவாக எழுதும் முறை',
    stylePreset: 'cream-red' as const,
    transition: 'circle-wipe' as const,
    contentSceneCount: 3 as const,
    ctaKeyword: 'PROMPT',
    availableAssets: [],
    containsRealisticAi: true,
  };
  const normalized = normalizeAiDirectorPayload(
    {
      topic: 'AI Prompt Guide 🔥',
      cta_keyword: 'prompt',
      scenes: [
        { role: 'hook', title: 'Hook', duration_sec: 3.5, line1: 'AI பதில் தெளிவா', highlight1: 'AI', line2: 'வேண்டுமா?', highlight2: 'வேண்டுமா?', asset_name: 'fake.png', requested_asset: 'Laptop photo', voiceover_line: 'AI பதில் தெளிவாக வேண்டுமா இந்த Prompt முறையை பாருங்கள்.' },
        { role: 'content', title: 'Role', duration_sec: 5, line1: 'தெளிவான Role', highlight1: 'Role', line2: 'முதலில் கொடுங்கள்', highlight2: 'கொடுங்கள்', voiceover_line: 'முதலில் AI க்கு தெளிவான role கொடுத்து தொடங்குங்கள்.' },
        { role: 'content', title: 'Context', duration_sec: 5, line1: 'உண்மையான Context', highlight1: 'Context', line2: 'சேர்த்து எழுதுங்கள்', highlight2: 'எழுதுங்கள்', voiceover_line: 'உங்கள் பார்வையாளர் மற்றும் நோக்கத்தை தெளிவாக சேருங்கள்.' },
        { role: 'content', title: 'Format', duration_sec: 5, line1: 'சரியான Format', highlight1: 'Format', line2: 'நீங்களே கேளுங்கள்', highlight2: 'கேளுங்கள்', voiceover_line: 'Script அல்லது table என தேவையான format கேளுங்கள்.' },
        { role: 'cta', title: 'CTA', duration_sec: 5, line1: 'PROMPT Comment', highlight1: 'PROMPT', line2: 'Save Share பண்ணுங்க', highlight2: 'Save', voiceover_line: 'முழு roadmap பெற PROMPT என comment செய்து save பண்ணுங்க.' },
      ],
      caption: {
        hook_line: 'AI Prompt தெளிவாக எழுதும் வழி',
        numbered_points: ['Role அமைக்கவும்', 'Context சேர்க்கவும்', 'Format கேளுங்கள்'],
        comment_question: 'எந்த வேலையில் AI பயன்படுத்துகிறீர்கள்?',
        save_line: 'SAVE பண்ணி வையுங்கள்.',
        send_line: 'SEND நண்பருக்கு பகிருங்கள்.',
        hashtags: ['#TechmanCollege', '#AITamil', '#PromptTips'],
      },
    },
    input
  );

  assert.equal(hasEmoji(JSON.stringify(normalized)), false);
  assert.equal(normalized.scenes[0].visual.mode, 'typographic');
  assert.equal(normalized.caption.hashtags.length, 5);

  const seed = createSeedProject(DEFAULT_BRAND_SETTINGS);
  const applied = applyDirectorPlanToProject(normalized, seed);
  assert.equal(applied.sceneTransition, 'circle-wipe');
  assert.equal(applied.topProgressBar, true);
  assert.equal(applied.brandFooterText, TECHMAN_BRAND_NAME);
  assert.equal(applied.safeZoneStyle, 'techman-150-400');
  assert.equal(applied.lines[0].animation, 'word-pop');
  assert.ok((applied.lines[0].wordTimings?.length ?? 0) >= 3);
  assert.equal(applied.captionCover.containsRealisticAi, true);
  assert.equal(applied.captionCover.aiLabelReminder, TECHMAN_AI_LABEL_REMINDER);
  assert.equal(applied.captionCover.hashtags.length, 5);
});
