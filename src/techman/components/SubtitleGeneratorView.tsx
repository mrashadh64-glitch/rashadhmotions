import { useRef, useState } from 'react';
import { Captions, Check, Download, Loader2, Plus, Trash2, Upload } from 'lucide-react';
import { downloadTextFile, subtitlesToSrt, subtitlesToVtt } from '../storage';
import type { ServerIntegrationSnapshot, StudioProject, SubtitleCue } from '../types';

interface SubtitleGeneratorViewProps {
  project: StudioProject;
  serverSnapshot: ServerIntegrationSnapshot;
  onApplySubtitlesToProject: (cues: SubtitleCue[]) => void;
}

export function SubtitleGeneratorView({
  project,
  serverSnapshot,
  onApplySubtitlesToProject,
}: SubtitleGeneratorViewProps) {
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const [cues, setCues] = useState<SubtitleCue[]>(project.subtitles);
  const [transcriptSource, setTranscriptSource] = useState(
    project.scenes.map((s) => s.narration).join('\n')
  );
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleAudioTranscribe = async (file: File | null) => {
    if (!file) return;
    setIsTranscribing(true);
    setStatusMessage(null);

    if (serverSnapshot.geminiConfigured) {
      try {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        let binary = '';
        for (let i = 0; i < bytes.length; i += 1) {
          binary += String.fromCharCode(bytes[i]);
        }
        const audioBase64 = btoa(binary);
        const resp = await fetch('/api/transcribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64,
            mimeType: file.type || 'audio/mp3',
            instruction: 'Transcribe cleanly line by line preserving Tamil, Tanglish, Sinhala, or English words.',
          }),
        });
        const data = (await resp.json()) as { transcript?: string; error?: string };
        if (resp.ok && data.transcript) {
          setTranscriptSource(data.transcript);
          setStatusMessage(`Transcribed "${file.name}". Click Generate Timed Cues to populate subtitles.`);
          setIsTranscribing(false);
          return;
        }
      } catch {
        // Fall through cleanly
      }
    }

    setStatusMessage(
      `Loaded "${file.name}". Server transcription is unavailable without a configured Gemini key, so you can paste or edit lines directly and auto-time cues below.`
    );
    setIsTranscribing(false);
  };

  const handleGenerateCues = () => {
    const lines = transcriptSource
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    let cursor = 0;
    const nextCues: SubtitleCue[] = lines.map((text, idx) => {
      const words = text.split(/\s+/).length;
      const dur = Math.max(2, Math.min(6, Number((words / 2.4).toFixed(1))));
      const cue: SubtitleCue = {
        id: `cue-${Date.now()}-${idx}`,
        startSec: Number(cursor.toFixed(2)),
        endSec: Number((cursor + dur).toFixed(2)),
        text,
      };
      cursor += dur;
      return cue;
    });
    setCues(nextCues);
    setStatusMessage(`Generated ${nextCues.length} timed subtitle cues.`);
  };

  const updateCue = (id: string, patch: Partial<SubtitleCue>) => {
    setCues((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const addCue = () => {
    const lastEnd = cues[cues.length - 1]?.endSec ?? 0;
    setCues((prev) => [
      ...prev,
      {
        id: `cue-${Date.now()}`,
        startSec: Number(lastEnd.toFixed(1)),
        endSec: Number((lastEnd + 3).toFixed(1)),
        text: 'New subtitle line',
      },
    ]);
  };

  const deleteCue = (id: string) => {
    setCues((prev) => prev.filter((c) => c.id !== id));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#3B82F6]">Captioning &amp; Timing</p>
          <h1 className="text-2xl font-bold text-white">Subtitle Generator</h1>
          <p className="text-sm text-white/60">
            Transcribe audio tracks or auto-time script lines, edit cue timecodes inline, and export SRT or VTT files.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => downloadTextFile('techman-subtitles.srt', subtitlesToSrt(cues))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/6 px-3 py-2 text-xs font-medium text-white hover:bg-white/12 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export .SRT</span>
          </button>
          <button
            type="button"
            onClick={() => downloadTextFile('techman-subtitles.vtt', subtitlesToVtt(cues))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/6 px-3 py-2 text-xs font-medium text-white hover:bg-white/12 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export .VTT</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onApplySubtitlesToProject(cues);
              setStatusMessage('Subtitles applied to active project in Video Editor.');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2563EB] cursor-pointer"
          >
            <Check className="h-3.5 w-3.5" />
            <span>Apply to Editor</span>
          </button>
        </div>
      </div>

      {statusMessage && (
        <p className="rounded-xl border border-[#7C3AED]/35 bg-[#7C3AED]/10 p-3 text-xs text-white/90">
          {statusMessage}
        </p>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="techman-glass rounded-2xl p-5 sm:p-6 xl:col-span-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Source Audio or Script</h2>
            <input
              ref={audioInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => {
                void handleAudioTranscribe(e.target.files?.[0] ?? null);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={isTranscribing}
              onClick={() => audioInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/15 cursor-pointer"
            >
              {isTranscribing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
              <span>Upload Audio</span>
            </button>
          </div>

          <textarea
            rows={8}
            value={transcriptSource}
            onChange={(e) => setTranscriptSource(e.target.value)}
            placeholder="Paste spoken transcript lines (one caption line per row)..."
            className="w-full rounded-xl border border-white/12 bg-[#101114] p-3 text-sm text-white"
          />

          <button
            type="button"
            onClick={handleGenerateCues}
            className="flex w-full min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9] cursor-pointer"
          >
            <Captions className="h-4 w-4" />
            <span>Generate Timed Subtitle Cues</span>
          </button>
        </section>

        <section className="techman-surface rounded-2xl p-5 sm:p-6 xl:col-span-7 space-y-4">
          <div className="flex items-center justify-between border-b border-white/8 pb-3">
            <h2 className="text-sm font-semibold text-white">Subtitle Cue Editor ({cues.length})</h2>
            <button
              type="button"
              onClick={addCue}
              className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/6 px-2.5 py-1.5 text-xs text-white hover:bg-white/12 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Cue</span>
            </button>
          </div>

          {cues.length === 0 ? (
            <p className="py-8 text-center text-xs text-white/55">
              No subtitle cues yet. Paste lines on the left and click Generate Timed Subtitle Cues.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1 techman-scroll">
              {cues.map((cue) => (
                <div
                  key={cue.id}
                  className="flex flex-col gap-2 rounded-xl border border-white/8 bg-[#101114] p-3 sm:flex-row sm:items-center"
                >
                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      type="number"
                      step={0.1}
                      value={cue.startSec}
                      onChange={(e) => updateCue(cue.id, { startSec: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-16 rounded border border-white/10 bg-[#17181C] px-2 py-1 font-mono text-xs text-white"
                    />
                    <span className="text-xs text-white/40">→</span>
                    <input
                      type="number"
                      step={0.1}
                      value={cue.endSec}
                      onChange={(e) => updateCue(cue.id, { endSec: Math.max(0.2, Number(e.target.value) || 0.2) })}
                      className="w-16 rounded border border-white/10 bg-[#17181C] px-2 py-1 font-mono text-xs text-white"
                    />
                  </div>
                  <input
                    type="text"
                    value={cue.text}
                    onChange={(e) => updateCue(cue.id, { text: e.target.value })}
                    className="min-w-0 flex-1 rounded border border-white/10 bg-[#17181C] px-3 py-1.5 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => deleteCue(cue.id)}
                    aria-label="Delete subtitle cue"
                    className="rounded p-1.5 text-white/50 hover:text-red-400 cursor-pointer self-end sm:self-center"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
