import {
  compileTimelineScenes,
  detectSpeechSegmentsFromRms,
  getEffectiveTotalDuration,
} from './rules';
import type { BrandSettings, MusicStyleId, ReelProject, SpeechSegment } from './types';

function dbToLinear(db: number): number {
  return Math.pow(10, db / 20);
}

function linearToDb(value: number): number {
  return value <= 1e-6 ? -96 : 20 * Math.log10(value);
}

export async function decodeAudioBlob(blob: Blob): Promise<AudioBuffer> {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Web Audio API is not supported in this browser.');
  }
  const arrayBuffer = await blob.arrayBuffer();
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    if (!Number.isFinite(decoded.duration) || decoded.duration <= 0) {
      throw new Error('Uploaded audio file contains no playable samples.');
    }
    return decoded;
  } catch {
    throw new Error('Could not decode audio file. Please upload a valid WAV, MP3, M4A, or WebM track.');
  } finally {
    await ctx.close().catch(() => undefined);
  }
}

function mixToMono(buffer: AudioBuffer): Float32Array {
  const length = buffer.length;
  const mono = new Float32Array(length);
  const channels = buffer.numberOfChannels;
  for (let ch = 0; ch < channels; ch += 1) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < length; i += 1) {
      mono[i] += data[i] / channels;
    }
  }
  return mono;
}

export function analyzeVoiceBuffer(buffer: AudioBuffer, thresholdDb = -38): {
  durationSec: number;
  sampleRate: number;
  segments: SpeechSegment[];
  waveformPeaks: number[];
  originalLufs: number;
  peakDb: number;
} {
  const sampleRate = buffer.sampleRate || 44100;
  const mono = mixToMono(buffer);
  const hopSamples = Math.max(1, Math.round(sampleRate * 0.02));
  const frameCount = Math.ceil(mono.length / hopSamples);
  const rmsDbFrames: number[] = [];
  const peakDbFrames: number[] = [];

  let globalPeak = 0;
  let activeEnergySum = 0;
  let activeFrameCount = 0;

  for (let f = 0; f < frameCount; f += 1) {
    const start = f * hopSamples;
    const end = Math.min(mono.length, start + hopSamples);
    let sqSum = 0;
    let framePeak = 0;
    for (let i = start; i < end; i += 1) {
      const sample = mono[i];
      sqSum += sample * sample;
      const abs = Math.abs(sample);
      if (abs > framePeak) framePeak = abs;
    }
    if (framePeak > globalPeak) globalPeak = framePeak;
    const meanSq = sqSum / Math.max(1, end - start);
    const rmsDb = linearToDb(Math.sqrt(meanSq));
    rmsDbFrames.push(rmsDb);
    peakDbFrames.push(linearToDb(framePeak));

    // Simple gated loudness energy above -42 dB approximating integrated speech LUFS
    if (rmsDb > -42) {
      activeEnergySum += meanSq;
      activeFrameCount += 1;
    }
  }

  const safeThreshold = Math.max(-52, Math.min(-20, Number.isFinite(thresholdDb) ? thresholdDb : -38));
  const segments = detectSpeechSegmentsFromRms(
    rmsDbFrames,
    0.02,
    safeThreshold,
    0.15,
    0.08,
    peakDbFrames
  );

  const avgActiveMeanSq = activeFrameCount > 0 ? activeEnergySum / activeFrameCount : 1e-6;
  const originalLufs = Number(Math.max(-60, linearToDb(Math.sqrt(avgActiveMeanSq)) - 0.691).toFixed(1));
  const peakDb = Number(linearToDb(globalPeak).toFixed(1));

  const barCount = 96;
  const samplesPerBar = Math.max(1, Math.floor(mono.length / barCount));
  const waveformPeaks: number[] = [];
  let maxBar = 0.001;
  for (let b = 0; b < barCount; b += 1) {
    const start = b * samplesPerBar;
    const end = Math.min(mono.length, start + samplesPerBar);
    let peak = 0;
    for (let i = start; i < end; i += 1) {
      const abs = Math.abs(mono[i]);
      if (abs > peak) peak = abs;
    }
    waveformPeaks.push(peak);
    if (peak > maxBar) maxBar = peak;
  }

  return {
    durationSec: Number(buffer.duration.toFixed(3)),
    sampleRate,
    segments,
    waveformPeaks: waveformPeaks.map((v) => Number(Math.max(0.04, v / maxBar).toFixed(3))),
    originalLufs,
    peakDb,
  };
}

/**
 * Normalizes voice loudness toward -15 LUFS while applying a soft-knee peak
 * ceiling strictly below -1.5 dBFS.
 */
