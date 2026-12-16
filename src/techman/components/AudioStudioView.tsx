import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioWaveform,
  Download,
  FolderPlus,
  Loader2,
  Mic,
  Music,
  Pause,
  Play,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Square,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { STUDIO_MEDIA_ASSETS, VOICE_TALENTS } from '../data';
import { downloadTextFile, formatTimecodeDisplay } from '../storage';
import type {
  GenerationJobRecord,
  ServerIntegrationSnapshot,
  StudioProject,
  VoiceGender,
  VoiceLanguage,
} from '../types';

interface AudioStudioViewProps {
  activeProject: StudioProject;
  serverSnapshot: ServerIntegrationSnapshot;
  onSaveAsProject: (project: StudioProject) => void;
  onAttachAudioToEditor: (
    audioUrl: string,
    language: VoiceLanguage,
    gender: VoiceGender,
    speed: number
  ) => void;
  onLogJob: (job: GenerationJobRecord) => void;
}

type AudioPresetId = 'podcast-clean' | 'cinema-trailer' | 'reel-punch' | 'ambient-bed';
type SfxType = 'whoosh' | 'impact-boom' | 'chime' | 'pop-click' | 'sub-riser';
type SynthBedStyle = 'cinematic-pulse' | 'ambient-pad' | 'tech-groove';

interface MixSettings {
  presetId: AudioPresetId;
  voiceVolumePct: number;
  musicVolumePct: number;
  sfxVolumePct: number;
  voiceMuted: boolean;
  musicMuted: boolean;
  sfxMuted: boolean;
  fadeInSec: number;
  fadeOutSec: number;
  playbackSpeed: number;
  warmEqDb: number;
  compressorPct: number;
  reverbWetPct: number;
}

interface DspRackConfig {
  lowGainDb: number;
  midGainDb: number;
  highGainDb: number;
  drivePct: number;
  thresholdDb: number;
  delayMs: number;
  limiterCeilingDb: number;
}

const AUDIO_MIX_PRESETS: Array<{
  id: AudioPresetId;
  name: string;
  summary: string;
  mix: Partial<MixSettings>;
}> = [
  {
    id: 'podcast-clean',
    name: 'Broadcast Voiceover',
    summary: 'Forward speech clarity with gentle background bed ducking',
    mix: {
      voiceVolumePct: 100,
      musicVolumePct: 24,
      sfxVolumePct: 65,
      fadeInSec: 0.4,
      fadeOutSec: 1.0,
      warmEqDb: 3,
      compressorPct: 55,
      reverbWetPct: 8,
    },
  },
  {
    id: 'cinema-trailer',
    name: 'Cinema Trailer Mix',
    summary: 'Deep low-end boost, punchy compression, wide room tail',
    mix: {
      voiceVolumePct: 95,
      musicVolumePct: 58,
      sfxVolumePct: 92,
      fadeInSec: 0.8,
      fadeOutSec: 1.6,
      warmEqDb: 5,
      compressorPct: 78,
      reverbWetPct: 24,
    },
  },
  {
    id: 'reel-punch',
    name: 'Social Reel Punch',
    summary: 'Tight energetic loudness tailored for mobile speakers',
    mix: {
      voiceVolumePct: 100,
      musicVolumePct: 42,
      sfxVolumePct: 85,
      fadeInSec: 0.2,
      fadeOutSec: 0.6,
      warmEqDb: 2,
      compressorPct: 70,
      reverbWetPct: 10,
    },
  },
  {
    id: 'ambient-bed',
    name: 'Reflective Story Bed',
    summary: 'Smooth atmospheric synth pad with airy spoken narration',
    mix: {
      voiceVolumePct: 92,
      musicVolumePct: 38,
      sfxVolumePct: 45,
      fadeInSec: 1.2,
      fadeOutSec: 2.0,
      warmEqDb: 1,
      compressorPct: 35,
      reverbWetPct: 30,
    },
  },
];

const DEFAULT_MIX: MixSettings = {
  presetId: 'broadcast-clean' as AudioPresetId,
  voiceVolumePct: 100,
  musicVolumePct: 35,
  sfxVolumePct: 80,
  voiceMuted: false,
  musicMuted: false,
  sfxMuted: false,
  fadeInSec: 0.5,
  fadeOutSec: 1.2,
  playbackSpeed: 1,
  warmEqDb: 3,
  compressorPct: 55,
  reverbWetPct: 12,
};

const DEFAULT_DSP: DspRackConfig = {
  lowGainDb: 2.5,
  midGainDb: 1.0,
  highGainDb: 3.0,
  drivePct: 14,
  thresholdDb: -18,
  delayMs: 120,
  limiterCeilingDb: -1.0,
};

function encodeWavFromAudioBuffer(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = length * blockAlign;
  const out = new ArrayBuffer(44 + dataSize);
  const view = new DataView(out);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < length; i += 1) {
    for (let ch = 0; ch < numChannels; ch += 1) {
      const chData = buffer.getChannelData(Math.min(ch, buffer.numberOfChannels - 1));
      const clamped = Math.max(-1, Math.min(1, chData[i]));
      view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([out], { type: 'audio/wav' });
}

async function synthesizeSfxBuffer(type: SfxType): Promise<AudioBuffer> {
  const sampleRate = 44100;
  const duration = type === 'sub-riser' ? 2.4 : type === 'impact-boom' ? 1.8 : 1.1;
  const ctx = new OfflineAudioContext(2, Math.floor(sampleRate * duration), sampleRate);

  if (type === 'whoosh') {
    const noiseBuf = ctx.createBuffer(1, ctx.length, sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 2.4;
    filter.frequency.setValueAtTime(180, 0);
    filter.frequency.exponentialRampToValueAtTime(2800, 0.45);
    filter.frequency.exponentialRampToValueAtTime(220, duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, 0);
    gain.gain.linearRampToValueAtTime(0.75, 0.42);
    gain.gain.exponentialRampToValueAtTime(0.001, duration);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(0);
  } else if (type === 'impact-boom') {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, 0);
    osc.frequency.exponentialRampToValueAtTime(34, 0.9);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.95, 0);
    gain.gain.exponentialRampToValueAtTime(0.001, duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(0);
    osc.stop(duration);
  } else if (type === 'chime') {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, idx * 0.08);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, idx * 0.08);
      gain.gain.linearRampToValueAtTime(0.28, idx * 0.08 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, duration);
      osc.connect(gain).connect(ctx.destination);
      osc.start(idx * 0.08);
      osc.stop(duration);
    });
  } else if (type === 'pop-click') {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(780, 0);
    osc.frequency.exponentialRampToValueAtTime(160, 0.14);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.85, 0);
    gain.gain.exponentialRampToValueAtTime(0.001, 0.22);
    osc.connect(gain).connect(ctx.destination);
    osc.start(0);
    osc.stop(0.25);
  } else {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(55, 0);
    osc.frequency.exponentialRampToValueAtTime(640, duration);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(240, 0);
    lp.frequency.exponentialRampToValueAtTime(3400, duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.04, 0);
    gain.gain.linearRampToValueAtTime(0.65, duration - 0.05);
    gain.gain.linearRampToValueAtTime(0.001, duration);
    osc.connect(lp).connect(gain).connect(ctx.destination);
    osc.start(0);
    osc.stop(duration);
  }

  return ctx.startRendering();
}

