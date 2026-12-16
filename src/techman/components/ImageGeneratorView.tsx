import { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Film,
  FolderPlus,
  ImagePlus,
  Layers,
  Loader2,
  Upload,
  Wand2,
} from 'lucide-react';
import DOMPurify from 'dompurify';
import { STUDIO_MEDIA_ASSETS } from '../data';
import { downloadTextFile } from '../storage';
import type { GenerationJobRecord, MediaAssetItem } from '../types';

interface ImageGeneratorViewProps {
  geminiConfigured: boolean;
  mediaLibrary: MediaAssetItem[];
  onSaveToMediaLibrary: (name: string, dataUrlOrSvg: string, mimeType: string) => Promise<MediaAssetItem>;
  onSendToImageToVideo: (asset: MediaAssetItem) => void;
  onLogJob: (job: GenerationJobRecord) => void;
}

const IMAGE_STYLES = [
  'Cinematic Dark Keyframe',
  'Commercial Product Shot',
  'Editorial Portrait',
  'Architectural Concept',
  'Minimal Graphic Vector',
  'Tech Hardware Macro',
];

const ASPECT_OPTIONS = ['1:1', '16:9', '9:16', '4:3', '3:4'] as const;
const SIZE_OPTIONS = ['1K', '2K', '4K'] as const;

function sanitizeSvgMarkup(rawSvg: string): string {
  if (typeof rawSvg !== 'string') return '';
  return DOMPurify.sanitize(rawSvg.trim(), {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: ['script', 'foreignObject', 'iframe', 'object', 'embed', 'link', 'meta'],
  });
}