export function normalizeVoiceBuffer(
  source: AudioBuffer,
  targetLufs = -15,
  ceilingDb = -1.5
): {
  buffer: AudioBuffer;
  originalLufs: number;
  normalizedLufs: number;
  peakDb: number;
} {
  const analysis = analyzeVoiceBuffer(source);
  const desiredGainDb = Math.max(-18, Math.min(24, targetLufs - analysis.originalLufs));
  const gain = dbToLinear(desiredGainDb);
  const ceiling = dbToLinear(ceilingDb);
  const kneeStart = ceiling * 0.86;

  const out = new AudioBuffer({
    length: source.length,
    numberOfChannels: source.numberOfChannels,
    sampleRate: source.sampleRate,
  });

  let maxPeak = 0;
  for (let ch = 0; ch < source.numberOfChannels; ch += 1) {
    const input = source.getChannelData(ch);
    const dest = out.getChannelData(ch);
    for (let i = 0; i < input.length; i += 1) {
      let s = input[i] * gain;
      const abs = Math.abs(s);
      if (abs > kneeStart) {
        const excess = abs - kneeStart;
        const range = ceiling - kneeStart;
        const limited = kneeStart + range * Math.tanh(excess / Math.max(0.0001, range));
        s = Math.sign(s) * Math.min(ceiling * 0.995, limited);
      }
      if (Math.abs(s) > maxPeak) maxPeak = Math.abs(s);
      dest[i] = s;
    }
  }

  const postAnalysis = analyzeVoiceBuffer(out);
  return {
    buffer: out,
    originalLufs: analysis.originalLufs,
    normalizedLufs: postAnalysis.originalLufs,
    peakDb: Number(Math.min(ceilingDb, linearToDb(maxPeak)).toFixed(1)),
  };
}

function scheduleSynthesizedMusic(
  ctx: OfflineAudioContext,
  destination: AudioNode,
  durationSec: number,
  style: Exclude<MusicStyleId, 'none' | 'uploaded'>
) {
  const chords: number[][] =
    style === 'warm-ambient'
      ? [
          [174.61, 261.63, 329.63],
          [196.0, 293.66, 392.0],
          [164.81, 246.94, 329.63],
          [146.83, 220.0, 293.66],
        ]
      : [
          [110.0, 164.81, 220.0, 261.63],
          [87.31, 130.81, 174.61, 220.0],
          [130.81, 196.0, 261.63, 329.63],
          [98.0, 146.83, 196.0, 246.94],
        ];

  const padFilter = ctx.createBiquadFilter();
  padFilter.type = 'lowpass';
  padFilter.frequency.value = style === 'warm-ambient' ? 920 : 680;
  padFilter.connect(destination);

  const barSec = style === 'kinetic-perc' ? 2.0 : 4.0;
  const barCount = Math.ceil(durationSec / barSec);

  for (let b = 0; b < barCount; b += 1) {
    const start = b * barSec;
    const end = Math.min(durationSec, start + barSec + 0.15);
    const chord = chords[b % chords.length];
    for (const freq of chord) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = style === 'warm-ambient' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, start);
      const level = style === 'warm-ambient' ? 0.08 : 0.065;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(level, start + 0.35);
      gain.gain.setValueAtTime(level, Math.max(start + 0.36, end - 0.35));
      gain.gain.linearRampToValueAtTime(0.0001, end);
      osc.connect(gain);
      gain.connect(padFilter);
      osc.start(start);
      osc.stop(end + 0.02);
    }
  }

  // Soft rhythmic pulse for pulse-minimal and kinetic-perc
  if (style === 'pulse-minimal' || style === 'kinetic-perc') {
    const beatSec = style === 'kinetic-perc' ? 0.5 : 1.0;
    const steps = Math.ceil(durationSec / beatSec);
    for (let s = 0; s < steps; s += 1) {
      const t = s * beatSec;
      const isDownbeat = s % 2 === 0;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      const baseFreq = isDownbeat ? 68 : 92;
      osc.frequency.setValueAtTime(baseFreq * 1.4, t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.65, t + 0.16);
      const amp = style === 'kinetic-perc' ? (isDownbeat ? 0.22 : 0.1) : 0.14;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
      osc.connect(g);
      g.connect(destination);
      osc.start(t);
      osc.stop(t + 0.21);

      if (style === 'kinetic-perc' && s % 2 === 1) {
        scheduleShortNoiseBurst(ctx, destination, t, 0.045, 3200, 'highpass', 0.045);
      }
    }
  }
}

