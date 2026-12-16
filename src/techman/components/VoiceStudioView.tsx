import { useMemo, useState } from 'react';
import { Download, Loader2, Mic, Play, Scissors, Volume2 } from 'lucide-react';
import { VOICE_TALENTS } from '../data';
import type {
  GenerationJobRecord,
  ServerIntegrationSnapshot,
  VoiceGender,
  VoiceLanguage,
  VoiceTone,
  VoiceTrackRecord,
} from '../types';

interface VoiceStudioViewProps {
  serverSnapshot: ServerIntegrationSnapshot;
  onAttachVoiceToProject: (audioUrl: string, language: VoiceLanguage, gender: VoiceGender, speed: number) => void;
  onLogJob: (job: GenerationJobRecord) => void;
}

const VOICE_TONES: VoiceTone[] = [
  'Energetic',
  'Calm',
  'Authoritative',
  'Warm Storytelling',
  'Broadcast Commercial',
  'Reflective',
];

export function VoiceStudioView({
  serverSnapshot,
  onAttachVoiceToProject,
  onLogJob,
}: VoiceStudioViewProps) {
  const [language, setLanguage] = useState<VoiceLanguage>('tamil');
  const [gender, setGender] = useState<VoiceGender>('male');
  const [speed, setSpeed] = useState<number>(1.0);
  const [tone, setTone] = useState<VoiceTone>('Energetic');
  const [providerMode, setProviderMode] = useState<'studio' | 'elevenlabs' | 'browser'>('studio');

  const activeTalent = useMemo(
    () =>
      VOICE_TALENTS.find((t) => t.language === language && t.gender === gender) ?? VOICE_TALENTS[0],
    [language, gender]
  );

  const [scriptText, setScriptText] = useState<string>(activeTalent.sampleText);
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [tracks, setTracks] = useState<VoiceTrackRecord[]>([]);

  const handleLanguageOrGenderChange = (nextLang: VoiceLanguage, nextGender: VoiceGender) => {
    setLanguage(nextLang);
    setGender(nextGender);
    const matched = VOICE_TALENTS.find((t) => t.language === nextLang && t.gender === nextGender);
    if (matched) {
      setScriptText(matched.sampleText);
    }
  };

  const speakBrowserPreview = (text: string, lang: VoiceLanguage, rate: number) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang === 'tamil' ? 'ta-IN' : lang === 'sinhala' ? 'si-LK' : 'en-US';
    utter.rate = Math.max(0.75, Math.min(1.4, rate));
    window.speechSynthesis.speak(utter);
  };

  const handleSynthesize = async () => {
    if (!scriptText.trim()) return;
    setIsSynthesizing(true);
    setStatusMessage(null);

    const estDuration = Number(Math.max(2, scriptText.trim().split(/\s+/).length / (2.5 * speed)).toFixed(1));

    if (providerMode === 'studio' && serverSnapshot.geminiConfigured) {
      try {
        const resp = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: scriptText.trim(),
            voice: activeTalent.mappedBackendVoice,
            accent: 'chennai',
            direction: `${tone} delivery at ${speed.toFixed(2)}x pace in ${language}`,
            engine: 'expressive',
            language: language === 'english' ? 'english' : 'tamil',
          }),
        });
        const data = (await resp.json()) as {
          error?: string;
          audioBase64?: string;
          mimeType?: string;
          durationSec?: number;
        };
        if (resp.ok && data.audioBase64) {
          const url = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
          const rec: VoiceTrackRecord = {
            id: `vo-${Date.now()}`,
            label: `${activeTalent.displayName} · ${tone}`,
            language,
            gender,
            tone,
            speed,
            scriptText: scriptText.trim(),
            audioUrl: url,
            durationSec: data.durationSec || estDuration,
            source: 'server-tts',
            createdAt: new Date().toISOString(),
          };
          setTracks((prev) => [rec, ...prev]);
          setStatusMessage('Voiceover synthesized cleanly via server TTS.');
          onLogJob({
            id: `job-${Date.now()}`,
            kind: 'voice',
            title: rec.label,
            model: 'Gemini Studio TTS',
            status: 'completed',
            isDemo: false,
            aspectRatio: '16:9',
            durationSec: rec.durationSec,
            createdAt: rec.createdAt,
            outputUrl: url,
          });
          setIsSynthesizing(false);
          return;
        }
      } catch {
        // Fall through to clean browser preview notice
      }
    }

    if (providerMode === 'elevenlabs' && serverSnapshot.elevenlabsConfigured) {
      try {
        const resp = await fetch('/api/integrations/elevenlabs/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: scriptText.trim() }),
        });
        const data = (await resp.json()) as { audioBase64?: string; mimeType?: string };
        if (resp.ok && data.audioBase64) {
          const url = `data:${data.mimeType || 'audio/mpeg'};base64,${data.audioBase64}`;
          const rec: VoiceTrackRecord = {
            id: `vo-${Date.now()}`,
            label: `${activeTalent.displayName} · ElevenLabs`,
            language,
            gender,
            tone,
            speed,
            scriptText: scriptText.trim(),
            audioUrl: url,
            durationSec: estDuration,
            source: 'elevenlabs',
            createdAt: new Date().toISOString(),
          };
          setTracks((prev) => [rec, ...prev]);
          setStatusMessage('Voiceover generated via connected ElevenLabs server proxy.');
          setIsSynthesizing(false);
          return;
        }
      } catch {
        // Fallback cleanly
      }
    }

    // Browser preview synthesis fallback when external TTS credentials are absent
    speakBrowserPreview(scriptText.trim(), language, speed);
    const previewRec: VoiceTrackRecord = {
      id: `vo-demo-${Date.now()}`,
      label: `${activeTalent.displayName} (Browser Speech Preview)`,
      language,
      gender,
      tone,
      speed,
      scriptText: scriptText.trim(),
      durationSec: estDuration,
      source: 'browser-preview',
      createdAt: new Date().toISOString(),
    };
    setTracks((prev) => [previewRec, ...prev]);
    setStatusMessage(
      'Playing browser speech synthesis preview (server TTS keys not configured). Connect Studio TTS or ElevenLabs in server secrets for downloadable WAV/MP3.'
    );
    onLogJob({
      id: `job-${Date.now()}`,
      kind: 'voice',
      title: previewRec.label,
      model: 'Browser Speech Demo',
      status: 'demo-ready',
      isDemo: true,
      aspectRatio: '16:9',
      durationSec: estDuration,
      createdAt: previewRec.createdAt,
    });
    setIsSynthesizing(false);
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold text-[#3B82F6]">Multilingual Narration</p>
        <h1 className="text-2xl font-bold text-white">AI Voice Studio</h1>
        <p className="text-sm text-white/60">
          Produce Tamil, English, and Sinhala voiceovers with male/female voice talent, adjustable speed, and delivery tone.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="techman-glass rounded-2xl p-5 sm:p-6 xl:col-span-6 space-y-5">
          {/* Language Tabs */}
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'tamil', label: 'Tamil' },
                { id: 'english', label: 'English' },
                { id: 'sinhala', label: 'Sinhala' },
              ] as Array<{ id: VoiceLanguage; label: string }>
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleLanguageOrGenderChange(item.id, gender)}
                className={`rounded-lg border py-2 text-xs font-semibold cursor-pointer ${
                  language === item.id
                    ? 'border-[#3B82F6] bg-[#3B82F6]/18 text-white'
                    : 'border-white/10 bg-[#101114] text-white/65 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Gender */}
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-white/75">Voice Option</span>
              <div className="grid grid-cols-2 gap-2">
                {(['male', 'female'] as VoiceGender[]).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => handleLanguageOrGenderChange(language, g)}
                    className={`rounded-lg border py-2 text-xs font-medium capitalize cursor-pointer ${
                      gender === g
                        ? 'border-[#7C3AED] bg-[#7C3AED]/20 text-white'
                        : 'border-white/10 bg-[#101114] text-white/65'
                    }`}
                  >
                    {g} Voice
                  </button>
                ))}
              </div>
            </div>

            {/* Tone */}
            <div className="space-y-1.5">
              <label htmlFor="vo-tone" className="block text-xs font-medium text-white/75">
                Voice Tone
              </label>
              <select
                id="vo-tone"
                value={tone}
                onChange={(e) => setTone(e.target.value as VoiceTone)}
                className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
              >
                {VOICE_TONES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Speed Slider & Engine */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-white/75">Voice Speed</span>
                <span className="font-mono tabular-nums text-white">{speed.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={0.75}
                max={1.35}
                step={0.05}
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                className="techman-range w-full"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="vo-provider" className="block text-xs font-medium text-white/75">
                Synthesis Engine
              </label>
              <select
                id="vo-provider"
                value={providerMode}
                onChange={(e) => setProviderMode(e.target.value as 'studio' | 'elevenlabs' | 'browser')}
                className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
              >
                <option value="studio">
                  Studio TTS {serverSnapshot.geminiConfigured ? '(Connected)' : '(Fallback Preview)'}
                </option>
                <option value="elevenlabs">
                  ElevenLabs {serverSnapshot.elevenlabsConfigured ? '(Connected)' : '(Fallback Preview)'}
                </option>
                <option value="browser">Browser Speech Preview</option>
              </select>
            </div>
          </div>

          {/* Script Textarea */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="vo-script" className="font-semibold text-white/85">
                Text-to-Speech Script ({activeTalent.displayName})
              </label>
              <span className="font-mono text-white/50 tabular-nums">{scriptText.length} chars</span>
            </div>
            <textarea
              id="vo-script"
              rows={5}
              value={scriptText}
              onChange={(e) => setScriptText(e.target.value)}
              className="w-full rounded-xl border border-white/12 bg-[#101114] p-3 text-sm text-white focus:border-[#3B82F6] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={isSynthesizing}
              onClick={handleSynthesize}
              className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#3B82F6] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#2563EB] disabled:opacity-60 cursor-pointer"
            >
              {isSynthesizing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mic className="h-4 w-4" />}
              <span>{isSynthesizing ? 'Synthesizing Voiceover…' : 'Generate Voiceover'}</span>
            </button>

            <button
              type="button"
              onClick={() => speakBrowserPreview(scriptText, language, speed)}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/12 bg-white/6 px-4 py-2.5 text-xs font-medium text-white hover:bg-white/12 cursor-pointer"
            >
              <Volume2 className="h-4 w-4" />
              <span>Quick Listen</span>
            </button>
          </div>

          {statusMessage && (
            <p className="rounded-xl border border-[#7C3AED]/30 bg-[#7C3AED]/10 p-3 text-xs text-white/85">
              {statusMessage}
            </p>
          )}
        </section>

        {/* Audio Preview & Generated Tracks */}
        <section className="techman-surface rounded-2xl p-5 sm:p-6 xl:col-span-6 space-y-4">
          <div className="flex items-center justify-between border-b border-white/8 pb-3">
            <h2 className="text-sm font-semibold text-white">Audio Previews &amp; Takes</h2>
            <span className="font-mono text-xs text-white/50 tabular-nums">{tracks.length} takes</span>
          </div>

          {tracks.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/12 bg-[#101114] p-10 text-center space-y-2">
              <Volume2 className="h-7 w-7 text-white/35" aria-hidden="true" />
              <p className="text-sm font-medium text-white/80">No voice tracks generated yet</p>
              <p className="max-w-xs text-xs text-white/50">
                Select Tamil, English, or Sinhala talent, enter narration text, and click Generate Voiceover.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {tracks.map((tr) => (
                <div key={tr.id} className="rounded-xl border border-white/10 bg-[#101114] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-white">{tr.label}</p>
                      <p className="font-mono text-[11px] text-white/50 tabular-nums">
                        {tr.language} · {tr.gender} · {tr.speed.toFixed(2)}x · {tr.durationSec}s
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {tr.audioUrl ? (
                        <>
                          <a
                            href={tr.audioUrl}
                            download={`techman-vo-${tr.language}.wav`}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/5 px-2.5 py-1.5 text-xs text-white hover:bg-white/12"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>Save</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => onAttachVoiceToProject(tr.audioUrl!, tr.language, tr.gender, tr.speed)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#7C3AED] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#6D28D9] cursor-pointer"
                          >
                            <Scissors className="h-3.5 w-3.5" />
                            <span>Use in Editor</span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => speakBrowserPreview(tr.scriptText, tr.language, tr.speed)}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/5 px-2.5 py-1.5 text-xs text-white hover:bg-white/12 cursor-pointer"
                        >
                          <Play className="h-3.5 w-3.5" />
                          <span>Replay</span>
                        </button>
                      )}
                    </div>
                  </div>
                  {tr.audioUrl && <audio controls src={tr.audioUrl} className="w-full h-9" />}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
