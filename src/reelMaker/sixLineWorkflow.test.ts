import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  SAMPLE_SIX_LINE_SCRIPT,
  parseSixLineScript,
  splitNonEmptyScriptLines,
} from './sixLineWorkflow.ts';
import { isValidElevenLabsVoiceId, sanitizeWhatsappPhone } from '../../server/oauthHelpers.ts';

describe('sixLineWorkflow', () => {
  it('parses the 6-line sample script into 6 labeled scenes starting at 0.0 s with caption bars', () => {
    const res = parseSixLineScript(SAMPLE_SIX_LINE_SCRIPT, { targetDurationSec: 26 });
    assert.equal(res.ok, true);
    if (!res.ok) return;

    assert.equal(res.lines.length, 6);
    assert.deepEqual(
      res.lines.map((l) => l.label),
      ['Hook', 'Point 1', 'Point 2', 'Point 3', 'Closing', 'CTA']
    );
    assert.equal(res.lines[0].refStartSec, 0);
    assert.ok(res.totalDurationSec >= 20 && res.totalDurationSec <= 35);
    assert.equal(res.ctaKeyword, 'GUIDE');
    assert.equal(res.hadExtraLinesMerged, false);
    for (const line of res.lines) {
      assert.ok(line.captionTa.length > 0);
      assert.equal(line.captionTa, line.voiceoverText);
    }
  });

  it('strips explicit slot prefixes and emojis from pasted Tamil/Tanglish lines', () => {
    const raw = [
      'Hook: AI prompt romba easy 🚀',
      'Point 1: முதல் படியில் தலைப்பை எழுதுங்கள் ✨',
      'Point 2: இரண்டாவது படியில் voice upload செய்யுங்கள்',
      'Point 3: மூன்றாவது படியில் cut points sync செய்யுங்கள்',
      'Closing line: சுத்தமான வடிவமைப்பு நேரத்தை மிச்சப்படுத்தும்',
      'CTA: Comment "PROMPT" to get the sheet 🔥',
    ].join('\n');

    const cleaned = splitNonEmptyScriptLines(raw);
    assert.equal(cleaned.length, 6);
    assert.equal(cleaned[0], 'AI prompt romba easy');

    const res = parseSixLineScript(raw);
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.ctaKeyword, 'PROMPT');
    assert.equal(res.lines[0].captionTa, 'AI prompt romba easy');
    assert.equal(res.lines[1].captionTa.startsWith('முதல்'), true);
    assert.equal(res.lines[5].onScreenText, 'Comment "PROMPT"');
  });

  it('rejects scripts with fewer than 6 non-empty lines', () => {
    const res = parseSixLineScript('Line one only\n\nLine two\nLine three');
    assert.equal(res.ok, false);
    if (res.ok) return;
    assert.equal(res.lineCount, 3);
    assert.match(res.error, /3 of 6/i);
  });

  it('merges extra lines beyond 6 into the CTA scene and sets hadExtraLinesMerged', () => {
    const raw = `${SAMPLE_SIX_LINE_SCRIPT}\nSave and share with a creator friend.`;
    const res = parseSixLineScript(raw);
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.lines.length, 6);
    assert.equal(res.hadExtraLinesMerged, true);
    assert.match(res.lines[5].captionTa, /Save and share with a creator friend\./);
  });
});

describe('integration input validators', () => {
  it('validates ElevenLabs voice IDs strictly', () => {
    assert.equal(isValidElevenLabsVoiceId('21m00Tcm4TlvDq8ikWAM'), true);
    assert.equal(isValidElevenLabsVoiceId('voice_abc-12345'), true);
    assert.equal(isValidElevenLabsVoiceId('short'), false);
    assert.equal(isValidElevenLabsVoiceId('../etc/passwd'), false);
    assert.equal(isValidElevenLabsVoiceId('bad voice id!'), false);
  });

  it('sanitizes WhatsApp recipient phone numbers into 8 to 15 raw digits', () => {
    assert.equal(sanitizeWhatsappPhone('+94 77 123 4567'), '94771234567');
    assert.equal(sanitizeWhatsappPhone('(91) 98765-43210'), '919876543210');
    assert.equal(sanitizeWhatsappPhone('12345'), null);
    assert.equal(sanitizeWhatsappPhone('+1 234-567-89012345678'), null);
    assert.equal(sanitizeWhatsappPhone('whatsapp:abc'), null);
  });
});
