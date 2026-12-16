import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Loader2,
  Mic,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Square,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { base64ToBlob } from '../../utils/pcmAudio';
import { synthesizeSpeech } from '../../utils/api';
import { renderReelFrame } from '../canvasRenderer';
import {
  VOICE_OPTIONS,
  canAffordTts,
  computeSceneBoundsFromMappings,
  estimateTtsCost,
  formatTimecode,
  getEffectiveTotalDuration,
  mapSegmentsToScriptLines,
} from '../rules';
import type { BrandSettings, LineTimingMapping, ReelProject, VoiceOptionId } from '../types';

interface VoiceScreenProps {
  project: ReelProject;
  brand: BrandSettings;
  imageMap: Map<string, HTMLImageElement>;
  videoMap: Map<string, HTMLVideoElement>;
  brandAvatarImage?: HTMLImageElement | null;
  voiceBuffer: AudioBuffer | null;
  voiceAudioUrl: string | null;
  onIngestVoiceBlob: (
    blob: Blob,
    meta: { name: string; source: 'recorded' | 'uploaded' | 'tts'; voiceName?: string }
  ) => Promise<void>;
  onReanalyzeVoiceThreshold: (thresholdDb: number) => void;
  onUpdateVoiceMappings: (mappings: LineTimingMapping[]) => void;
  onToggleNormalize: (enabled: boolean) => void;
  onRemoveVoice: () => void;
  onConsumeTtsCredits: (chars: number) => void;
  onGoToTimeline: () => void;
  onGoToSettings: () => void;
  onStatusMessage: (msg: string, tone?: 'info' | 'error') => void;
}

interface ElevenLabsVoiceItem {
  voice_id: string;
  name: string;
  category?: string;
}