export function ImageGeneratorView({
  geminiConfigured,
  mediaLibrary,
  onSaveToMediaLibrary,
  onSendToImageToVideo,
  onLogJob,
}: ImageGeneratorViewProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [prompt, setPrompt] = useState(
    'A precision robotics engineering desk in dark matte obsidian lighting with crimson rim highlights, ultra-sharp commercial studio photography.'
  );
  const [stylePreset, setStylePreset] = useState(IMAGE_STYLES[0]);
  const [outputMode, setOutputMode] = useState<'image' | 'svg'>('image');
  const [aspectRatio, setAspectRatio] = useState<(typeof ASPECT_OPTIONS)[number]>('16:9');
  const [imageSize, setImageSize] = useState<(typeof SIZE_OPTIONS)[number]>('1K');
  const [transparentBg, setTransparentBg] = useState(false);

  const [refImageBase64, setRefImageBase64] = useState<string | null>(null);
  const [refImageMime, setRefImageMime] = useState<string>('image/png');
  const [refImageName, setRefImageName] = useState<string | null>(null);

  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [resultImageUrl, setResultImageUrl] = useState<string | null>(STUDIO_MEDIA_ASSETS.cyberWorkstation);
  const [resultSvg, setResultSvg] = useState<string | null>(null);
  const [isSamplePreview, setIsSamplePreview] = useState(true);
  const [savedAsset, setSavedAsset] = useState<MediaAssetItem | null>(null);

  const handleUploadReference = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    const reader = new FileReader();
    reader.onload = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = res.indexOf(',');
      if (commaIdx > -1) {
        setRefImageBase64(res.slice(commaIdx + 1));
        setRefImageMime(file.type || 'image/png');
        setRefImageName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGenerate = async () => {
    if (!prompt.trim() || prompt.trim().length < 4) {
      setErrorMessage('Enter an image prompt (at least 4 characters) before generating.');
      return;
    }

    setIsGenerating(true);
    setErrorMessage(null);
    setStatusMessage(null);
    setSavedAsset(null);

    try {
      const resp = await fetch('/api/layers/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: `${stylePreset}. ${prompt.trim()}`,
          mode: outputMode,
          aspectRatio,
          imageSize,
          transparent: transparentBg,
          ...(refImageBase64
            ? {
                sourceImageBase64: refImageBase64,
                sourceImageMimeType: refImageMime,
              }
            : {}),
        }),
      });

      const data = (await resp.json()) as {
        error?: string;
        imageDataUrl?: string;
        previewDataUrl?: string | null;
        svg?: string | null;
        note?: string;
      };

      if (!resp.ok) {
        throw new Error(data.error || 'Image generation failed on server.');
      }

      if (outputMode === 'svg') {
        setResultSvg(data.svg ? sanitizeSvgMarkup(data.svg) : null);
        setResultImageUrl(data.previewDataUrl || null);
      } else {
        setResultSvg(null);
        setResultImageUrl(data.imageDataUrl || null);
      }

      setIsSamplePreview(false);
      setStatusMessage(
        data.note || `Generated ${outputMode === 'svg' ? 'layered SVG' : `${imageSize} studio image`} (${aspectRatio}).`
      );

      onLogJob({
        id: `job-${Date.now()}`,
        kind: 'image',
        title: prompt.trim().slice(0, 48),
        model: 'Gemini Image Studio',
        status: 'completed',
        isDemo: false,
        aspectRatio: aspectRatio === '9:16' || aspectRatio === '1:1' ? aspectRatio : '16:9',
        durationSec: 0,
        createdAt: new Date().toISOString(),
        outputUrl: data.imageDataUrl || data.previewDataUrl || undefined,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to connect to image generation service.';
      setErrorMessage(
        `${msg} ${
          geminiConfigured
            ? 'Verify billing/quota in Settings > Secrets if using Nano Banana 3.'
            : 'Configure GEMINI_API_KEY in server secrets for live AI image generation.'
        }`
      );
      onLogJob({
        id: `job-${Date.now()}`,
        kind: 'image',
        title: prompt.trim().slice(0, 48),
        model: 'Gemini Image Studio',
        status: 'needs-provider',
        isDemo: true,
        aspectRatio: aspectRatio === '9:16' || aspectRatio === '1:1' ? aspectRatio : '16:9',
        durationSec: 0,
        createdAt: new Date().toISOString(),
        note: msg,
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveAsset = async (): Promise<MediaAssetItem | null> => {
    if (resultSvg) {
      const safeSvg = sanitizeSvgMarkup(resultSvg);
      const blob = new Blob([safeSvg], { type: 'image/svg+xml' });
      const dataUrl = URL.createObjectURL(blob);
      try {
        const item = await onSaveToMediaLibrary(
          `ai-svg-${Date.now()}.svg`,
          dataUrl,
          'image/svg+xml'
        );
        setSavedAsset(item);
        return item;
      } finally {
        URL.revokeObjectURL(dataUrl);
      }
    }
    if (resultImageUrl) {
      const item = await onSaveToMediaLibrary(
        `ai-image-${Date.now()}.png`,
        resultImageUrl,
        'image/png'
      );
      setSavedAsset(item);
      return item;
    }
    return null;
  };

  const handleDownload = () => {
    if (resultSvg) {
      downloadTextFile(`techman-graphic-${Date.now()}.svg`, resultSvg, 'image/svg+xml');
      return;
    }
    if (!resultImageUrl) return;
    const link = document.createElement('a');
    link.href = resultImageUrl;
    link.download = `techman-image-${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const libraryImages = mediaLibrary.filter((m) => m.kind === 'image' && Boolean(m.url)).slice(0, 4);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#3B82F6]">AI Visual Suite</p>
          <h1 className="text-2xl font-bold text-white">AI Image Generator</h1>
          <p className="text-sm text-white/60">
            Generate production stills, storyboard keyframes, and layered SVG graphics for Image-to-Video and scenes.
          </p>
        </div>
        <span className="font-mono text-xs text-white/55 tabular-nums">
          {outputMode.toUpperCase()} · {aspectRatio} · {imageSize}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Controls Column */}
        <section className="techman-glass rounded-2xl p-5 sm:p-6 xl:col-span-5 space-y-5">
          <div className="space-y-2">
            <label htmlFor="img-gen-prompt" className="block text-xs font-semibold text-white/85">
              Image Prompt
            </label>
            <textarea
              id="img-gen-prompt"
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Describe subject, composition, camera lens, lighting, and atmosphere..."
              className="w-full rounded-xl border border-white/12 bg-[#101114] p-3 text-sm text-white placeholder:text-white/35 focus:border-[#3B82F6] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="img-gen-style" className="block text-xs font-medium text-white/75">
                Visual Style
              </label>
              <select
                id="img-gen-style"
                value={stylePreset}
                onChange={(e) => setStylePreset(e.target.value)}
                className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white focus:border-[#3B82F6] focus:outline-none"
              >
                {IMAGE_STYLES.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-white/75">Output Format</span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setOutputMode('image')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-semibold cursor-pointer ${
                    outputMode === 'image'
                      ? 'border-[#3B82F6] bg-[#3B82F6]/18 text-white'
                      : 'border-white/10 bg-[#101114] text-white/65 hover:text-white'
                  }`}
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>Image</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOutputMode('svg')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-semibold cursor-pointer ${
                    outputMode === 'svg'
                      ? 'border-[#7C3AED] bg-[#7C3AED]/20 text-white'
                      : 'border-white/10 bg-[#101114] text-white/65 hover:text-white'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>SVG</span>
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-white/75">Aspect Ratio</span>
            <div className="grid grid-cols-5 gap-1.5">
              {ASPECT_OPTIONS.map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  onClick={() => setAspectRatio(ratio)}
                  className={`rounded-lg border py-1.5 font-mono text-xs cursor-pointer ${
                    aspectRatio === ratio
                      ? 'border-[#3B82F6] bg-[#3B82F6]/18 text-white font-semibold'
                      : 'border-white/10 bg-[#101114] text-white/65 hover:text-white'
                  }`}
                >
                  {ratio}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-white/75">Resolution Tier</span>
              <div className="grid grid-cols-3 gap-1.5">
                {SIZE_OPTIONS.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    disabled={outputMode === 'svg'}
                    onClick={() => setImageSize(sz)}
                    className={`rounded-lg border py-1.5 font-mono text-xs cursor-pointer disabled:opacity-45 ${
                      imageSize === sz
                        ? 'border-[#7C3AED] bg-[#7C3AED]/20 text-white font-semibold'
                        : 'border-white/10 bg-[#101114] text-white/65'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-end pb-1">
              <label className="flex items-center gap-2 text-xs text-white/80 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={outputMode === 'svg'}
                  checked={transparentBg}
                  onChange={(e) => setTransparentBg(e.target.checked)}
                  className="rounded border-white/20 bg-[#101114] accent-[#3B82F6]"
                />
                <span>Transparent cutout PNG</span>
              </label>
            </div>
          </div>

          {/* Optional Reference Image */}
          <div className="space-y-2 border-t border-white/8 pt-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-white/75">Reference Image (Optional)</span>
              {refImageName && (
                <button
                  type="button"
                  onClick={() => {
                    setRefImageBase64(null);
                    setRefImageName(null);
                  }}
                  className="text-[11px] text-[#3B82F6] hover:underline cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                handleUploadReference(e.target.files);
                e.target.value = '';
              }}
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Upload Reference</span>
              </button>
              <span className="truncate text-xs text-white/55">
                {refImageName || `${libraryImages.length} library assets available`}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={isGenerating}
            onClick={handleGenerate}
            data-testid="img-gen-submit"
            className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#3B82F6] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#2563EB] disabled:opacity-60 cursor-pointer"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Generating Visual…</span>
              </>
            ) : (
              <>
                <Wand2 className="h-4 w-4" />
                <span>Generate Image</span>
              </>
            )}
          </button>

          {errorMessage && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <p>{errorMessage}</p>
            </div>
          )}

          {statusMessage && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[#7C3AED]/35 bg-[#7C3AED]/10 p-3 text-xs text-white/85">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#A78BFA]" />
              <p>{statusMessage}</p>
            </div>
          )}
        </section>

        {/* Output Preview Column */}
        <section className="techman-surface rounded-2xl p-5 sm:p-6 xl:col-span-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-white">Visual Output Canvas</h2>
              <p className="text-xs text-white/50">
                {isSamplePreview
                  ? 'Starter reference frame — enter a prompt to generate new AI artwork'
                  : 'Generated artwork ready to save or animate'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10 cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download</span>
              </button>
              <button
                type="button"
                onClick={() => void handleSaveAsset()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10 cursor-pointer whitespace-nowrap"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                <span>{savedAsset ? 'Saved to Library' : 'Save to Library'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void handleSaveAsset().then((asset) => {
                    if (asset) onSendToImageToVideo(asset);
                  });
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#7C3AED] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#6D28D9] cursor-pointer whitespace-nowrap"
              >
                <Film className="h-3.5 w-3.5" />
                <span>Animate in Image to Video</span>
              </button>
            </div>
          </div>

          <div className="relative flex min-h-[380px] items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-[#050507] p-4">
            {isGenerating ? (
              <div className="flex flex-col items-center gap-3 text-white/70">
                <Loader2 className="h-8 w-8 animate-spin text-[#3B82F6]" />
                <p className="text-xs">Rendering visual composition…</p>
              </div>
            ) : resultSvg ? (
              <div
                className="max-h-[440px] w-full overflow-auto rounded-lg bg-white/5 p-3"
                dangerouslySetInnerHTML={{ __html: resultSvg }}
              />
            ) : resultImageUrl ? (
              <img
                src={resultImageUrl}
                alt={prompt || 'Generated AI visual'}
                referrerPolicy="no-referrer"
                className="max-h-[440px] w-auto max-w-full rounded-lg object-contain shadow-2xl"
              />
            ) : (
              <p className="text-xs text-white/50">No preview image loaded.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
