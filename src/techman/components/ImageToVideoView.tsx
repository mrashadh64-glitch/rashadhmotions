import { useEffect, useRef, useState } from 'react';
import { FolderPlus, Image as ImageIcon, Loader2, Scissors, Sparkles, Upload } from 'lucide-react';
import { STUDIO_MEDIA_ASSETS } from '../data';
import type {
  AspectRatioOption,
  CameraMovementOption,
  GenerationJobRecord,
  MediaAssetItem,
  StudioProject,
} from '../types';
import { MotionCanvasStage } from './MotionCanvasStage';

interface ImageToVideoViewProps {
  mediaLibrary: MediaAssetItem[];
  initialImageAsset?: MediaAssetItem | null;
  onUploadMedia: (files: FileList) => Promise<void>;
  onLogJob: (job: GenerationJobRecord) => void;
  onSaveAsProject: (project: StudioProject) => void;
  onSendToEditor: (project: StudioProject) => void;
}

const ANIMATION_CAMERAS: CameraMovementOption[] = [
  'Slow Push In',
  'Zoom Out',
  'Orbit Pan',
  'Tilt Up',
  '3D Parallax Drift',
  'Drone Reveal',
];

const ANIMATION_STYLES = [
  'Subtle Ambient Motion',
  'Cinematic Slow-Mo',
  'Dynamic Commercial Punch',
  'Smooth Looping Parallax',
];

