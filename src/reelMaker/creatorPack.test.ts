import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  CREATOR_PACK_IMAGES,
  CREATOR_REFERENCE_STYLES,
  autoPairCutoutsToLines,
  buildCreatorPackAssets,
  formatSrtSubtitles,
  formatSrtTimestamp,
  mergeCreatorPackAssets,
} from './creatorPack.ts';
import { DEFAULT_BRAND_SETTINGS, containsEmoji, createSeedProject } from './rules.ts';

test('creator pack includes 14 unique existing non-blank images and 5 motion reference videos', () => {
  assert.equal(CREATOR_PACK_IMAGES.length, 14);
  assert.equal(CREATOR_REFERENCE_STYLES.length, 5);

  const seenUrls = new Set<string>();
  const allAssets = buildCreatorPackAssets();
  assert.equal(allAssets.length, 19);

  for (const asset of allAssets) {
    assert.ok(asset.sourceUrl, `missing sourceUrl for ${asset.id}`);
    assert.ok(!asset.sourceUrl.includes('image_8617e027'), 'blank placeholder image must stay excluded');
    assert.ok(!seenUrls.has(asset.sourceUrl), `duplicate sourceUrl ${asset.sourceUrl}`);
    seenUrls.add(asset.sourceUrl);

    const diskPath = path.join(process.cwd(), 'public', asset.sourceUrl.replace(/^\/+/, ''));
    assert.ok(fs.existsSync(diskPath), `expected asset on disk: ${diskPath}`);
    assert.ok(fs.statSync(diskPath).size > 4096, `expected non-empty asset on disk: ${diskPath}`);

    assert.equal(containsEmoji(asset.name), false, `emoji found in name: ${asset.name}`);
    assert.equal(containsEmoji(asset.description ?? ''), false, `emoji found in description: ${asset.description}`);
  }
});

test('mergeCreatorPackAssets is idempotent and preserves user assets', () => {
  const seed = createSeedProject(DEFAULT_BRAND_SETTINGS);
  const first = mergeCreatorPackAssets(seed);
  assert.equal(first.addedCount, 19);
  assert.equal(first.project.assets.length, 19);
  assert.equal(first.project.creatorPackLoaded, true);

  const second = mergeCreatorPackAssets(first.project);
  assert.equal(second.addedCount, 0);
  assert.equal(second.project.assets.length, 19);
});

test('autoPairCutoutsToLines assigns distinct cutouts and preset-matched motion without picking alt checker brain', () => {
  const seed = mergeCreatorPackAssets(createSeedProject(DEFAULT_BRAND_SETTINGS)).project;
  const paired = autoPairCutoutsToLines(seed.lines, seed.assets, 'collage-sun');
  const assignedIds = paired.map((l) => l.assetId).filter((v): v is string => Boolean(v));
  assert.equal(assignedIds.length, seed.lines.length);
  assert.equal(new Set(assignedIds).size, seed.lines.length);
  assert.ok(!assignedIds.includes('pack-img-brain-alt'));
  assert.equal(paired[0].cutoutMotion, 'slice-assemble');
});

test('formatSrtTimestamp and formatSrtSubtitles generate valid SRT cues', () => {
  assert.equal(formatSrtTimestamp(0), '00:00:00,000');
  assert.equal(formatSrtTimestamp(3.52), '00:00:03,520');
  assert.equal(formatSrtTimestamp(65.125), '00:01:05,125');

  const seed = createSeedProject(DEFAULT_BRAND_SETTINGS);
  const srt = formatSrtSubtitles(seed);
  assert.match(srt, /^1\n00:00:00,000 --> 00:00:\d\d,\d\d\d\n/);
  assert.equal(containsEmoji(srt), false);
});