function scheduleShortNoiseBurst(
  ctx: OfflineAudioContext,
  destination: AudioNode,
  startSec: number,
  durationSec: number,
  freqHz: number,
  filterType: BiquadFilterType,
  peakGain: number
) {
  const sampleRate = ctx.sampleRate;
  const frameCount = Math.max(1, Math.round(sampleRate * durationSec));
  const noiseBuffer = ctx.createBuffer(1, frameCount, sampleRate);
  const channel = noiseBuffer.getChannelData(0);
  // Deterministic PRNG noise for repeatable offline renders
  let seed = Math.floor(startSec * 10000) + frameCount;
  for (let i = 0; i < frameCount; i += 1) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    channel[i] = (seed / 0xffffffff) * 2 - 1;
  }

  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(freqHz * 0.55, startSec);
  filter.frequency.exponentialRampToValueAtTime(Math.max(80, freqHz), startSec + durationSec * 0.6);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, startSec);
  gain.gain.linearRampToValueAtTime(peakGain, startSec + durationSec * 0.3);
  gain.gain.exponentialRampToValueAtTime(0.0001, startSec + durationSec);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(destination);
  src.start(startSec);
  src.stop(startSec + durationSec + 0.01);
}

function schedulePop(ctx: OfflineAudioContext, destination: AudioNode, timeSec: number) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(280, timeSec);
  osc.frequency.exponentialRampToValueAtTime(640, timeSec + 0.065);
  gain.gain.setValueAtTime(0.0001, timeSec);
  gain.gain.linearRampToValueAtTime(0.11, timeSec + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, timeSec + 0.085);
  osc.connect(gain);
  gain.connect(destination);
  osc.start(timeSec);
  osc.stop(timeSec + 0.095);
}

function scheduleLowHit(ctx: OfflineAudioContext, destination: AudioNode, timeSec: number) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(118, timeSec);
  osc.frequency.exponentialRampToValueAtTime(42, timeSec + 0.28);
  gain.gain.setValueAtTime(0.0001, timeSec);
  gain.gain.linearRampToValueAtTime(0.24, timeSec + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, timeSec + 0.34);
  osc.connect(gain);
  gain.connect(destination);
  osc.start(timeSec);
  osc.stop(timeSec + 0.36);
}

function scheduleDing(ctx: OfflineAudioContext, destination: AudioNode, timeSec: number) {
  const partials: Array<{ freq: number; amp: number; decay: number }> = [
    { freq: 1046.5, amp: 0.14, decay: 0.56 },
    { freq: 1567.98, amp: 0.075, decay: 0.42 },
    { freq: 2093.0, amp: 0.04, decay: 0.28 },
  ];
  for (const part of partials) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(part.freq, timeSec);
    gain.gain.setValueAtTime(0.0001, timeSec);
    gain.gain.linearRampToValueAtTime(part.amp, timeSec + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, timeSec + part.decay);
    osc.connect(gain);
    gain.connect(destination);
    osc.start(timeSec);
    osc.stop(timeSec + part.decay + 0.02);
  }
}

function applyVoiceDuckingEnvelope(
  gainParam: AudioParam,
  baseLinear: number,
  segments: SpeechSegment[],
  duckAmountDb: number,
  totalDurationSec: number
) {
  const duckedLinear = baseLinear * dbToLinear(-Math.abs(duckAmountDb));
  gainParam.setValueAtTime(baseLinear, 0);
  const attackSec = 0.04;
  const releaseSec = 0.18;

  for (const seg of segments) {
    const downStart = Math.max(0, seg.startSec - attackSec);
    const holdStart = Math.min(totalDurationSec, seg.startSec);
    const holdEnd = Math.min(totalDurationSec, seg.endSec);
    const upEnd = Math.min(totalDurationSec, seg.endSec + releaseSec);
    if (holdEnd <= downStart) continue;
    gainParam.setValueAtTime(baseLinear, downStart);
    gainParam.linearRampToValueAtTime(duckedLinear, holdStart);
    gainParam.setValueAtTime(duckedLinear, holdEnd);
    gainParam.linearRampToValueAtTime(baseLinear, upEnd);
  }
}