export function ImageToVideoView({
  mediaLibrary,
  initialImageAsset,
  onUploadMedia,
  onLogJob,
  onSaveAsProject,
  onSendToEditor,
}: ImageToVideoViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imageAssets = mediaLibrary.filter((m) => m.kind === 'image' && Boolean(m.url));

  const [selectedImageUrl, setSelectedImageUrl] = useState<string>(
    initialImageAsset?.url || imageAssets[0]?.url || STUDIO_MEDIA_ASSETS.heroBackdrop
  );
  const [selectedImageName, setSelectedImageName] = useState<string>(
    initialImageAsset?.name || imageAssets[0]?.name || 'Cinema Stage Backdrop'
  );

  useEffect(() => {
    if (initialImageAsset?.url) {
      setSelectedImageUrl(initialImageAsset.url);
      setSelectedImageName(initialImageAsset.name);
    }
  }, [initialImageAsset]);
  const [animationPrompt, setAnimationPrompt] = useState(
    'Subtle lens push in with atmospheric light shimmer across foreground hardware.'
  );
  const [cameraMovement, setCameraMovement] = useState<CameraMovementOption>('3D Parallax Drift');
  const [animationStyle, setAnimationStyle] = useState(ANIMATION_STYLES[0]);
  const [durationSec, setDurationSec] = useState<number>(5);
  const [aspectRatio, setAspectRatio] = useState<AspectRatioOption>('16:9');
  const [isGenerating, setIsGenerating] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const handleLocalFile = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    const objectUrl = URL.createObjectURL(file);
    setSelectedImageUrl(objectUrl);
    setSelectedImageName(file.name);
    await onUploadMedia(files);
  };

  const buildProject = (): StudioProject => {
    const now = new Date().toISOString();
    return {
      id: `proj-i2v-${Date.now()}`,
      name: `${selectedImageName} Motion`,
      category: 'Image to Video',
      aspectRatio,
      durationSec,
      thumbnailUrl: selectedImageUrl,
      mood: 'Dark Dramatic',
      musicTrack: 'Cinematic Pulse',
      musicVolumePct: 22,
      voiceLanguage: 'english',
      voiceGender: 'male',
      voiceSpeed: 1,
      createdAt: now,
      updatedAt: now,
      scenes: [
        {
          id: `sc-${Date.now()}`,
          index: 1,
          title: selectedImageName,
          narration: animationPrompt,
          visualPrompt: `${animationStyle} · ${cameraMovement}`,
          imagePrompt: selectedImageName,
          videoPrompt: animationPrompt,
          durationSec,
          trimStartSec: 0,
          trimEndSec: durationSec,
          transition: 'Crossfade',
          effect: 'Vignette',
          mediaUrl: selectedImageUrl,
          overlayText: '',
        },
      ],
      subtitles: [],
      overlays: [],
    };
  };

  const handleGenerate = async () => {
    setIsGenerating(true);
    setStatusNotice(null);
    await new Promise((r) => setTimeout(r, 500));
    setIsGenerating(false);
    setStatusNotice(
      `Interactive ${cameraMovement} preview ready on your selected still image. Connect Google Veo or Kling AI in Settings for server-side cloud motion synthesis.`
    );
    onLogJob({
      id: `job-${Date.now()}`,
      kind: 'image-to-video',
      title: `${selectedImageName} (${cameraMovement})`,
      model: 'Local Image-to-Motion Demo',
      status: 'demo-ready',
      isDemo: true,
      aspectRatio,
      durationSec,
      createdAt: new Date().toISOString(),
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold text-[#A78BFA]">AI Creation Suite</p>
        <h1 className="text-2xl font-bold text-white">Image to Video</h1>
        <p className="text-sm text-white/60">
          Upload any still photograph or choose from your Media Library, then animate it with camera motion controls.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="techman-glass rounded-2xl p-5 sm:p-6 xl:col-span-5 space-y-5">
          {/* Upload Image */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-white/85">Source Image</span>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                void handleLocalFile(e.target.files);
                e.target.value = '';
              }}
            />
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-white/15 bg-white/8 px-4 py-2 text-xs font-semibold text-white hover:bg-white/14 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Upload Image</span>
              </button>
              <span className="truncate text-xs text-white/60">{selectedImageName}</span>
            </div>

            {imageAssets.length > 0 && (
              <div className="grid grid-cols-4 gap-2 pt-1">
                {imageAssets.slice(0, 8).map((asset) => {
                  const active = selectedImageUrl === asset.url;
                  return (
                    <button
                      key={asset.id}
                      type="button"
                      onClick={() => {
                        setSelectedImageUrl(asset.url);
                        setSelectedImageName(asset.name);
                      }}
                      className={`overflow-hidden rounded-lg border transition-all cursor-pointer ${
                        active ? 'border-[#3B82F6] ring-1 ring-[#3B82F6]' : 'border-white/10 opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={asset.url}
                        alt={asset.name}
                        referrerPolicy="no-referrer"
                        className="h-14 w-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="i2v-prompt" className="block text-xs font-medium text-white/75">
              Animation Prompt
            </label>
            <textarea
              id="i2v-prompt"
              rows={3}
              value={animationPrompt}
              onChange={(e) => setAnimationPrompt(e.target.value)}
              className="w-full rounded-xl border border-white/12 bg-[#101114] p-3 text-xs text-white focus:border-[#3B82F6] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="i2v-camera" className="block text-xs font-medium text-white/75">
                Camera Movement
              </label>
              <select
                id="i2v-camera"
                value={cameraMovement}
                onChange={(e) => setCameraMovement(e.target.value as CameraMovementOption)}
                className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white focus:border-[#3B82F6] focus:outline-none"
              >
                {ANIMATION_CAMERAS.map((cam) => (
                  <option key={cam} value={cam}>
                    {cam}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="i2v-style" className="block text-xs font-medium text-white/75">
                Animation Style
              </label>
              <select
                id="i2v-style"
                value={animationStyle}
                onChange={(e) => setAnimationStyle(e.target.value)}
                className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white focus:border-[#3B82F6] focus:outline-none"
              >
                {ANIMATION_STYLES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-white/75">Duration ({durationSec}s)</span>
              <input
                type="range"
                min={3}
                max={12}
                step={1}
                value={durationSec}
                onChange={(e) => setDurationSec(Number(e.target.value))}
                className="techman-range w-full"
              />
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-white/75">Aspect Ratio</span>
              <div className="grid grid-cols-3 gap-1.5">
                {(['16:9', '9:16', '1:1'] as AspectRatioOption[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setAspectRatio(r)}
                    className={`rounded-md border py-1.5 font-mono text-xs cursor-pointer ${
                      aspectRatio === r
                        ? 'border-[#3B82F6] bg-[#3B82F6]/18 text-white font-semibold'
                        : 'border-white/10 bg-[#101114] text-white/60'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={isGenerating}
            onClick={handleGenerate}
            className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#3B82F6] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#2563EB] disabled:opacity-60 cursor-pointer"
          >
            {isGenerating ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{isGenerating ? 'Preparing Motion Preview…' : 'Generate Video'}</span>
          </button>

          {statusNotice && (
            <p className="rounded-xl border border-[#7C3AED]/30 bg-[#7C3AED]/10 p-3 text-xs text-white/80">
              {statusNotice}
            </p>
          )}
        </section>

        <section className="techman-surface rounded-2xl p-5 sm:p-6 xl:col-span-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 pb-3">
            <div className="flex items-center gap-2">
              <ImageIcon className="h-4 w-4 text-[#A78BFA]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-white">Animated Frame Monitor</h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onSaveAsProject(buildProject())}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10 cursor-pointer whitespace-nowrap"
              >
                <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save Project</span>
              </button>
              <button
                type="button"
                onClick={() => onSendToEditor(buildProject())}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#7C3AED] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#6D28D9] cursor-pointer whitespace-nowrap"
              >
                <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Open in Editor</span>
              </button>
            </div>
          </div>

          <MotionCanvasStage
            aspectRatio={aspectRatio}
            durationSec={durationSec}
            imageUrl={selectedImageUrl}
            cameraMovement={cameraMovement}
            subtitleText={animationPrompt}
            mood="Dark Dramatic"
            isDemoPreview
            previewBadgeLabel={`Demo motion preview · ${animationStyle}`}
          />
        </section>
      </div>
    </div>
  );
}
