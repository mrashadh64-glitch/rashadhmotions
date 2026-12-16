import { useState } from 'react';
import { FolderPlus, Loader2, Scissors, Sparkles, UserCheck } from 'lucide-react';
import { STUDIO_MEDIA_ASSETS } from '../data';
import type {
  AspectRatioOption,
  GenerationJobRecord,
  MediaAssetItem,
  StudioProject,
  VoiceLanguage,
} from '../types';
import { MotionCanvasStage } from './MotionCanvasStage';

interface AvatarVideosViewProps {
  mediaLibrary: MediaAssetItem[];
  onSaveAsProject: (project: StudioProject) => void;
  onSendToEditor: (project: StudioProject) => void;
  onLogJob: (job: GenerationJobRecord) => void;
}

const PRESENTERS = [
  {
    id: 'avatar-male',
    name: 'Rashadh Studio Presenter',
    role: 'Creative Director · Tamil / English',
    imageUrl: STUDIO_MEDIA_ASSETS.avatarMale,
  },
  {
    id: 'avatar-female',
    name: 'Ananya Studio Presenter',
    role: 'Tech Educator · Tamil / English / Sinhala',
    imageUrl: STUDIO_MEDIA_ASSETS.avatarFemale,
  },
];

export function AvatarVideosView({
  mediaLibrary,
  onSaveAsProject,
  onSendToEditor,
  onLogJob,
}: AvatarVideosViewProps) {
  const [presenterId, setPresenterId] = useState(PRESENTERS[0].id);
  const [customPortraitUrl, setCustomPortraitUrl] = useState<string | null>(null);
  const [language, setLanguage] = useState<VoiceLanguage>('english');
  const [aspectRatio, setAspectRatio] = useState<AspectRatioOption>('16:9');
  const [lipSyncMode, setLipSyncMode] = useState<'Broadcast' | 'Conversational' | 'Expressive'>('Broadcast');
  const [script, setScript] = useState(
    'Welcome to TECHMAN AI Video Studio. Today we break down how to automate scene direction and voiceovers cleanly.'
  );
  const [isGenerating, setIsGenerating] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const presenter = PRESENTERS.find((p) => p.id === presenterId) ?? PRESENTERS[0];
  const activeImageUrl = customPortraitUrl || presenter.imageUrl;
  const uploadedPortraits = mediaLibrary.filter((m) => m.kind === 'image' && !m.isStarter && Boolean(m.url));

  const buildProject = (): StudioProject => {
    const now = new Date().toISOString();
    return {
      id: `proj-avatar-${Date.now()}`,
      name: `${presenter.name} · Avatar Studio`,
      category: 'AI Avatar Studio',
      aspectRatio,
      durationSec: 6,
      thumbnailUrl: activeImageUrl,
      mood: 'Dark Dramatic',
      musicTrack: 'Soft Corporate',
      musicVolumePct: 18,
      voiceLanguage: language,
      voiceGender: presenterId === 'avatar-female' ? 'female' : 'male',
      voiceSpeed: 1,
      createdAt: now,
      updatedAt: now,
      scenes: [
        {
          id: 'av-1',
          index: 1,
          title: presenter.name,
          narration: script,
          visualPrompt: `${lipSyncMode} studio presenter`,
          imagePrompt: presenter.name,
          videoPrompt: 'Presenter camera focus',
          durationSec: 6,
          trimStartSec: 0,
          trimEndSec: 6,
          transition: 'Crossfade',
          effect: 'Vignette',
          mediaUrl: activeImageUrl,
          overlayText: presenter.name,
        },
      ],
      subtitles: [{ id: 'av-sub-1', startSec: 0, endSec: 6, text: script }],
      overlays: [],
    };
  };

  const handleGenerateAvatar = async () => {
    setIsGenerating(true);
    setStatusNotice(null);
    await new Promise((r) => setTimeout(r, 450));
    setIsGenerating(false);
    setStatusNotice(
      'Demo presenter framing & caption preview ready. Connect a neural lip-sync backend provider in Settings for full facial animation rendering.'
    );
    onLogJob({
      id: `job-${Date.now()}`,
      kind: 'avatar',
      title: `${presenter.name} (${lipSyncMode})`,
      model: 'Studio Avatar Demo Stage',
      status: 'demo-ready',
      isDemo: true,
      aspectRatio,
      durationSec: 6,
      createdAt: new Date().toISOString(),
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold text-[#A78BFA]">Virtual Presenters</p>
        <h1 className="text-2xl font-bold text-white">AI Avatar Studio</h1>
        <p className="text-sm text-white/60">
          Choose a studio presenter or uploaded portrait, configure spoken dialogue and delivery mode, and send straight to the editor.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="techman-glass rounded-2xl p-5 sm:p-6 xl:col-span-5 space-y-5">
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-white/85">Select Presenter</span>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {PRESENTERS.map((item) => {
                const active = !customPortraitUrl && item.id === presenterId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setPresenterId(item.id);
                      setCustomPortraitUrl(null);
                    }}
                    className={`flex items-center gap-3 rounded-xl border p-3 text-left cursor-pointer ${
                      active
                        ? 'border-[#3B82F6] bg-[#3B82F6]/14'
                        : 'border-white/10 bg-[#101114] hover:border-white/25'
                    }`}
                  >
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="h-12 w-12 rounded-lg object-cover shrink-0 border border-white/10"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-white">{item.name}</p>
                      <p className="truncate text-[11px] text-white/55">{item.role}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {uploadedPortraits.length > 0 && (
              <div className="pt-2 space-y-1.5">
                <span className="block text-[11px] text-white/60">Or pick from your Media Library</span>
                <div className="flex flex-wrap gap-2">
                  {uploadedPortraits.slice(0, 5).map((asset) => (
                    <button
                      key={asset.id}
                      type="button"
                      onClick={() => setCustomPortraitUrl(asset.url)}
                      className={`overflow-hidden rounded-lg border cursor-pointer ${
                        customPortraitUrl === asset.url
                          ? 'border-[#3B82F6] ring-1 ring-[#3B82F6]'
                          : 'border-white/10 opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={asset.url}
                        alt={asset.name}
                        referrerPolicy="no-referrer"
                        className="h-10 w-10 object-cover"
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label className="block text-xs text-white/75">Language</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as VoiceLanguage)}
                className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
              >
                <option value="english">English</option>
                <option value="tamil">Tamil</option>
                <option value="sinhala">Sinhala</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs text-white/75">Delivery Style</label>
              <select
                value={lipSyncMode}
                onChange={(e) => setLipSyncMode(e.target.value as 'Broadcast' | 'Conversational' | 'Expressive')}
                className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
              >
                <option value="Broadcast">Broadcast</option>
                <option value="Conversational">Conversational</option>
                <option value="Expressive">Expressive</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs text-white/75">Aspect Ratio</label>
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as AspectRatioOption)}
                className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
              >
                <option value="16:9">16:9</option>
                <option value="9:16">9:16</option>
                <option value="1:1">1:1</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-white/85">Presenter Script</label>
            <textarea
              rows={4}
              value={script}
              onChange={(e) => setScript(e.target.value)}
              className="w-full rounded-xl border border-white/12 bg-[#101114] p-3 text-sm text-white"
            />
          </div>

          <button
            type="button"
            disabled={isGenerating}
            onClick={handleGenerateAvatar}
            className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#3B82F6] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#2563EB] disabled:opacity-60 cursor-pointer"
          >
            {isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            <span>{isGenerating ? 'Preparing Presenter Stage…' : 'Generate Avatar Preview'}</span>
          </button>

          {statusNotice && (
            <p className="rounded-xl border border-[#7C3AED]/30 bg-[#7C3AED]/10 p-3 text-xs text-white/85">
              {statusNotice}
            </p>
          )}
        </section>

        <section className="techman-surface rounded-2xl p-5 sm:p-6 xl:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 pb-3">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-white">
              <UserCheck className="h-4 w-4 text-[#3B82F6]" />
              <span>Presenter Stage</span>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onSaveAsProject(buildProject())}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10 cursor-pointer"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                <span>Save Project</span>
              </button>
              <button
                type="button"
                onClick={() => onSendToEditor(buildProject())}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#7C3AED] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#6D28D9] cursor-pointer"
              >
                <Scissors className="h-3.5 w-3.5" />
                <span>Open in Editor</span>
              </button>
            </div>
          </div>

          <MotionCanvasStage
            aspectRatio={aspectRatio}
            durationSec={6}
            imageUrl={activeImageUrl}
            title={presenter.name}
            subtitleText={script}
            cameraMovement="Slow Push In"
            mood="Dark Dramatic"
            isDemoPreview
            previewBadgeLabel={`Demo presenter preview · ${lipSyncMode} (${language})`}
          />
        </section>
      </div>
    </div>
  );
}