async function synthesizeMusicBedBuffer(style: SynthBedStyle, durationSec = 8): Promise<AudioBuffer> {
  const sampleRate = 44100;
  const ctx = new OfflineAudioContext(2, Math.floor(sampleRate * durationSec), sampleRate);
  const chords =
    style === 'cinematic-pulse'
      ? [110, 164.81, 220, 261.63]
      : style === 'ambient-pad'
        ? [130.81, 196.0, 246.94, 329.63]
        : [98.0, 146.83, 196.0, 233.08];

  chords.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    osc.type = style === 'ambient-pad' ? 'sine' : idx === 0 ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(freq, 0);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(style === 'tech-groove' ? 1200 : 750, 0);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, 0);
    gain.gain.linearRampToValueAtTime(0.14 / (idx + 1), 0.6);
    gain.gain.setValueAtTime(0.14 / (idx + 1), durationSec - 0.8);
    gain.gain.linearRampToValueAtTime(0.001, durationSec);
    osc.connect(filter).connect(gain).connect(ctx.destination);
    osc.start(0);
    osc.stop(durationSec);
  });

  // Add subtle rhythmic pulse for non-ambient styles
  if (style !== 'ambient-pad') {
    const step = style === 'tech-groove' ? 0.5 : 1.0;
    for (let t = 0; t < durationSec - 0.2; t += step) {
      const kick = ctx.createOscillator();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(110, t);
      kick.frequency.exponentialRampToValueAtTime(42, t + 0.16);
      const kGain = ctx.createGain();
      kGain.gain.setValueAtTime(0.32, t);
      kGain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      kick.connect(kGain).connect(ctx.destination);
      kick.start(t);
      kick.stop(t + 0.25);
    }
  }

  return ctx.startRendering();
}