export async function renderMixedAudioBuffer(
  project: ReelProject,
  brand: BrandSettings,
  voiceBuffer: AudioBuffer | null,
  uploadedMusicBuffer: AudioBuffer | null
): Promise<{ buffer: AudioBuffer; totalDurationSec: number }> {
  const totalDurationSec = Math.max(1, getEffectiveTotalDuration(project.lines, project.voice));
  const sampleRate = 44100;
  const length = Math.ceil(totalDurationSec * sampleRate);
  const offline = new OfflineAudioContext(2, length, sampleRate);

  const master = offline.createGain();
  master.gain.value = 0.96;
  master.connect(offline.destination);

  const speechSegments = project.voice?.segments ?? [];
  const duckDb = Math.max(0, Math.min(18, project.audio.duckAmountDb));

  // 1. Voice track (optionally normalized to -15 LUFS / peak <= -1.5 dB)
  if (voiceBuffer) {
    const readyVoice = project.audio.voiceNormalized
      ? normalizeVoiceBuffer(voiceBuffer, -15, -1.5).buffer
      : voiceBuffer;
    const voiceSource = offline.createBufferSource();
    voiceSource.buffer = readyVoice;
    voiceSource.connect(master);
    voiceSource.start(0);
  }

  // 2. Music bed with sidechain-style ducking during speech segments
  if (project.audio.musicStyle !== 'none') {
    const musicBus = offline.createGain();
    const baseMusicGain = dbToLinear(project.audio.musicVolumeDb);
    applyVoiceDuckingEnvelope(musicBus.gain, baseMusicGain, speechSegments, duckDb, totalDurationSec);
    musicBus.connect(master);

    if (project.audio.musicStyle === 'uploaded' && uploadedMusicBuffer) {
      const musicSrc = offline.createBufferSource();
      musicSrc.buffer = uploadedMusicBuffer;
      musicSrc.loop = true;
      musicSrc.connect(musicBus);
      musicSrc.start(0);
      musicSrc.stop(totalDurationSec);
    } else if (project.audio.musicStyle !== 'uploaded') {
      scheduleSynthesizedMusic(offline, musicBus, totalDurationSec, project.audio.musicStyle);
    }
  }

  // 3. Subtle procedural sound effects ducked alongside music
  if (project.audio.sfxEnabled) {
    const sfxBus = offline.createGain();
    const baseSfxGain = dbToLinear(project.audio.sfxVolumeDb);
    applyVoiceDuckingEnvelope(sfxBus.gain, baseSfxGain, speechSegments, duckDb, totalDurationSec);
    sfxBus.connect(master);

    const scenes = compileTimelineScenes(project, brand);
    scenes.forEach((scene, idx) => {
      if (scene.sfxCues && scene.sfxCues.length > 0) {
        const refSpan = Math.max(0.1, scene.refEndSec - scene.refStartSec);
        const outSpan = Math.max(0.1, scene.outEndSec - scene.outStartSec);
        for (const cue of scene.sfxCues) {
          const rel = Math.max(0, Math.min(1, (cue.timeSec - scene.refStartSec) / refSpan));
          const hitTime = scene.outStartSec + rel * outSpan;
          if (hitTime >= totalDurationSec - 0.08) continue;
          if (cue.type === 'whoosh') {
            scheduleShortNoiseBurst(offline, sfxBus, hitTime, 0.24, 1500, 'bandpass', 0.21);
          } else if (cue.type === 'pop') {
            schedulePop(offline, sfxBus, hitTime);
          } else if (cue.type === 'impact') {
            scheduleLowHit(offline, sfxBus, hitTime);
          } else if (cue.type === 'ding') {
            scheduleDing(offline, sfxBus, hitTime);
          }
        }
        return;
      }

      if (idx === 0) {
        scheduleLowHit(offline, sfxBus, 0.02);
      } else {
        scheduleShortNoiseBurst(offline, sfxBus, scene.outStartSec, 0.24, 1450, 'bandpass', 0.2);
      }
      if (scene.role === 'solution' && idx === 2) {
        scheduleLowHit(offline, sfxBus, scene.outStartSec + 0.01);
      }
      if (idx === scenes.length - 1) {
        if (scene.outStartSec > 0.75) {
          scheduleShortNoiseBurst(
            offline,
            sfxBus,
            scene.outStartSec - 0.7,
            0.68,
            2600,
            'bandpass',
            0.22
          );
        }
        if (scene.outStartSec + 0.08 < totalDurationSec - 0.1) {
          scheduleDing(offline, sfxBus, scene.outStartSec + 0.08);
        }
      }
      for (const el of scene.elements) {
        if (el.kind === 'list-item' || el.kind === 'chip') {
          const hitTime = scene.outStartSec + el.start;
          if (hitTime < totalDurationSec - 0.1) {
            schedulePop(offline, sfxBus, hitTime);
          }
        }
      }
    });
  }

  const rendered = await offline.startRendering();
  return { buffer: rendered, totalDurationSec };
}

export function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const out = new ArrayBuffer(44 + dataSize);
  const view = new DataView(out);

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch += 1) {
    channels.push(buffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < length; i += 1) {
    for (let ch = 0; ch < numChannels; ch += 1) {
      const clamped = Math.max(-1, Math.min(1, channels[ch][i]));
      view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([out], { type: 'audio/wav' });
}