export function VoiceScreen({
  project,
  brand,
  imageMap,
  videoMap,
  brandAvatarImage,
  voiceBuffer,
  voiceAudioUrl,
  onIngestVoiceBlob,
  onReanalyzeVoiceThreshold,
  onUpdateVoiceMappings,
  onToggleNormalize,
  onRemoveVoice,
  onConsumeTtsCredits,
  onGoToTimeline,
  onGoToSettings,
  onStatusMessage,
}: VoiceScreenProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [recordElapsedSec, setRecordElapsedSec] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isGeneratingTts, setIsGeneratingTts] = useState(false);
  const [ttsEngine, setTtsEngine] = useState<'studio' | 'elevenlabs'>('studio');
  const [selectedVoice, setSelectedVoice] = useState<VoiceOptionId>(brand.defaultVoice);
  const [elVoices, setElVoices] = useState<ElevenLabsVoiceItem[]>([]);
  const [elSelectedVoiceId, setElSelectedVoiceId] = useState('');
  const [elLoadingVoices, setElLoadingVoices] = useState(false);
  const [elConfigured, setElConfigured] = useState<boolean | null>(null);
  const [elError, setElError] = useState<string | null>(null);
  const [thresholdDb, setThresholdDb] = useState(-38);
  const [previewTime, setPreviewTime] = useState(0);
  const [isPlayingSynced, setIsPlayingSynced] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [draggingBoundaryIdx, setDraggingBoundaryIdx] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<BlobPart[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const waveformTrackRef = useRef<HTMLDivElement | null>(null);
  const miniCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const playOriginCtxRef = useRef<number | null>(null);
  const playOriginWallRef = useRef<number>(0);
  const playOffsetRef = useRef<number>(0);

  const { charCount, combinedText } = estimateTtsCost(project.lines);
  const creditCheck = canAffordTts(charCount, brand);
  const voice = project.voice;
  const effectiveTotal = getEffectiveTotalDuration(project.lines, voice);

  const stopSyncedPlayback = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioSourceRef.current) {
      try {
        audioSourceRef.current.stop();
        audioSourceRef.current.disconnect();
      } catch {
        // Already stopped
      }
      audioSourceRef.current = null;
    }
    playOriginCtxRef.current = null;
    setIsPlayingSynced(false);
  }, []);

  const startSyncedPlayback = useCallback(
    (explicitOffset?: number) => {
      stopSyncedPlayback();
      const total = Math.max(0.5, effectiveTotal);
      const startAt =
        explicitOffset !== undefined
          ? Math.max(0, Math.min(total - 0.02, explicitOffset))
          : previewTime >= total - 0.05
            ? 0
            : previewTime;

      playOffsetRef.current = startAt;
      playOriginWallRef.current = performance.now();
      playOriginCtxRef.current = null;

      if (voiceBuffer && startAt < voiceBuffer.duration - 0.02) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
            audioCtxRef.current = new AudioCtx();
          }
          const ctx = audioCtxRef.current;
          if (ctx.state === 'suspended') {
            void ctx.resume().catch(() => undefined);
          }
          const src = ctx.createBufferSource();
          src.buffer = voiceBuffer;
          src.connect(ctx.destination);
          src.start(0, startAt);
          audioSourceRef.current = src;
          playOriginCtxRef.current = ctx.currentTime;
        }
      }

      setPreviewTime(startAt);
      setIsPlayingSynced(true);

      const tick = (now: number) => {
        const ctx = audioCtxRef.current;
        const elapsed =
          ctx && ctx.state === 'running' && playOriginCtxRef.current !== null
            ? Math.max(0, ctx.currentTime - playOriginCtxRef.current)
            : Math.max(0, (now - playOriginWallRef.current) / 1000);
        const next = playOffsetRef.current + elapsed;
        if (next >= total) {
          setPreviewTime(total);
          stopSyncedPlayback();
          return;
        }
        setPreviewTime(next);
        rafRef.current = window.requestAnimationFrame(tick);
      };
      rafRef.current = window.requestAnimationFrame(tick);
    },
    [effectiveTotal, previewTime, stopSyncedPlayback, voiceBuffer]
  );

  const loadElevenLabsVoices = useCallback(async () => {
    setElLoadingVoices(true);
    setElError(null);
    try {
      const res = await fetch('/api/elevenlabs/voices', { credentials: 'include' });
      const data = (await res.json()) as {
        configured?: boolean;
        voices?: ElevenLabsVoiceItem[];
        error?: string;
      };
      if (!res.ok || data.configured === false) {
        setElConfigured(false);
        setElVoices([]);
        setElError(data.error || null);
        return;
      }
      const list = Array.isArray(data.voices) ? data.voices : [];
      setElConfigured(true);
      setElVoices(list);
      if (list.length > 0 && !elSelectedVoiceId) {
        setElSelectedVoiceId(list[0].voice_id);
      }
    } catch {
      setElConfigured(false);
      setElVoices([]);
      setElError('Could not reach the ElevenLabs voice proxy.');
    } finally {
      setElLoadingVoices(false);
    }
  }, [elSelectedVoiceId]);

  useEffect(() => {
    if (ttsEngine === 'elevenlabs' && elConfigured === null && !elLoadingVoices) {
      void loadElevenLabsVoices();
    }
  }, [ttsEngine, elConfigured, elLoadingVoices, loadElevenLabsVoices]);

  useEffect(() => {
    stopSyncedPlayback();
    setPreviewTime(0);
  }, [voice?.id, stopSyncedPlayback]);

  useEffect(() => {
    const canvas = miniCanvasRef.current;
    if (!canvas || !voice) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderReelFrame({
      ctx,
      width: 270,
      height: 480,
      t: previewTime,
      project,
      brand,
      imageMap,
      videoMap,
      brandAvatarImage,
      showSafeZones: false,
    });
  }, [previewTime, project, brand, imageMap, videoMap, brandAvatarImage, voice]);

  useEffect(() => {
    return () => {
      stopSyncedPlayback();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => undefined);
      }
      if (recordTimerRef.current !== null) window.clearInterval(recordTimerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [stopSyncedPlayback]);

  const startRecording = async () => {
    setLocalError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setLocalError('Microphone recording is not supported in this browser. Upload a WAV or MP3 file instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      recordChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        if (recordTimerRef.current !== null) {
          window.clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        setIsRecording(false);
        const blob = new Blob(recordChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (blob.size < 256) {
          setLocalError('Recording was empty. Check microphone input and record again.');
          return;
        }
        setIsProcessing(true);
        try {
          await onIngestVoiceBlob(blob, {
            name: `mic-recording-${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.webm`,
            source: 'recorded',
          });
        } catch (err) {
          setLocalError(err instanceof Error ? err.message : 'Could not analyze recording.');
        } finally {
          setIsProcessing(false);
        }
      };

      setRecordElapsedSec(0);
      recorder.start(200);
      setIsRecording(true);
      const started = Date.now();
      recordTimerRef.current = window.setInterval(() => {
        setRecordElapsedSec(Number(((Date.now() - started) / 1000).toFixed(1)));
      }, 100);
    } catch {
      setLocalError('Microphone permission was denied or no microphone was detected.');
    }
  };

  const stopRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    }
  };

  const handleUploadFile = async (file: File) => {
    setLocalError(null);
    setIsProcessing(true);
    try {
      await onIngestVoiceBlob(file, {
        name: file.name,
        source: 'uploaded',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to decode uploaded audio file.';
      setLocalError(message);
      onStatusMessage(message, 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleGenerateTts = async () => {
    setLocalError(null);
    if (!creditCheck.allowed) {
      setLocalError(creditCheck.message);
      onStatusMessage(creditCheck.message, 'error');
      return;
    }

    setIsGeneratingTts(true);
    try {
      if (ttsEngine === 'elevenlabs') {
        if (!elSelectedVoiceId) {
          throw new Error('Select an ElevenLabs voice before generating.');
        }
        const res = await fetch('/api/elevenlabs/tts', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: combinedText,
            voiceId: elSelectedVoiceId,
          }),
        });
        const data = (await res.json()) as {
          audioBase64?: string;
          mimeType?: string;
          error?: string;
        };
        if (!res.ok || !data.audioBase64) {
          throw new Error(data.error || 'ElevenLabs voice generation failed.');
        }
        const mp3Blob = base64ToBlob(data.audioBase64, data.mimeType || 'audio/mpeg');
        const chosenName =
          elVoices.find((v) => v.voice_id === elSelectedVoiceId)?.name || 'elevenlabs';
        await onIngestVoiceBlob(mp3Blob, {
          name: `${chosenName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-elevenlabs.mp3`,
          source: 'tts',
          voiceName: chosenName,
        });
        onConsumeTtsCredits(charCount);
        return;
      }

      const response = await synthesizeSpeech({
        text: combinedText,
        voice: selectedVoice,
        accent: 'chennai',
        direction: 'Clear, natural Tamil and English short-form reel pacing.',
        engine: 'expressive',
        language: project.language === 'en' ? 'english' : 'tamil',
      });
      if (!response?.audioBase64) {
        throw new Error('Voice service returned an empty audio response. No voice was saved.');
      }
      const wavBlob = base64ToBlob(response.audioBase64, response.mimeType || 'audio/wav');
      await onIngestVoiceBlob(wavBlob, {
        name: `${selectedVoice.toLowerCase()}-tts-take.wav`,
        source: 'tts',
        voiceName: selectedVoice,
      });
      onConsumeTtsCredits(charCount);
    } catch (err) {
      // Never claim voice succeeded if server TTS errors
      const message =
        err instanceof Error
          ? `Voice generation failed: ${err.message}`
          : 'Voice generation failed due to a server error.';
      setLocalError(message);
      onStatusMessage(message, 'error');
    } finally {
      setIsGeneratingTts(false);
    }
  };

  const updateBoundaryAt = (index: number, nextStartSec: number) => {
    if (!voice || index <= 0 || index >= voice.mappings.length) return;
    const minVal = voice.mappings[index - 1].speechStartSec + 0.25;
    const maxVal = voice.mappings[index].speechEndSec - 0.15;
    const clamped = Number(Math.max(minVal, Math.min(maxVal, nextStartSec)).toFixed(2));
    const draft = voice.mappings.map((m, i) => {
      if (i === index - 1) return { ...m, speechEndSec: clamped, locked: true };
      if (i === index) return { ...m, speechStartSec: clamped, locked: true };
      return m;
    });
    onUpdateVoiceMappings(computeSceneBoundsFromMappings(draft, voice.durationSec));
  };

  const handleWaveformPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingBoundaryIdx !== null || !voice || !waveformTrackRef.current) return;
    const rect = waveformTrackRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const nextSec = Number((ratio * voice.durationSec).toFixed(2));
    if (isPlayingSynced) {
      startSyncedPlayback(nextSec);
    } else {
      setPreviewTime(nextSec);
    }
  };

  const handleWaveformPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingBoundaryIdx === null || !voice || !waveformTrackRef.current) return;
    const rect = waveformTrackRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    updateBoundaryAt(draggingBoundaryIdx, ratio * voice.durationSec);
  };

  const handleAutoRemap = () => {
    if (!voice) return;
    const remapped = mapSegmentsToScriptLines(project.lines, voice.segments, voice.durationSec);
    onUpdateVoiceMappings(remapped);
    onStatusMessage('Re-mapped detected speech segments across script lines in order.');
  };

  const activeMappingIdx = voice
    ? Math.max(
        0,
        voice.mappings.findIndex(
          (m) => previewTime >= m.sceneStartSec && previewTime < m.sceneEndSec
        )
      )
    : 0;
  const activeLineMeta = project.lines[activeMappingIdx] ?? project.lines[0] ?? null;

  return (
    <div className="space-y-7">
      <div className="flex flex-col gap-3 border-b border-white/10 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#9CA3AF]">
            Module C · RMS segmentation, mapping, and loudness
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#F5F6F3] sm:text-3xl">
            Voice track and timing
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#A1A6B3]">
            Record in your browser, upload an audio file, or synthesize through the server voice proxy. Duration is always read from the decoded audio, segmented above -38 dB in 20 ms windows, and normalized near -15 LUFS.
          </p>
        </div>
        {voice && (
          <span className="font-mono text-xs text-[#C6FF3D] tabular-nums shrink-0">
            Audio {voice.durationSec.toFixed(2)}s · Reel {effectiveTotal.toFixed(2)}s
          </span>
        )}
      </div>

      {localError && (
        <div
          role="alert"
          data-testid="voice-error-banner"
          className="flex items-start gap-2.5 rounded-xl border border-red-400/40 bg-red-500/10 p-4 text-xs text-red-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
          <p className="leading-relaxed">{localError}</p>
        </div>
      )}

      {/* Three voice sources */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* 1. Record */}
        <section className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#111317] p-5 space-y-4">
          <div className="space-y-1.5">
            <p className="font-mono text-[11px] text-[#9CA3AF]">Source 01</p>
            <h2 className="text-base font-semibold text-[#F5F6F3]">Record in browser</h2>
            <p className="text-xs leading-relaxed text-[#A1A6B3]">
              Capture live narration using your device microphone. Recording is decoded and segmented immediately when stopped.
            </p>
          </div>
          <div className="space-y-2">
            {isRecording ? (
              <button
                type="button"
                onClick={stopRecording}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-500 cursor-pointer"
              >
                <Square className="h-3.5 w-3.5" aria-hidden="true" />
                Stop recording ({recordElapsedSec.toFixed(1)}s)
              </button>
            ) : (
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => void startRecording()}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-[#171A20] px-4 py-2 text-xs font-semibold text-[#F5F6F3] hover:border-[#C6FF3D] hover:text-[#C6FF3D] disabled:opacity-55 cursor-pointer"
              >
                <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                Start microphone recording
              </button>
            )}
          </div>
        </section>

        {/* 2. Upload audio */}
        <section className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#111317] p-5 space-y-4">
          <div className="space-y-1.5">
            <p className="font-mono text-[11px] text-[#9CA3AF]">Source 02</p>
            <h2 className="text-base font-semibold text-[#F5F6F3]">Upload audio file</h2>
            <p className="text-xs leading-relaxed text-[#A1A6B3]">
              Import WAV, MP3, M4A, OGG, or WebM voiceover recorded elsewhere. Works completely offline.
            </p>
          </div>
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*,.wav,.mp3,.m4a,.webm,.ogg"
              className="hidden"
              data-testid="voice-upload-input"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUploadFile(f);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[#C6FF3D] px-4 py-2 text-xs font-bold text-[#090A0C] hover:bg-[#D5FF6B] disabled:opacity-55 cursor-pointer"
            >
              {isProcessing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {isProcessing ? 'Analyzing audio...' : 'Upload voice file'}
            </button>
          </div>
        </section>

        {/* 3. Server TTS with credit guard */}
        <section className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#111317] p-5 space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="font-mono text-[11px] text-[#9CA3AF]">Source 03</p>
              <button
                type="button"
                onClick={onGoToSettings}
                className="text-[11px] text-[#C6FF3D] hover:underline cursor-pointer"
              >
                Credit limit
              </button>
            </div>
            <h2 className="text-base font-semibold text-[#F5F6F3]">Server text-to-speech</h2>
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-white/10 bg-[#090A0C] p-1">
              <button
                type="button"
                onClick={() => setTtsEngine('studio')}
                className={`min-h-[32px] rounded-md px-2 text-xs font-semibold transition-colors cursor-pointer ${
                  ttsEngine === 'studio'
                    ? 'bg-[#C6FF3D] text-[#090A0C]'
                    : 'text-[#A1A6B3] hover:text-white'
                }`}
              >
                Studio voice
              </button>
              <button
                type="button"
                data-testid="tts-engine-elevenlabs"
                onClick={() => setTtsEngine('elevenlabs')}
                className={`min-h-[32px] rounded-md px-2 text-xs font-semibold transition-colors cursor-pointer ${
                  ttsEngine === 'elevenlabs'
                    ? 'bg-[#C6FF3D] text-[#090A0C]'
                    : 'text-[#A1A6B3] hover:text-white'
                }`}
              >
                ElevenLabs
              </button>
            </div>

            {ttsEngine === 'studio' ? (
              <label className="block">
                <span className="sr-only">Select studio voice</span>
                <select
                  value={selectedVoice}
                  onChange={(e) => setSelectedVoice(e.target.value as VoiceOptionId)}
                  className="w-full min-h-[38px] rounded-lg border border-white/12 bg-[#090A0C] px-2.5 py-1.5 text-xs text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
                >
                  {VOICE_OPTIONS.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label} — {v.note}
                    </option>
                  ))}
                </select>
              </label>
            ) : elLoadingVoices ? (
              <div className="flex min-h-[38px] items-center gap-2 rounded-lg border border-white/10 bg-[#090A0C] px-3 text-xs text-[#A1A6B3]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Loading ElevenLabs voices...
              </div>
            ) : elConfigured && elVoices.length > 0 ? (
              <label className="block">
                <span className="sr-only">Select ElevenLabs voice</span>
                <select
                  value={elSelectedVoiceId}
                  onChange={(e) => setElSelectedVoiceId(e.target.value)}
                  className="w-full min-h-[38px] rounded-lg border border-white/12 bg-[#090A0C] px-2.5 py-1.5 text-xs text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
                >
                  {elVoices.map((v) => (
                    <option key={v.voice_id} value={v.voice_id}>
                      {v.name}
                      {v.category ? ` — ${v.category}` : ''}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <div className="rounded-lg border border-amber-400/30 bg-amber-500/8 p-2.5 text-[11px] leading-snug text-amber-100 space-y-1.5">
                <p>
                  {elError ||
                    'Add your ElevenLabs API key in project secrets to generate voiceovers directly, or upload an ElevenLabs MP3/WAV file in Source 02.'}
                </p>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={onGoToSettings}
                    className="font-semibold text-[#C6FF3D] hover:underline cursor-pointer"
                  >
                    Open Settings
                  </button>
                  <button
                    type="button"
                    onClick={() => void loadElevenLabsVoices()}
                    className="text-[#CBD0DC] hover:underline cursor-pointer"
                  >
                    Recheck
                  </button>
                </div>
              </div>
            )}

            <p
              data-testid="tts-credit-summary"
              className={`font-mono text-[11px] leading-snug tabular-nums ${
                creditCheck.allowed ? 'text-[#A1A6B3]' : 'text-amber-300'
              }`}
            >
              Cost: {charCount} chars · Remaining: {creditCheck.remaining} chars
            </p>
            {!creditCheck.allowed && (
              <p className="text-[11px] leading-snug text-red-300">{creditCheck.message}</p>
            )}
          </div>
          <button
            type="button"
            disabled={
              isGeneratingTts ||
              !creditCheck.allowed ||
              (ttsEngine === 'elevenlabs' && (!elConfigured || !elSelectedVoiceId))
            }
            data-testid="generate-tts-btn"
            onClick={() => void handleGenerateTts()}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-[#171A20] px-4 py-2 text-xs font-semibold text-[#F5F6F3] hover:border-[#C6FF3D] hover:text-[#C6FF3D] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
          >
            {isGeneratingTts ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {isGeneratingTts
              ? 'Generating audio...'
              : ttsEngine === 'elevenlabs'
                ? 'Generate with ElevenLabs'
                : 'Generate voiceover'}
          </button>
        </section>
      </div>

      {/* Analyzed Voice Track & Interactive Boundary Mapping */}
      {!voice ? (
        <div className="rounded-xl border border-dashed border-white/15 bg-[#111317] p-8 text-center">
          <p className="text-sm font-semibold text-[#F5F6F3]">No voice track attached</p>
          <p className="mx-auto mt-1.5 max-w-lg text-xs leading-relaxed text-[#9CA3AF]">
            You can already preview and export a silent reel with synthesized music and Tamil captions. Add a voice track here to detect speech segments automatically, time-warp scenes to your pacing (with a 2.0 s closing CTA hold), and duck the music bed.
          </p>
        </div>
      ) : (
        <section className="rounded-xl border border-white/10 bg-[#111317] p-5 space-y-6">
          <div className="flex flex-col gap-3 border-b border-white/10 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold text-[#F5F6F3]">{voice.name}</h2>
              <p
                data-testid="voice-metrics-line"
                className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-xs text-[#A1A6B3] tabular-nums"
              >
                <span>Duration {voice.durationSec.toFixed(2)} s</span>
                <span aria-hidden="true">·</span>
                <span>{voice.sampleRate} Hz</span>
                <span aria-hidden="true">·</span>
                <span className="text-[#C6FF3D]">{voice.segments.length} speech segments</span>
                <span aria-hidden="true">·</span>
                <span>
                  Loudness {voice.originalLufs.toFixed(1)} to {voice.normalizedLufs.toFixed(1)} LUFS
                </span>
                <span aria-hidden="true">·</span>
                <span>Peak {voice.peakDb.toFixed(1)} dB</span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleAutoRemap}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-[#F5F6F3] hover:border-[#C6FF3D] hover:text-[#C6FF3D] cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Auto-map lines
              </button>
              <button
                type="button"
                aria-label="Remove voice track"
                onClick={onRemoveVoice}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-[#A1A6B3] hover:border-red-400/50 hover:text-red-300 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Remove
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            {voiceAudioUrl ? (
              <audio controls src={voiceAudioUrl} className="h-10 w-full sm:max-w-md" />
            ) : (
              <p className="text-xs text-amber-300">
                Original audio blob is not in this browser session (e.g. after JSON import). Re-upload the audio file if you want sound during export.
              </p>
            )}
            <label className="inline-flex items-center gap-2 text-xs text-[#D5D9E2] cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={project.audio.voiceNormalized}
                onChange={(e) => onToggleNormalize(e.target.checked)}
                className="h-4 w-4 accent-[#C6FF3D]"
              />
              Normalize to -15 LUFS (peaks under -1.5 dB)
            </label>
          </div>

          {/* Synced 9:16 mini preview + waveform cut-point editor */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
            <div className="lg:col-span-4 flex flex-col items-center space-y-3 rounded-xl border border-white/10 bg-[#090A0C] p-3.5">
              <canvas
                ref={miniCanvasRef}
                width={270}
                height={480}
                data-testid="voice-sync-preview-canvas"
                className="aspect-[9/16] w-[184px] sm:w-[208px] rounded-lg border border-white/12 bg-[#05060A]"
              />
              <div className="w-full space-y-2">
                <div className="flex items-center justify-between font-mono text-[11px] tabular-nums text-[#C5C9D3]">
                  <span>
                    {formatTimecode(previewTime)} / {formatTimecode(effectiveTotal)}
                  </span>
                  <span className="truncate max-w-[120px] text-[#C6F432]">
                    {activeLineMeta
                      ? `L${activeMappingIdx + 1} · ${activeLineMeta.label}`
                      : 'Scene 1'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Restart synced preview"
                    onClick={() => {
                      if (isPlayingSynced) {
                        startSyncedPlayback(0);
                      } else {
                        setPreviewTime(0);
                      }
                    }}
                    className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-white/15 bg-[#111317] text-[#E5E7EB] hover:border-white/35 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    data-testid="voice-synced-play-btn"
                    onClick={() =>
                      isPlayingSynced ? stopSyncedPlayback() : startSyncedPlayback()
                    }
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#C6F432] px-3 text-xs font-bold text-[#0B0C1E] hover:bg-[#D5FA5D] cursor-pointer whitespace-nowrap"
                  >
                    {isPlayingSynced ? (
                      <>
                        <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                        Pause sync
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        Play audio &amp; preview
                      </>
                    )}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={onGoToTimeline}
                  className="inline-flex w-full items-center justify-center gap-1 pt-0.5 text-[11px] font-medium text-[#A1A6B3] hover:text-[#C6F432] cursor-pointer"
                >
                  Open full Timeline stage
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-8 space-y-3">
              {/* Pause threshold detection bar */}
              <div className="flex flex-col gap-2.5 rounded-lg border border-white/10 bg-[#090A0C] p-3 sm:flex-row sm:items-center sm:justify-between">
                <label className="flex flex-1 flex-wrap items-center gap-3 text-xs text-[#C5C9D3]">
                  <span className="font-medium whitespace-nowrap">Pause sensitivity</span>
                  <input
                    type="range"
                    min={-52}
                    max={-24}
                    step={1}
                    data-testid="voice-threshold-slider"
                    value={thresholdDb}
                    onChange={(e) => setThresholdDb(Number(e.target.value))}
                    className="min-w-[120px] flex-1 accent-[#C6F432] cursor-pointer"
                  />
                  <span className="font-mono text-[11px] tabular-nums text-[#C6F432] w-12 text-right">
                    {thresholdDb} dB
                  </span>
                </label>
                <button
                  type="button"
                  disabled={!voiceBuffer}
                  data-testid="voice-reanalyze-btn"
                  onClick={() => onReanalyzeVoiceThreshold(thresholdDb)}
                  className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-md border border-white/15 bg-[#14171D] px-3 py-1 text-xs font-semibold text-[#F5F6F3] hover:border-[#C6F432] hover:text-[#C6F432] disabled:opacity-45 cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  Re-detect pauses
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9CA3AF]">
                <span>
                  Click waveform to seek. Drag white L2–L{project.lines.length} cut handles to align each line start.
                </span>
                <span className="font-mono tabular-nums">
                  CTA hold: {(effectiveTotal - voice.durationSec).toFixed(1)} s tail
                </span>
              </div>

              <div
                ref={waveformTrackRef}
                data-testid="voice-waveform-track"
                onPointerDown={handleWaveformPointerDown}
                onPointerMove={handleWaveformPointerMove}
                onPointerUp={() => setDraggingBoundaryIdx(null)}
                onPointerLeave={() => setDraggingBoundaryIdx(null)}
                className="relative h-36 w-full select-none overflow-hidden rounded-lg border border-white/12 bg-[#090A0C] touch-none cursor-pointer"
              >
                {/* Speech highlight regions */}
                {voice.segments.map((seg) => {
                  const leftPct = (seg.startSec / Math.max(0.01, voice.durationSec)) * 100;
                  const widthPct =
                    ((seg.endSec - seg.startSec) / Math.max(0.01, voice.durationSec)) * 100;
                  return (
                    <div
                      key={seg.id}
                      aria-hidden="true"
                      style={{ left: `${leftPct}%`, width: `${Math.max(0.6, widthPct)}%` }}
                      className="absolute inset-y-0 bg-[#C6F432]/16 border-x border-[#C6F432]/35"
                    />
                  );
                })}

                {/* Waveform peak bars */}
                <div className="absolute inset-0 flex items-center gap-[2px] px-1 pointer-events-none">
                  {voice.waveformPeaks.map((peak, i) => (
                    <div
                      key={i}
                      style={{ height: `${Math.max(6, Math.round(peak * 86))}%` }}
                      className="flex-1 rounded-full bg-[#E5E7EB]/65"
                    />
                  ))}
                </div>

                {/* Live synced playhead indicator */}
                <div
                  aria-hidden="true"
                  style={{
                    left: `${(Math.min(previewTime, voice.durationSec) / Math.max(0.01, voice.durationSec)) * 100}%`,
                  }}
                  className="pointer-events-none absolute inset-y-0 z-10 w-[2px] -translate-x-1/2 bg-[#FF581C]"
                />

                {/* Draggable vertical boundary markers between adjacent script lines */}
                {voice.mappings.map((mapping, idx) => {
                  if (idx === 0) return null;
                  const leftPct =
                    (mapping.speechStartSec / Math.max(0.01, voice.durationSec)) * 100;
                  return (
                    <button
                      key={mapping.lineId}
                      type="button"
                      data-testid={`voice-boundary-L${idx + 1}`}
                      aria-label={`Drag boundary before line ${idx + 1} (${mapping.speechStartSec.toFixed(2)}s)`}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        e.currentTarget.setPointerCapture(e.pointerId);
                        setDraggingBoundaryIdx(idx);
                      }}
                      style={{ left: `${leftPct}%` }}
                      className="absolute inset-y-0 z-20 -translate-x-1/2 w-5 flex items-center justify-center cursor-ew-resize group focus:outline-none"
                    >
                      <span className="h-full w-[2px] bg-white group-hover:bg-[#C6F432]" />
                      <span className="absolute top-1 rounded bg-[#090A0C] border border-white/55 px-1 py-0.5 font-mono text-[9px] font-semibold text-white tabular-nums group-hover:border-[#C6F432] group-hover:text-[#C6F432]">
                        L{idx + 1}
                      </span>
                    </button>
                  );
                })}
              </div>

              {activeLineMeta && (
                <div className="rounded-lg border border-white/10 bg-[#090A0C] px-3.5 py-2.5 text-xs">
                  <span className="font-mono text-[10px] uppercase tracking-wide text-[#9CA3AF]">
                    Active caption bar · Line {activeMappingIdx + 1} ({activeLineMeta.label})
                  </span>
                  <p className="mt-1 text-sm text-[#F5F6F3] font-['Hind_Madurai','Noto_Sans_Tamil',sans-serif]">
                    {activeLineMeta.captionTa || activeLineMeta.voiceoverText}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Numeric segment-to-line table for precision & mobile ergonomics */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[11px] text-[#9CA3AF]">
                  <th className="py-2 pr-3 font-medium">Line</th>
                  <th className="py-2 pr-3 font-medium">Speech window (s)</th>
                  <th className="py-2 pr-3 font-medium">Scene window (lead -0.05 s)</th>
                  <th className="py-2 text-right font-medium">Nudge start</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8 tabular-nums font-mono">
                {project.lines.map((line, idx) => {
                  const mapping = voice.mappings[idx];
                  if (!mapping) return null;
                  return (
                    <tr key={line.id}>
                      <td className="py-2.5 pr-3 font-sans">
                        <span className="font-mono text-[#C6FF3D] mr-2">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="font-medium text-[#F5F6F3]">{line.label}</span>
                      </td>
                      <td className="py-2.5 pr-3 text-[#C5C9D3]">
                        {formatTimecode(mapping.speechStartSec)} – {formatTimecode(mapping.speechEndSec)}
                      </td>
                      <td className="py-2.5 pr-3 text-[#F5F6F3]">
                        {formatTimecode(mapping.sceneStartSec)} – {formatTimecode(mapping.sceneEndSec)}
                      </td>
                      <td className="py-2.5 text-right">
                        {idx === 0 ? (
                          <span className="font-sans text-[11px] text-[#9CA3AF]">Locked 0.0 s</span>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              aria-label={`Move line ${idx + 1} earlier by 0.2 seconds`}
                              onClick={() => updateBoundaryAt(idx, mapping.speechStartSec - 0.2)}
                              className="rounded border border-white/15 px-2 py-1 text-[11px] text-[#F5F6F3] hover:border-[#C6FF3D] cursor-pointer"
                            >
                              -0.2s
                            </button>
                            <button
                              type="button"
                              aria-label={`Move line ${idx + 1} later by 0.2 seconds`}
                              onClick={() => updateBoundaryAt(idx, mapping.speechStartSec + 0.2)}
                              className="rounded border border-white/15 px-2 py-1 text-[11px] text-[#F5F6F3] hover:border-[#C6FF3D] cursor-pointer"
                            >
                              +0.2s
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