export function AudioStudioView({
  activeProject,
  serverSnapshot,
  onSaveAsProject,
  onAttachAudioToEditor,
  onLogJob,
}: AudioStudioViewProps) {
  const savedPayload =
    activeProject.studioTool === 'audio-studio' && activeProject.toolPayload
      ? (activeProject.toolPayload as Record<string, unknown>)
      : null;

  const [advancedMode, setAdvancedMode] = useState(false);
  const [projectTitle, setProjectTitle] = useState(
    activeProject.studioTool === 'audio-studio' ? activeProject.name : 'TECHMAN Studio Audio Mix'
  );
  const [mix, setMix] = useState<MixSettings>(() => ({
    ...DEFAULT_MIX,
    presetId: 'podcast-clean',
    ...((savedPayload?.mix as Partial<MixSettings>) ?? {}),
  }));
  const [dspRack, setDspRack] = useState<DspRackConfig>(() => ({
    ...DEFAULT_DSP,
    ...((savedPayload?.dspRack as Partial<DspRackConfig>) ?? {}),
  }));

  // Track 1: Voice / Uploaded Audio
  const [voiceLanguage, setVoiceLanguage] = useState<VoiceLanguage>(
    (savedPayload?.voiceLanguage as VoiceLanguage) ?? activeProject.voiceLanguage ?? 'english'
  );
  const [voiceGender, setVoiceGender] = useState<VoiceGender>(
    (savedPayload?.voiceGender as VoiceGender) ?? activeProject.voiceGender ?? 'male'
  );
  const [voiceScript, setVoiceScript] = useState<string>(() =>
    typeof savedPayload?.voiceScript === 'string'
      ? savedPayload.voiceScript
      : 'Welcome to TECHMAN AI Audio Studio. Clean narration, crisp SFX, and balanced background scoring.'
  );
  const [voiceLabel, setVoiceLabel] = useState<string>('No voiceover / audio clip loaded');
  const [voiceBuffer, setVoiceBuffer] = useState<AudioBuffer | null>(null);
  const [voiceObjectUrl, setVoiceObjectUrl] = useState<string | null>(
    activeProject.voiceAudioUrl ?? null
  );
  const [isGeneratingVoice, setIsGeneratingVoice] = useState(false);
  const [voiceTrimStartSec, setVoiceTrimStartSec] = useState<number>(0);
  const [voiceTrimEndSec, setVoiceTrimEndSec] = useState<number>(0);
  const [isRecordingMic, setIsRecordingMic] = useState(false);
  const [micElapsedSec, setMicElapsedSec] = useState(0);

  // Track 2: Background Music Bed
  const [musicStyle, setMusicStyle] = useState<SynthBedStyle>('cinematic-pulse');
  const [musicPrompt, setMusicPrompt] = useState(
    'Modern dark electronic cinematic underline with subtle sub pulse'
  );
  const [musicLabel, setMusicLabel] = useState<string>('No music track loaded');
  const [musicBuffer, setMusicBuffer] = useState<AudioBuffer | null>(null);
  const [isGeneratingMusic, setIsGeneratingMusic] = useState(false);

  // Track 3: Sound Effect
  const [selectedSfx, setSelectedSfx] = useState<SfxType>('whoosh');
  const [sfxLabel, setSfxLabel] = useState<string>('No SFX loaded');
  const [sfxBuffer, setSfxBuffer] = useState<AudioBuffer | null>(null);

  // Playback & Export status
  const [isPlaying, setIsPlaying] = useState(false);
  const [playTimeSec, setPlayTimeSec] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [exportedWavUrl, setExportedWavUrl] = useState<string | null>(null);

  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const liveCtxRef = useRef<AudioContext | null>(null);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const micChunksRef = useRef<Blob[]>([]);
  const micStreamRef = useRef<MediaStream | null>(null);
  const transientUrlsRef = useRef<Set<string>>(new Set());
  const pinnedUrlsRef = useRef<Set<string>>(new Set());

  const setTrackedVoiceUrl = (nextUrl: string) => {
    setVoiceObjectUrl((prev) => {
      if (prev && prev.startsWith('blob:') && transientUrlsRef.current.has(prev) && !pinnedUrlsRef.current.has(prev)) {
        URL.revokeObjectURL(prev);
        transientUrlsRef.current.delete(prev);
      }
      if (nextUrl.startsWith('blob:')) {
        transientUrlsRef.current.add(nextUrl);
      }
      return nextUrl;
    });
  };

  useEffect(() => {
    if (activeProject.studioTool === 'audio-studio' && activeProject.toolPayload) {
      const p = activeProject.toolPayload as Record<string, unknown>;
      setProjectTitle(activeProject.name);
      if (p.mix) setMix((prev) => ({ ...prev, ...(p.mix as Partial<MixSettings>) }));
      if (p.dspRack) setDspRack((prev) => ({ ...prev, ...(p.dspRack as Partial<DspRackConfig>) }));
      if (typeof p.voiceScript === 'string') setVoiceScript(p.voiceScript);
      if (typeof p.voiceLanguage === 'string') setVoiceLanguage(p.voiceLanguage as VoiceLanguage);
    }
  }, [activeProject.id]);

  // Seed default studio music + whoosh on mount so user can hit Play immediately
  useEffect(() => {
    let active = true;
    void Promise.all([
      synthesizeMusicBedBuffer('cinematic-pulse', 8),
      synthesizeSfxBuffer('whoosh'),
    ]).then(([bed, fx]) => {
      if (!active) return;
      setMusicBuffer((curr) => curr ?? bed);
      setMusicLabel((curr) => (curr === 'No music track loaded' ? 'Studio Synth · Cinematic Pulse (8.0s)' : curr));
      setSfxBuffer((curr) => curr ?? fx);
      setSfxLabel((curr) => (curr === 'No SFX loaded' ? 'Synth SFX · Whoosh Transition' : curr));
    });
    return () => {
      active = false;
    };
  }, []);

  const mixDurationSec = useMemo(() => {
    const durs = [
      voiceBuffer?.duration ?? 0,
      musicBuffer?.duration ?? 0,
      sfxBuffer?.duration ?? 0,
    ];
    return Math.max(4, Number(Math.max(...durs, 8).toFixed(1)));
  }, [voiceBuffer, musicBuffer, sfxBuffer]);

  const decodeArrayBuffer = async (ab: ArrayBuffer): Promise<AudioBuffer> => {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const temp = new Ctx();
    try {
      return await temp.decodeAudioData(ab.slice(0));
    } finally {
      await temp.close().catch(() => {});
    }
  };

  useEffect(() => {
    if (!voiceBuffer) {
      setVoiceTrimStartSec(0);
      setVoiceTrimEndSec(0);
      return;
    }
    setVoiceTrimStartSec(0);
    setVoiceTrimEndSec(Number(voiceBuffer.duration.toFixed(1)));
  }, [voiceBuffer]);

  useEffect(() => {
    if (!isRecordingMic) return;
    const id = window.setInterval(() => {
      setMicElapsedSec((t) => Number((t + 0.2).toFixed(1)));
    }, 200);
    return () => window.clearInterval(id);
  }, [isRecordingMic]);

  useEffect(
    () => () => {
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // ignore cleanup error
      }
      micStreamRef.current?.getTracks().forEach((tr) => tr.stop());
    },
    []
  );

  const handleToggleMicRecording = async () => {
    if (isRecordingMic) {
      try {
        mediaRecorderRef.current?.stop();
      } catch {
        // ignore stop error
      }
      setIsRecordingMic(false);
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setStatusMessage('Microphone capture is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      micChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) micChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        micStreamRef.current = null;
        const blob = new Blob(micChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        try {
          const decoded = await decodeArrayBuffer(await blob.arrayBuffer());
          const url = URL.createObjectURL(blob);
          setVoiceBuffer(decoded);
          setTrackedVoiceUrl(url);
          setVoiceLabel(`Recorded Mic (${decoded.duration.toFixed(1)}s)`);
          setStatusMessage(`Captured microphone recording (${decoded.duration.toFixed(1)}s) into Track 1.`);
        } catch {
          setStatusMessage('Microphone recording saved, but audio decoding is not supported on this device.');
        }
      };
      setMicElapsedSec(0);
      recorder.start();
      setIsRecordingMic(true);
      setStatusMessage('Recording from microphone… click Stop Mic when finished.');
    } catch {
      setStatusMessage('Microphone permission denied or unavailable. You can upload WAV/MP3 files directly.');
    }
  };

  const handleUploadAudioFile = async (file: File | null) => {
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const decoded = await decodeArrayBuffer(buf);
      const url = URL.createObjectURL(file);
      setVoiceBuffer(decoded);
      setTrackedVoiceUrl(url);
      setVoiceLabel(`Uploaded · ${file.name} (${decoded.duration.toFixed(1)}s)`);
      setStatusMessage(`Loaded "${file.name}" into Track 1 (${decoded.duration.toFixed(1)}s).`);
    } catch {
      setStatusMessage(`Unable to decode "${file.name}". Please use WAV, MP3, OGG, or M4A.`);
    }
  };

  const handleGenerateVoiceover = async () => {
    if (!voiceScript.trim()) return;
    setIsGeneratingVoice(true);
    setStatusMessage('Generating voiceover audio...');

    const talent =
      VOICE_TALENTS.find((v) => v.language === voiceLanguage && v.gender === voiceGender) ??
      VOICE_TALENTS[0];

    try {
      let resp: Response | null = null;
      if (serverSnapshot.elevenlabsConfigured) {
        resp = await fetch('/api/integrations/elevenlabs/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: voiceScript }),
        });
      }
      if (!resp || !resp.ok) {
        resp = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: voiceScript,
            voice: talent.mappedBackendVoice,
            language: voiceLanguage,
            engine: 'gemini',
          }),
        });
      }

      if (resp.ok) {
        const ct = resp.headers.get('content-type') || '';
        if (ct.includes('audio/')) {
          const blob = await resp.blob();
          const decoded = await decodeArrayBuffer(await blob.arrayBuffer());
          const url = URL.createObjectURL(blob);
          setVoiceBuffer(decoded);
          setTrackedVoiceUrl(url);
          setVoiceLabel(`${talent.displayName} (${decoded.duration.toFixed(1)}s)`);
          setStatusMessage('Voiceover generated and routed into Track 1.');
          setIsGeneratingVoice(false);
          return;
        }
        const json = (await resp.json().catch(() => null)) as { audioBase64?: string; mimeType?: string } | null;
        if (json?.audioBase64) {
          const bin = atob(json.audioBase64);
          const arr = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i += 1) arr[i] = bin.charCodeAt(i);
          const blob = new Blob([arr], { type: json.mimeType || 'audio/wav' });
          const decoded = await decodeArrayBuffer(arr.buffer);
          const url = URL.createObjectURL(blob);
          setVoiceBuffer(decoded);
          setTrackedVoiceUrl(url);
          setVoiceLabel(`${talent.displayName} (${decoded.duration.toFixed(1)}s)`);
          setStatusMessage('Voiceover generated and routed into Track 1.');
          setIsGeneratingVoice(false);
          return;
        }
      }
    } catch {
      // Fallback handled cleanly below
    }

    // Client fallback: synthesize clean vocal-cadence tone cue + browser SpeechSynthesis preview
    const sfxFallback = await synthesizeSfxBuffer('chime');
    setVoiceBuffer(sfxFallback);
    const wavBlob = encodeWavFromAudioBuffer(sfxFallback);
    setTrackedVoiceUrl(URL.createObjectURL(wavBlob));
    setVoiceLabel(`Browser Speech Cue · ${talent.displayName}`);
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(voiceScript);
      utter.rate = mix.playbackSpeed;
      window.speechSynthesis.speak(utter);
    }
    setStatusMessage(
      'Played browser speech preview (server TTS API key not active). You can also upload any WAV/MP3 directly.'
    );
    setIsGeneratingVoice(false);
  };

  const handleGenerateMusic = async () => {
    setIsGeneratingMusic(true);
    setStatusMessage('Creating background music track...');

    if (serverSnapshot.geminiConfigured) {
      try {
        const resp = await fetch('/api/music/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: musicPrompt, model: 'lyria-3-clip-preview' }),
        });
        if (resp.ok) {
          const data = (await resp.json().catch(() => null)) as {
            audioBase64?: string;
            mimeType?: string;
          } | null;
          if (data?.audioBase64) {
            const bin = atob(data.audioBase64);
            const arr = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i += 1) arr[i] = bin.charCodeAt(i);
            const decoded = await decodeArrayBuffer(arr.buffer);
            setMusicBuffer(decoded);
            setMusicLabel(`AI Generated Score (${decoded.duration.toFixed(1)}s)`);
            setStatusMessage('Generated custom background music track.');
            setIsGeneratingMusic(false);
            return;
          }
        }
      } catch {
        // Fall back to Web Audio studio bed
      }
    }

    const bed = await synthesizeMusicBedBuffer(musicStyle, 8);
    setMusicBuffer(bed);
    setMusicLabel(`Studio Synth · ${musicStyle.replace('-', ' ')} (8.0s)`);
    setStatusMessage(`Synthesized ${musicStyle.replace('-', ' ')} studio music bed.`);
    setIsGeneratingMusic(false);
  };

  const handleGenerateSfx = async (type: SfxType) => {
    setSelectedSfx(type);
    const fx = await synthesizeSfxBuffer(type);
    setSfxBuffer(fx);
    setSfxLabel(`Synth SFX · ${type.replace('-', ' ')} (${fx.duration.toFixed(1)}s)`);
    setStatusMessage(`Synthesized "${type}" SFX buffer.`);
  };

  const renderMixOffline = async (): Promise<AudioBuffer> => {
    const sampleRate = 44100;
    const dur = mixDurationSec;
    const ctx = new OfflineAudioContext(2, Math.floor(sampleRate * dur), sampleRate);

    const masterGain = ctx.createGain();
    const fadeIn = Math.min(dur * 0.4, Math.max(0.02, mix.fadeInSec));
    const fadeOut = Math.min(dur * 0.4, Math.max(0.02, mix.fadeOutSec));
    masterGain.gain.setValueAtTime(0.001, 0);
    masterGain.gain.linearRampToValueAtTime(1, fadeIn);
    masterGain.gain.setValueAtTime(1, Math.max(fadeIn, dur - fadeOut));
    masterGain.gain.linearRampToValueAtTime(0.001, dur);

    // Master EQ + Dynamics DSP chain
    const lowEq = ctx.createBiquadFilter();
    lowEq.type = 'lowshelf';
    lowEq.frequency.value = 180;
    lowEq.gain.value = (advancedMode ? dspRack.lowGainDb : mix.warmEqDb);

    const midEq = ctx.createBiquadFilter();
    midEq.type = 'peaking';
    midEq.frequency.value = 1400;
    midEq.gain.value = advancedMode ? dspRack.midGainDb : 0;

    const highEq = ctx.createBiquadFilter();
    highEq.type = 'highshelf';
    highEq.frequency.value = 5200;
    highEq.gain.value = advancedMode ? dspRack.highGainDb : 1.5;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = advancedMode ? dspRack.thresholdDb : -24 + (100 - mix.compressorPct) * 0.2;
    compressor.ratio.value = 1 + (mix.compressorPct / 100) * 6;

    lowEq.connect(midEq).connect(highEq).connect(compressor).connect(masterGain).connect(ctx.destination);

    // Subtle delay/reverb tail send
    if (mix.reverbWetPct > 0) {
      const delay = ctx.createDelay(1.0);
      delay.delayTime.value = (advancedMode ? dspRack.delayMs : 110) / 1000;
      const wetGain = ctx.createGain();
      wetGain.gain.value = (mix.reverbWetPct / 100) * 0.45;
      compressor.connect(delay).connect(wetGain).connect(masterGain);
    }

    const scheduleTrack = (
      buf: AudioBuffer | null,
      volPct: number,
      muted: boolean,
      trimStart = 0,
      trimEnd = 0
    ) => {
      if (!buf || muted || volPct <= 0) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = mix.playbackSpeed;
      const g = ctx.createGain();
      g.gain.value = volPct / 100;
      src.connect(g).connect(lowEq);
      const safeStart = Math.max(0, Math.min(buf.duration - 0.1, trimStart));
      const safeEnd = trimEnd > safeStart ? Math.min(buf.duration, trimEnd) : buf.duration;
      const segDur = Math.max(0.1, safeEnd - safeStart);
      if (trimStart > 0 || (trimEnd > 0 && trimEnd < buf.duration)) {
        src.start(0, safeStart, segDur);
      } else {
        src.start(0);
      }
    };

    scheduleTrack(voiceBuffer, mix.voiceVolumePct, mix.voiceMuted, voiceTrimStartSec, voiceTrimEndSec);
    scheduleTrack(musicBuffer, mix.musicVolumePct, mix.musicMuted);
    scheduleTrack(sfxBuffer, mix.sfxVolumePct, mix.sfxMuted);

    return ctx.startRendering();
  };

  const stopLivePlayback = () => {
    activeSourcesRef.current.forEach((s) => {
      try {
        s.stop();
      } catch {
        // ignore stopped nodes
      }
    });
    activeSourcesRef.current = [];
    if (liveCtxRef.current) {
      void liveCtxRef.current.close().catch(() => {});
      liveCtxRef.current = null;
    }
    setIsPlaying(false);
    setPlayTimeSec(0);
  };

  const startLivePlayback = async () => {
    stopLivePlayback();
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      liveCtxRef.current = ctx;

      const rendered = await renderMixOffline();
      const src = ctx.createBufferSource();
      src.buffer = rendered;
      src.connect(ctx.destination);
      src.onended = () => {
        setIsPlaying(false);
        setPlayTimeSec(0);
      };
      activeSourcesRef.current = [src];
      src.start(0);
      setIsPlaying(true);
    } catch {
      setStatusMessage('Audio playback is blocked until you interact with the page.');
    }
  };

  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      setPlayTimeSec((prev) => (prev + 0.1 >= mixDurationSec ? mixDurationSec : prev + 0.1));
    }, 100);
    return () => window.clearInterval(id);
  }, [isPlaying, mixDurationSec]);

  useEffect(() => () => stopLivePlayback(), []);

  // Draw waveform overview canvas
  useEffect(() => {
    const canvas = waveCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#07070A';
    ctx.fillRect(0, 0, w, h);

    // Subtle center baseline
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    const drawWave = (buf: AudioBuffer | null, color: string, volPct: number, muted: boolean, yOffset: number) => {
      if (!buf || muted || volPct <= 0) return;
      const data = buf.getChannelData(0);
      const bars = 96;
      const step = Math.max(1, Math.floor(data.length / bars));
      ctx.fillStyle = color;
      for (let i = 0; i < bars; i += 1) {
        let peak = 0;
        for (let j = 0; j < step; j += 1) {
          const val = Math.abs(data[i * step + j] ?? 0);
          if (val > peak) peak = val;
        }
        const barH = Math.max(2, peak * (h * 0.28) * (volPct / 100));
        const x = (i / bars) * w;
        ctx.fillRect(x, yOffset - barH / 2, Math.max(2, w / bars - 2), barH);
      }
    };

    drawWave(voiceBuffer, '#EF233C', mix.voiceVolumePct, mix.voiceMuted, h * 0.28);
    drawWave(musicBuffer, '#7C3AED', mix.musicVolumePct, mix.musicMuted, h * 0.54);
    drawWave(sfxBuffer, '#10B981', mix.sfxVolumePct, mix.sfxMuted, h * 0.8);

    // Playhead
    const px = (playTimeSec / mixDurationSec) * w;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, h);
    ctx.stroke();
  }, [voiceBuffer, musicBuffer, sfxBuffer, mix, playTimeSec, mixDurationSec]);

  const handleExportMixedWav = async () => {
    setIsExporting(true);
    setStatusMessage('Rendering multi-track stereo mixdown (.WAV)...');
    try {
      const mixed = await renderMixOffline();
      const wavBlob = encodeWavFromAudioBuffer(mixed);
      const url = URL.createObjectURL(wavBlob);
      setExportedWavUrl(url);

      const safe = projectTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'techman-audio-mix';
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safe}.wav`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

      onLogJob({
        id: `job-aud-${Date.now()}`,
        kind: 'audio',
        title: `${projectTitle} (.wav)`,
        model: `Audio Studio · ${mix.presetId}`,
        status: 'completed',
        isDemo: false,
        aspectRatio: '16:9',
        durationSec: mixDurationSec,
        createdAt: new Date().toISOString(),
        outputUrl: url,
        outputMime: 'audio/wav',
      });
      setStatusMessage(`Exported "${safe}.wav" (${mixDurationSec}s stereo mixdown).`);
    } catch {
      setStatusMessage('Audio mixdown export failed.');
    } finally {
      setIsExporting(false);
    }
  };

  const buildStudioProject = (): StudioProject => {
    const now = new Date().toISOString();
    const attachedUrl = exportedWavUrl ?? voiceObjectUrl ?? undefined;
    if (attachedUrl?.startsWith('blob:')) {
      pinnedUrlsRef.current.add(attachedUrl);
    }
    return {
      id:
        activeProject.studioTool === 'audio-studio'
          ? activeProject.id
          : `proj-aud-${Date.now()}`,
      name: projectTitle.trim() || 'TECHMAN Audio Mix',
      category: 'Audio Studio',
      aspectRatio: '16:9',
      durationSec: mixDurationSec,
      thumbnailUrl: STUDIO_MEDIA_ASSETS.heroBackdrop,
      mood: 'Dark Dramatic',
      musicTrack: musicLabel,
      musicVolumePct: mix.musicVolumePct,
      voiceLanguage,
      voiceGender,
      voiceSpeed: mix.playbackSpeed,
      voiceAudioUrl: attachedUrl,
      scenes: activeProject.scenes,
      subtitles: activeProject.subtitles,
      overlays: activeProject.overlays,
      studioTool: 'audio-studio',
      toolPayload: { mix, dspRack, voiceScript, voiceLanguage, voiceGender },
      createdAt:
        activeProject.studioTool === 'audio-studio' ? activeProject.createdAt : now,
      updatedAt: now,
    };
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#3B82F6]">TECHMAN AUDIO STUDIO</p>
          <h1 className="text-2xl font-bold text-white">Audio Studio</h1>
          <p className="text-sm text-white/60">
            1. Pick mix preset · 2. Upload or generate voice, music &amp; SFX · 3. Mix &amp; DSP · 4. Preview · 5. Export WAV.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-white/12 bg-[#0B0C12] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setAdvancedMode(false)}
              className={`rounded-md px-3 py-1.5 font-medium cursor-pointer ${
                !advancedMode ? 'bg-[#3B82F6] text-white' : 'text-white/65 hover:text-white'
              }`}
            >
              Simple
            </button>
            <button
              type="button"
              onClick={() => setAdvancedMode(true)}
              className={`rounded-md px-3 py-1.5 font-medium cursor-pointer ${
                advancedMode ? 'bg-[#7C3AED] text-white' : 'text-white/65 hover:text-white'
              }`}
            >
              Advanced DSP
            </button>
          </div>

          <button
            type="button"
            data-testid="audio-save-project-btn"
            onClick={() => {
              onSaveAsProject(buildStudioProject());
              setStatusMessage(`Saved "${projectTitle}" to My Projects.`);
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/12 bg-white/6 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/12 cursor-pointer"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            <span>Save to My Projects</span>
          </button>

          <button
            type="button"
            data-testid="audio-export-wav-btn"
            disabled={isExporting}
            onClick={() => void handleExportMixedWav()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#3B82F6] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2563EB] disabled:opacity-60 cursor-pointer"
          >
            {isExporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            <span>Export Stereo .WAV</span>
          </button>
        </div>
      </div>

      {statusMessage && (
        <p className="rounded-xl border border-[#7C3AED]/35 bg-[#7C3AED]/12 px-4 py-2.5 text-xs text-white">
          {statusMessage}
        </p>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Presets + Track Sources */}
        <section className="techman-glass rounded-2xl p-5 xl:col-span-6 space-y-5">
          {/* Step 1: Mix Template */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-white">1. Mastering &amp; Mix Template</p>
              <input
                type="text"
                value={projectTitle}
                onChange={(e) => setProjectTitle(e.target.value)}
                aria-label="Audio project name"
                className="w-48 rounded-lg border border-white/12 bg-[#101114] px-2.5 py-1 text-xs text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              {AUDIO_MIX_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setMix((curr) => ({ ...curr, ...p.mix, presetId: p.id }))}
                  className={`rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                    mix.presetId === p.id
                      ? 'border-[#3B82F6] bg-[#3B82F6]/16 text-white'
                      : 'border-white/10 bg-[#101114] text-white/75 hover:border-white/25'
                  }`}
                >
                  <p className="text-xs font-semibold">{p.name}</p>
                  <p className="mt-0.5 text-[11px] text-white/50 line-clamp-1">{p.summary}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Step 2A: Voiceover & Upload */}
          <div className="space-y-2.5 border-t border-white/8 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-white">2. Track 1 · Upload, Record Mic or Voiceover</p>
              <input
                ref={audioInputRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => {
                  void handleUploadAudioFile(e.target.files?.[0] ?? null);
                  e.target.value = '';
                }}
              />
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="audio-record-mic-btn"
                  onClick={() => void handleToggleMicRecording()}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    isRecordingMic
                      ? 'border-[#3B82F6] bg-[#3B82F6] text-white'
                      : 'border-white/12 bg-white/6 text-white hover:bg-white/12'
                  }`}
                >
                  <Mic className="h-3.5 w-3.5" />
                  <span>{isRecordingMic ? `Stop Mic (${micElapsedSec.toFixed(1)}s)` : 'Record Mic'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => audioInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/6 px-3 py-1.5 text-xs text-white hover:bg-white/12 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Upload Audio</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <select
                aria-label="Voice language"
                value={voiceLanguage}
                onChange={(e) => setVoiceLanguage(e.target.value as VoiceLanguage)}
                className="rounded-lg border border-white/12 bg-[#101114] px-2.5 py-2 text-xs text-white"
              >
                <option value="english">English</option>
                <option value="tamil">Tamil (தமிழ்)</option>
                <option value="sinhala">Sinhala (සිංහල)</option>
              </select>
              <select
                aria-label="Voice gender"
                value={voiceGender}
                onChange={(e) => setVoiceGender(e.target.value as VoiceGender)}
                className="rounded-lg border border-white/12 bg-[#101114] px-2.5 py-2 text-xs text-white"
              >
                <option value="male">Male Voice</option>
                <option value="female">Female Voice</option>
              </select>
            </div>

            <textarea
              rows={2}
              value={voiceScript}
              onChange={(e) => setVoiceScript(e.target.value)}
              placeholder="Enter narration script for AI Voiceover..."
              className="w-full rounded-xl border border-white/12 bg-[#101114] p-2.5 text-xs text-white"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[11px] text-white/55">{voiceLabel}</span>
              <button
                type="button"
                disabled={isGeneratingVoice}
                onClick={() => void handleGenerateVoiceover()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#7C3AED] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#6D28D9] cursor-pointer"
              >
                {isGeneratingVoice ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mic className="h-3.5 w-3.5" />}
                <span>Generate Voiceover</span>
              </button>
            </div>

            {voiceBuffer && (
              <div
                data-testid="audio-voice-trim-controls"
                className="grid grid-cols-2 gap-3 rounded-xl border border-white/10 bg-[#101114] p-2.5"
              >
                <div>
                  <span className="flex justify-between text-[11px] text-white/65">
                    <span>Trim Start</span>
                    <span className="font-mono text-white">{voiceTrimStartSec.toFixed(1)}s</span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, Number((voiceTrimEndSec - 0.2).toFixed(1)))}
                    step={0.1}
                    value={voiceTrimStartSec}
                    onChange={(e) => setVoiceTrimStartSec(Number(e.target.value))}
                    className="techman-range mt-1 w-full"
                  />
                </div>
                <div>
                  <span className="flex justify-between text-[11px] text-white/65">
                    <span>Trim End</span>
                    <span className="font-mono text-white">{voiceTrimEndSec.toFixed(1)}s</span>
                  </span>
                  <input
                    type="range"
                    min={Math.min(voiceBuffer.duration, voiceTrimStartSec + 0.2)}
                    max={Number(voiceBuffer.duration.toFixed(1))}
                    step={0.1}
                    value={voiceTrimEndSec}
                    onChange={(e) => setVoiceTrimEndSec(Number(e.target.value))}
                    className="techman-range mt-1 w-full"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Step 2B: Music & SFX Synthesis */}
          <div className="space-y-3 border-t border-white/8 pt-4">
            <p className="text-xs font-semibold text-white">Tracks 2 &amp; 3 · Music Score &amp; SFX Synthesizer</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <select
                aria-label="Music synth style"
                value={musicStyle}
                onChange={(e) => setMusicStyle(e.target.value as SynthBedStyle)}
                className="rounded-lg border border-white/12 bg-[#101114] px-2.5 py-1.5 text-xs text-white"
              >
                <option value="cinematic-pulse">Cinematic Pulse</option>
                <option value="ambient-pad">Ambient Pad</option>
                <option value="tech-groove">Tech Groove</option>
              </select>
              <input
                type="text"
                value={musicPrompt}
                onChange={(e) => setMusicPrompt(e.target.value)}
                aria-label="AI music prompt"
                className="sm:col-span-2 rounded-lg border border-white/12 bg-[#101114] px-2.5 py-1.5 text-xs text-white"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[11px] text-white/55">{musicLabel}</span>
              <button
                type="button"
                disabled={isGeneratingMusic}
                onClick={() => void handleGenerateMusic()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/14 cursor-pointer"
              >
                {isGeneratingMusic ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Music className="h-3.5 w-3.5 text-[#A78BFA]" />}
                <span>Generate Music Bed</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'whoosh', label: 'Whoosh' },
                  { id: 'impact-boom', label: 'Impact Boom' },
                  { id: 'chime', label: 'Chime' },
                  { id: 'pop-click', label: 'Pop Click' },
                  { id: 'sub-riser', label: 'Sub Riser' },
                ] as const
              ).map((fx) => (
                <button
                  key={fx.id}
                  type="button"
                  data-testid={`sfx-btn-${fx.id}`}
                  onClick={() => void handleGenerateSfx(fx.id)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                    selectedSfx === fx.id
                      ? 'border-[#10B981] bg-[#10B981]/15 text-emerald-300'
                      : 'border-white/10 bg-[#101114] text-white/75 hover:border-white/25'
                  }`}
                >
                  <Sparkles className="h-3 w-3" />
                  <span>{fx.label}</span>
                </button>
              ))}
              <span className="ml-auto text-[11px] text-white/50">{sfxLabel}</span>
            </div>
          </div>
        </section>

        {/* Right: Multi-Track Mixer, Effects & Live Waveform */}
        <section className="techman-surface rounded-2xl p-5 xl:col-span-6 space-y-5">
          <div className="flex items-center justify-between border-b border-white/8 pb-3">
            <div className="flex items-center gap-2">
              <AudioWaveform className="h-4 w-4 text-[#3B82F6]" />
              <h2 className="text-sm font-semibold text-white">3 &amp; 4. Multi-Track Mixer &amp; Waveform Preview</h2>
            </div>
            <span className="font-mono text-xs text-white/55 tabular-nums">
              {formatTimecodeDisplay(playTimeSec)} / {formatTimecodeDisplay(mixDurationSec)}
            </span>
          </div>

          <canvas
            ref={waveCanvasRef}
            width={620}
            height={170}
            className="w-full rounded-xl border border-white/10 bg-[#101114]"
          />

          {/* Transport */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => (isPlaying ? stopLivePlayback() : void startLivePlayback())}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#3B82F6] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#2563EB] cursor-pointer"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{isPlaying ? 'Pause Mix' : 'Play Full Mix'}</span>
            </button>
            <button
              type="button"
              onClick={stopLivePlayback}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-3 py-1.5 text-xs text-white/80 hover:bg-white/10 cursor-pointer"
            >
              <Square className="h-3.5 w-3.5" />
              <span>Stop</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                const mixed = await renderMixOffline();
                const url = URL.createObjectURL(encodeWavFromAudioBuffer(mixed));
                onAttachAudioToEditor(url, voiceLanguage, voiceGender, mix.playbackSpeed);
              }}
              className="ml-auto inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#7C3AED] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#6D28D9] cursor-pointer"
            >
              <Scissors className="h-3.5 w-3.5" />
              <span>Attach Mix to Editor</span>
            </button>
          </div>

          {/* 3-Channel Volume Faders */}
          <div className="space-y-2.5 rounded-xl border border-white/10 bg-[#101114] p-3.5">
            {(
              [
                {
                  key: 'voice',
                  label: 'Track 1 · Voice / Upload',
                  color: 'text-[#3B82F6]',
                  vol: mix.voiceVolumePct,
                  muted: mix.voiceMuted,
                  onVol: (v: number) => setMix((p) => ({ ...p, voiceVolumePct: v })),
                  onMute: () => setMix((p) => ({ ...p, voiceMuted: !p.voiceMuted })),
                },
                {
                  key: 'music',
                  label: 'Track 2 · Background Music',
                  color: 'text-[#A78BFA]',
                  vol: mix.musicVolumePct,
                  muted: mix.musicMuted,
                  onVol: (v: number) => setMix((p) => ({ ...p, musicVolumePct: v })),
                  onMute: () => setMix((p) => ({ ...p, musicMuted: !p.musicMuted })),
                },
                {
                  key: 'sfx',
                  label: 'Track 3 · SFX Layer',
                  color: 'text-emerald-400',
                  vol: mix.sfxVolumePct,
                  muted: mix.sfxMuted,
                  onVol: (v: number) => setMix((p) => ({ ...p, sfxVolumePct: v })),
                  onMute: () => setMix((p) => ({ ...p, sfxMuted: !p.sfxMuted })),
                },
              ] as const
            ).map((ch) => (
              <div key={ch.key} className="grid grid-cols-12 items-center gap-2 text-xs">
                <button
                  type="button"
                  aria-label={`Mute ${ch.label}`}
                  onClick={ch.onMute}
                  className="col-span-1 flex h-7 w-7 items-center justify-center rounded border border-white/10 bg-white/5 text-white/75 hover:text-white cursor-pointer"
                >
                  {ch.muted ? <VolumeX className="h-3.5 w-3.5 text-red-400" /> : <Volume2 className={`h-3.5 w-3.5 ${ch.color}`} />}
                </button>
                <span className="col-span-5 truncate text-white/80">{ch.label}</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={ch.vol}
                  onChange={(e) => ch.onVol(Number(e.target.value))}
                  className="techman-range col-span-4"
                />
                <span className="col-span-2 text-right font-mono text-[11px] text-white/60 tabular-nums">
                  {ch.muted ? 'MUTE' : `${ch.vol}%`}
                </span>
              </div>
            ))}
          </div>

          {/* Fades, Speed & Effects */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-white/10 bg-[#101114] p-2.5">
              <span className="flex justify-between text-[11px] text-white/65">
                <span>Fade In</span>
                <span className="font-mono text-white">{mix.fadeInSec.toFixed(1)}s</span>
              </span>
              <input
                type="range"
                min={0}
                max={3}
                step={0.1}
                value={mix.fadeInSec}
                onChange={(e) => setMix((p) => ({ ...p, fadeInSec: Number(e.target.value) }))}
                className="techman-range mt-1.5 w-full"
              />
            </div>

            <div className="rounded-lg border border-white/10 bg-[#101114] p-2.5">
              <span className="flex justify-between text-[11px] text-white/65">
                <span>Fade Out</span>
                <span className="font-mono text-white">{mix.fadeOutSec.toFixed(1)}s</span>
              </span>
              <input
                type="range"
                min={0}
                max={3}
                step={0.1}
                value={mix.fadeOutSec}
                onChange={(e) => setMix((p) => ({ ...p, fadeOutSec: Number(e.target.value) }))}
                className="techman-range mt-1.5 w-full"
              />
            </div>

            <div className="rounded-lg border border-white/10 bg-[#101114] p-2.5">
              <span className="flex justify-between text-[11px] text-white/65">
                <span>Warm EQ</span>
                <span className="font-mono text-white">+{mix.warmEqDb} dB</span>
              </span>
              <input
                type="range"
                min={-6}
                max={10}
                step={0.5}
                value={mix.warmEqDb}
                onChange={(e) => setMix((p) => ({ ...p, warmEqDb: Number(e.target.value) }))}
                className="techman-range mt-1.5 w-full"
              />
            </div>

            <div className="rounded-lg border border-white/10 bg-[#101114] p-2.5">
              <span className="flex justify-between text-[11px] text-white/65">
                <span>Compressor</span>
                <span className="font-mono text-white">{mix.compressorPct}%</span>
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={mix.compressorPct}
                onChange={(e) => setMix((p) => ({ ...p, compressorPct: Number(e.target.value) }))}
                className="techman-range mt-1.5 w-full"
              />
            </div>

            <div className="rounded-lg border border-white/10 bg-[#101114] p-2.5">
              <span className="flex justify-between text-[11px] text-white/65">
                <span>Reverb Wet</span>
                <span className="font-mono text-white">{mix.reverbWetPct}%</span>
              </span>
              <input
                type="range"
                min={0}
                max={75}
                value={mix.reverbWetPct}
                onChange={(e) => setMix((p) => ({ ...p, reverbWetPct: Number(e.target.value) }))}
                className="techman-range mt-1.5 w-full"
              />
            </div>

            <div className="rounded-lg border border-white/10 bg-[#101114] p-2.5">
              <span className="flex justify-between text-[11px] text-white/65">
                <span>Speed</span>
                <span className="font-mono text-white">{mix.playbackSpeed.toFixed(2)}x</span>
              </span>
              <input
                type="range"
                min={0.75}
                max={1.35}
                step={0.05}
                value={mix.playbackSpeed}
                onChange={(e) => setMix((p) => ({ ...p, playbackSpeed: Number(e.target.value) }))}
                className="techman-range mt-1.5 w-full"
              />
            </div>
          </div>
        </section>
      </div>

      {/* Optional Advanced DSP Signal Rack Designer */}
      {advancedMode && (
        <section
          data-testid="audio-dsp-rack"
          className="techman-surface rounded-2xl p-5 space-y-4 border border-[#7C3AED]/30"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-white/8 pb-3">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-[#A78BFA]" />
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Custom Web Audio DSP Signal Rack Designer
                </h2>
                <p className="text-[11px] text-white/55">
                  Configure real browser Web Audio DSP nodes &amp; export JSON rack presets (note: native C++ VST3/AU binaries cannot be compiled inside a browser).
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                downloadTextFile(
                  `${projectTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-dsp-rack.json`,
                  JSON.stringify({ name: projectTitle, dspRack, mix }, null, 2),
                  'application/json'
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/14 cursor-pointer shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export DSP JSON</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-xl border border-white/10 bg-[#101114] p-3">
              <p className="text-[11px] font-semibold text-[#3B82F6]">1. Low Shelf</p>
              <p className="font-mono text-xs text-white mt-0.5">{dspRack.lowGainDb.toFixed(1)} dB</p>
              <input
                type="range"
                min={-12}
                max={12}
                step={0.5}
                value={dspRack.lowGainDb}
                onChange={(e) => setDspRack((p) => ({ ...p, lowGainDb: Number(e.target.value) }))}
                className="techman-range mt-2 w-full"
              />
            </div>
            <div className="rounded-xl border border-white/10 bg-[#101114] p-3">
              <p className="text-[11px] font-semibold text-[#A78BFA]">2. Mid Peak</p>
              <p className="font-mono text-xs text-white mt-0.5">{dspRack.midGainDb.toFixed(1)} dB</p>
              <input
                type="range"
                min={-12}
                max={12}
                step={0.5}
                value={dspRack.midGainDb}
                onChange={(e) => setDspRack((p) => ({ ...p, midGainDb: Number(e.target.value) }))}
                className="techman-range mt-2 w-full"
              />
            </div>
            <div className="rounded-xl border border-white/10 bg-[#101114] p-3">
              <p className="text-[11px] font-semibold text-emerald-400">3. High Air</p>
              <p className="font-mono text-xs text-white mt-0.5">{dspRack.highGainDb.toFixed(1)} dB</p>
              <input
                type="range"
                min={-12}
                max={12}
                step={0.5}
                value={dspRack.highGainDb}
                onChange={(e) => setDspRack((p) => ({ ...p, highGainDb: Number(e.target.value) }))}
                className="techman-range mt-2 w-full"
              />
            </div>
            <div className="rounded-xl border border-white/10 bg-[#101114] p-3">
              <p className="text-[11px] font-semibold text-amber-400">4. Warm Drive</p>
              <p className="font-mono text-xs text-white mt-0.5">{dspRack.drivePct}%</p>
              <input
                type="range"
                min={0}
                max={60}
                value={dspRack.drivePct}
                onChange={(e) => setDspRack((p) => ({ ...p, drivePct: Number(e.target.value) }))}
                className="techman-range mt-2 w-full"
              />
            </div>
            <div className="rounded-xl border border-white/10 bg-[#101114] p-3">
              <p className="text-[11px] font-semibold text-sky-400">5. Threshold</p>
              <p className="font-mono text-xs text-white mt-0.5">{dspRack.thresholdDb} dB</p>
              <input
                type="range"
                min={-40}
                max={0}
                value={dspRack.thresholdDb}
                onChange={(e) => setDspRack((p) => ({ ...p, thresholdDb: Number(e.target.value) }))}
                className="techman-range mt-2 w-full"
              />
            </div>
            <div className="rounded-xl border border-white/10 bg-[#101114] p-3">
              <p className="text-[11px] font-semibold text-white">6. Room Delay</p>
              <p className="font-mono text-xs text-white mt-0.5">{dspRack.delayMs} ms</p>
              <input
                type="range"
                min={20}
                max={450}
                step={10}
                value={dspRack.delayMs}
                onChange={(e) => setDspRack((p) => ({ ...p, delayMs: Number(e.target.value) }))}
                className="techman-range mt-2 w-full"
              />
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
