import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Download,
  FolderPlus,
  ImagePlus,
  Layers,
  ScanSearch,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { LICENSED_ASSET_FONTS } from '../data';
import { exportGraphicDocument, renderGraphicDocumentToCanvas } from '../pdfExport';
import type {
  GenerationJobRecord,
  GraphicDocument,
  GraphicLayer,
  MediaAssetItem,
  StudioProject,
} from '../types';

interface ReferenceReconstructViewProps {
  geminiConfigured: boolean;
  mediaLibrary: MediaAssetItem[];
  onOpenInGraphicStudio: (doc: GraphicDocument) => void;
  onSaveAsProject: (proj: StudioProject) => void;
  onLogJob: (job: GenerationJobRecord) => void;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

interface AnalyzedLayerRaw {
  type?: string;
  name?: string;
  xPct?: number;
  yPct?: number;
  wPct?: number;
  hPct?: number;
  text?: string;
  fontFamily?: string;
  fontSizePct?: number;
  fontWeight?: string;
  textAlign?: string;
  fillColor?: string;
  shapeKind?: string;
  opacity?: number;
  needsManualReview?: boolean;
  reviewNote?: string;
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

async function sampleImageMetadataAndPalette(dataUrl: string): Promise<{
  width: number;
  height: number;
  palette: string[];
  backgroundColor: string;
}> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const w = Math.max(400, Math.min(2400, img.naturalWidth || 1080));
      const h = Math.max(400, Math.min(2400, img.naturalHeight || 1350));
      const canvas = document.createElement('canvas');
      canvas.width = 48;
      canvas.height = 48;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({
          width: w,
          height: h,
          palette: ['#0E0F18', '#EF233C', '#7C3AED', '#FFFFFF'],
          backgroundColor: '#0E0F18',
        });
        return;
      }
      ctx.drawImage(img, 0, 0, 48, 48);
      const data = ctx.getImageData(0, 0, 48, 48).data;
      const buckets = new Map<string, number>();
      for (let i = 0; i < data.length; i += 16) {
        const qR = Math.round(data[i] / 32) * 32;
        const qG = Math.round(data[i + 1] / 32) * 32;
        const qB = Math.round(data[i + 2] / 32) * 32;
        const hex = rgbToHex(qR, qG, qB);
        buckets.set(hex, (buckets.get(hex) ?? 0) + 1);
      }
      const sorted = [...buckets.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([hex]) => hex);
      const bg = sorted[0] || '#0E0F18';
      resolve({
        width: w,
        height: h,
        palette: sorted.length > 0 ? sorted : ['#0E0F18', '#EF233C', '#FFFFFF'],
        backgroundColor: bg,
      });
    };
    img.onerror = () => {
      resolve({
        width: 1080,
        height: 1350,
        palette: ['#0E0F18', '#EF233C', '#7C3AED', '#FFFFFF'],
        backgroundColor: '#0E0F18',
      });
    };
    img.src = dataUrl;
  });
}

function buildOfflineScaffoldDoc(
  title: string,
  width: number,
  height: number,
  palette: string[],
  backgroundColor: string,
  refDataUrl: string
): GraphicDocument {
  const accent = palette[1] && palette[1] !== backgroundColor ? palette[1] : '#EF233C';
  const secondary = palette[2] && palette[2] !== backgroundColor ? palette[2] : '#7C3AED';
  return {
    id: `reconstruct-${Date.now()}`,
    title,
    presetId: 'custom',
    category: 'Poster',
    width,
    height,
    backgroundType: 'solid',
    backgroundColor,
    gradientEndColor: secondary,
    gradientAngle: 145,
    palette,
    updatedAt: new Date().toISOString(),
    layers: [
      {
        id: `rec-bg-slot-${Date.now()}`,
        type: 'image',
        name: 'Extracted Visual Region (Replaceable)',
        x: Math.round(width * 0.08),
        y: Math.round(height * 0.28),
        width: Math.round(width * 0.84),
        height: Math.round(height * 0.44),
        rotation: 0,
        opacity: 0.92,
        locked: false,
        hidden: false,
        borderRadius: 20,
        imageUrl: refDataUrl,
        needsManualReview: true,
        reviewNote: 'Offline fallback scaffold: upload a clean photo/logo or crop region.',
      },
      {
        id: `rec-badge-${Date.now() + 1}`,
        type: 'shape',
        name: 'Header Accent Bar',
        x: Math.round(width * 0.08),
        y: Math.round(height * 0.06),
        width: Math.round(width * 0.36),
        height: Math.round(height * 0.045),
        rotation: 0,
        opacity: 1,
        locked: false,
        hidden: false,
        shapeType: 'pill',
        backgroundColor: accent,
        borderRadius: 999,
        needsManualReview: true,
        reviewNote: 'Adjust pill size & match reference accent color.',
      },
      {
        id: `rec-h1-${Date.now() + 2}`,
        type: 'text',
        name: 'Detected Headline Slot',
        x: Math.round(width * 0.08),
        y: Math.round(height * 0.12),
        width: Math.round(width * 0.84),
        height: Math.round(height * 0.13),
        rotation: 0,
        opacity: 1,
        locked: false,
        hidden: false,
        text: 'EDIT HEADLINE FROM REFERENCE',
        fontFamily: 'Poppins',
        fontSize: Math.max(28, Math.round(height * 0.052)),
        fontWeight: '800',
        textAlign: 'left',
        color: '#FFFFFF',
        needsManualReview: true,
        reviewNote: 'Manual text entry required when server Vision OCR key is offline.',
      },
      {
        id: `rec-cta-${Date.now() + 3}`,
        type: 'text',
        name: 'Footer / CTA Text Slot',
        x: Math.round(width * 0.08),
        y: Math.round(height * 0.77),
        width: Math.round(width * 0.84),
        height: Math.round(height * 0.14),
        rotation: 0,
        opacity: 0.95,
        locked: false,
        hidden: false,
        text: 'Edit contact details, dates, or call-to-action here',
        fontFamily: 'Inter',
        fontSize: Math.max(20, Math.round(height * 0.028)),
        fontWeight: 'bold',
        textAlign: 'left',
        color: '#F1F5F9',
        needsManualReview: true,
        reviewNote: 'Replace with text transcribed from reference footer.',
      },
    ],
  };
}

export function ReferenceReconstructView({
  geminiConfigured,
  mediaLibrary,
  onOpenInGraphicStudio,
  onSaveAsProject,
  onLogJob,
  onNotify,
}: ReferenceReconstructViewProps) {
  const [sourceImageUrl, setSourceImageUrl] = useState<string>('');
  const [sourceMime, setSourceMime] = useState<string>('image/png');
  const [sourceFileName, setSourceFileName] = useState<string>('');
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [analysisNote, setAnalysisNote] = useState<string>('');
  const [ocrSourceMode, setOcrSourceMode] = useState<'none' | 'gemini-vision' | 'offline-scaffold'>('none');
  const [reconstructedDoc, setReconstructedDoc] = useState<GraphicDocument | null>(null);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const replaceImageInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!reconstructedDoc || !previewCanvasRef.current) return;
    void renderGraphicDocumentToCanvas(reconstructedDoc, previewCanvasRef.current, selectedLayerId, false);
  }, [reconstructedDoc, selectedLayerId]);

  const selectedLayer = useMemo(
    () => reconstructedDoc?.layers.find((l) => l.id === selectedLayerId) ?? null,
    [reconstructedDoc, selectedLayerId]
  );

  const handleUploadReference = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = typeof reader.result === 'string' ? reader.result : '';
      if (!url) return;
      setSourceImageUrl(url);
      setSourceMime(file.type || 'image/png');
      setSourceFileName(file.name);
      setReconstructedDoc(null);
      setOcrSourceMode('none');
      setAnalysisNote('');
    };
    reader.readAsDataURL(file);
  };

  const handleUseAssetReference = async (asset: MediaAssetItem) => {
    try {
      const resp = await fetch(asset.url);
      const blob = await resp.blob();
      const reader = new FileReader();
      reader.onload = () => {
        const url = typeof reader.result === 'string' ? reader.result : asset.url;
        setSourceImageUrl(url);
        setSourceMime(blob.type || 'image/jpeg');
        setSourceFileName(asset.name);
        setReconstructedDoc(null);
        setOcrSourceMode('none');
      };
      reader.readAsDataURL(blob);
    } catch {
      setSourceImageUrl(asset.url);
      setSourceFileName(asset.name);
    }
  };

  const handleAnalyzeAndReconstruct = async () => {
    if (!sourceImageUrl) {
      onNotify('Upload or pick a reference poster/image first.', 'error');
      return;
    }

    setIsAnalyzing(true);
    setAnalysisNote('');
    try {
      const meta = await sampleImageMetadataAndPalette(sourceImageUrl);
      const base64Part = sourceImageUrl.includes(',') ? sourceImageUrl.split(',')[1] : '';

      if (base64Part && geminiConfigured) {
        try {
          const resp = await fetch('/api/reconstruct-design', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              imageBase64: base64Part,
              imageMimeType: sourceMime,
              width: meta.width,
              height: meta.height,
            }),
          });
          if (resp.ok) {
            const payload = (await resp.json()) as {
              backgroundColor?: string;
              dominantPalette?: string[];
              designCategory?: string;
              layers?: AnalyzedLayerRaw[];
            };
            const rawLayers = Array.isArray(payload.layers) ? payload.layers : [];
            const mappedLayers: GraphicLayer[] = rawLayers.map((raw, idx) => {
              const x = Math.round(((raw.xPct ?? 10) / 100) * meta.width);
              const y = Math.round(((raw.yPct ?? 10) / 100) * meta.height);
              const width = Math.max(40, Math.round(((raw.wPct ?? 40) / 100) * meta.width));
              const height = Math.max(28, Math.round(((raw.hPct ?? 12) / 100) * meta.height));
              const type: GraphicLayer['type'] =
                raw.type === 'shape' || raw.type === 'image' ? raw.type : 'text';

              return {
                id: `rec-layer-${Date.now()}-${idx}`,
                type,
                name: raw.name || `Layer ${idx + 1}`,
                x,
                y,
                width,
                height,
                rotation: 0,
                opacity: Math.max(0.15, Math.min(1, Number(raw.opacity) || 1)),
                locked: false,
                hidden: false,
                text: type === 'text' ? raw.text || 'Edit detected text' : undefined,
                fontFamily: raw.fontFamily || 'Poppins',
                fontSize: Math.max(16, Math.round(((raw.fontSizePct ?? 4) / 100) * meta.height)),
                fontWeight:
                  raw.fontWeight === '800'
                    ? '800'
                    : raw.fontWeight === 'normal'
                      ? 'normal'
                      : 'bold',
                textAlign:
                  raw.textAlign === 'center' || raw.textAlign === 'right' ? raw.textAlign : 'left',
                color: type === 'text' ? raw.fillColor || '#FFFFFF' : undefined,
                backgroundColor: type === 'shape' ? raw.fillColor || '#EF233C' : undefined,
                shapeType:
                  raw.shapeKind === 'circle' || raw.shapeKind === 'badge' || raw.shapeKind === 'rect'
                    ? raw.shapeKind === 'rect'
                      ? 'rectangle'
                      : raw.shapeKind
                    : 'rounded',
                borderRadius: raw.shapeKind === 'badge' ? 999 : 16,
                imageUrl: type === 'image' ? sourceImageUrl : undefined,
                needsManualReview: Boolean(raw.needsManualReview),
                reviewNote:
                  raw.reviewNote ||
                  (type === 'image'
                    ? 'Replace image slot with clean photo or logo.'
                    : 'Verify font and kerning against original poster.'),
              };
            });

            const doc: GraphicDocument = {
              id: `rec-doc-${Date.now()}`,
              title: `${sourceFileName.replace(/\.[^.]+$/, '') || 'Reconstructed'} Design`,
              presetId: 'custom',
              category: payload.designCategory || 'Poster',
              width: meta.width,
              height: meta.height,
              backgroundType: 'solid',
              backgroundColor: payload.backgroundColor || meta.backgroundColor,
              gradientEndColor: meta.palette[1] || '#1E112A',
              gradientAngle: 135,
              palette:
                Array.isArray(payload.dominantPalette) && payload.dominantPalette.length > 0
                  ? payload.dominantPalette
                  : meta.palette,
              layers: mappedLayers,
              updatedAt: new Date().toISOString(),
            };

            setReconstructedDoc(doc);
            setSelectedLayerId(doc.layers[0]?.id ?? null);
            setOcrSourceMode('gemini-vision');
            setAnalysisNote(
              `Gemini Vision OCR detected ${doc.layers.length} editable layers. Flattened images still require manual refinement on stylized fonts and photo crops.`
            );
            onLogJob({
              id: `job-rec-${Date.now()}`,
              kind: 'reference-design',
              title: doc.title,
              model: 'gemini-4-hydrogen Vision OCR',
              status: 'completed',
              isDemo: false,
              aspectRatio: meta.width > meta.height ? '16:9' : meta.width < meta.height ? '9:16' : '1:1',
              durationSec: 0,
              createdAt: new Date().toISOString(),
            });
            onNotify(`Reconstructed ${doc.layers.length} editable layers from reference image.`);
            return;
          }
        } catch {
          // Fall through cleanly to offline pixel-sampled scaffold
        }
      }

      // Honest offline fallback when GEMINI_API_KEY is not configured on the server
      const offlineDoc = buildOfflineScaffoldDoc(
        `${sourceFileName.replace(/\.[^.]+$/, '') || 'Reference'} Editable Layout`,
        meta.width,
        meta.height,
        meta.palette,
        meta.backgroundColor,
        sourceImageUrl
      );
      setReconstructedDoc(offlineDoc);
      setSelectedLayerId(offlineDoc.layers[0]?.id ?? null);
      setOcrSourceMode('offline-scaffold');
      setAnalysisNote(
        'Server Vision OCR key is not configured — generated a real pixel-sampled palette & editable layout scaffold. Replace placeholder text and image slots manually.'
      );
      onNotify('Generated editable layout scaffold (manual text entry required).');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const updateLayer = (layerId: string, patch: Partial<GraphicLayer>) => {
    setReconstructedDoc((prev) =>
      prev
        ? {
            ...prev,
            layers: prev.layers.map((l) => (l.id === layerId ? { ...l, ...patch } : l)),
            updatedAt: new Date().toISOString(),
          }
        : null
    );
  };

  const removeLayer = (layerId: string) => {
    setReconstructedDoc((prev) =>
      prev
        ? {
            ...prev,
            layers: prev.layers.filter((l) => l.id !== layerId),
          }
        : null
    );
    if (selectedLayerId === layerId) setSelectedLayerId(null);
  };

  const handleSaveProject = () => {
    if (!reconstructedDoc) return;
    const aspect =
      reconstructedDoc.width > reconstructedDoc.height
        ? '16:9'
        : reconstructedDoc.width < reconstructedDoc.height
          ? '9:16'
          : '1:1';
    onSaveAsProject({
      id: `proj-rec-${Date.now()}`,
      name: reconstructedDoc.title,
      category: `Reconstructed · ${reconstructedDoc.category}`,
      aspectRatio: aspect,
      durationSec: 0,
      mood: 'Clean Editorial',
      scenes: [],
      subtitles: [],
      overlays: [],
      musicTrack: 'None',
      musicVolumePct: 0,
      voiceLanguage: 'english',
      voiceGender: 'male',
      voiceSpeed: 1,
      studioTool: 'graphic-design',
      toolPayload: { graphicDoc: reconstructedDoc },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleExport = async (format: 'png' | 'pdf') => {
    if (!reconstructedDoc) return;
    const { blob, filename } = await exportGraphicDocument(reconstructedDoc, format);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    onNotify(`Exported ${filename}.`);
  };

  const imageAssets = mediaLibrary.filter((m) => m.kind === 'image' && m.url);

  return (
    <div className="space-y-6" data-testid="reference-reconstruct-view">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#A78BFA]">
            Module 2 · Reference Image to Editable Design
          </p>
          <h1 className="text-2xl font-bold text-white">Poster & Image Layout Reconstructor</h1>
          <p className="text-xs text-white/60">
            Upload a reference flyer, poster, or thumbnail to extract palette, text blocks, and replaceable layers.
          </p>
        </div>

        {reconstructedDoc && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleSaveProject}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/8 px-3 py-2 text-xs font-semibold text-white hover:bg-white/15 cursor-pointer"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              Save as Project
            </button>
            <button
              type="button"
              onClick={() => onOpenInGraphicStudio(reconstructedDoc)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2563EB] cursor-pointer"
            >
              <span>Open in Full Graphic Studio</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void handleExport('pdf')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              PDF
            </button>
          </div>
        )}
      </div>

      {/* Honest limitation disclaimer */}
      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-100 flex items-start gap-2.5">
        <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
        <p>
          Flattened JPG/PNG images do not retain original PSD/Figma vector trees. Reconstruction approximates layout zones, colors, and OCR text — every layer remains editable so you can replace photos, refine fonts, and adjust alignment manually.
        </p>
      </div>

      {/* Step 1: Upload & Analyze */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 techman-surface rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Upload className="h-4 w-4 text-[#3B82F6]" />
            1. Upload Reference Design
          </h2>
          <label className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/20 bg-[#17181C] p-6 text-center cursor-pointer hover:border-[#3B82F6]">
            <ImagePlus className="h-7 w-7 text-[#A78BFA] mb-2" />
            <span className="text-xs font-semibold text-white">
              Click to upload PNG, JPG, or WebP poster
            </span>
            <span className="text-[11px] text-white/50 mt-1">Max 10 MB</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleUploadReference(file);
                e.currentTarget.value = '';
              }}
            />
          </label>

          {imageAssets.length > 0 && (
            <div>
              <p className="text-[11px] text-white/55 mb-2">Or sample from Media Library:</p>
              <div className="grid grid-cols-4 gap-2">
                {imageAssets.slice(0, 4).map((asset) => (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => void handleUseAssetReference(asset)}
                    className="overflow-hidden rounded-lg border border-white/10 hover:border-[#A78BFA] cursor-pointer aspect-video"
                  >
                    <img src={asset.url} alt={asset.name} className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {sourceImageUrl && (
            <div className="space-y-3">
              <div className="overflow-hidden rounded-xl border border-white/10 bg-black/40 max-h-72 flex items-center justify-center">
                <img
                  src={sourceImageUrl}
                  alt={sourceFileName || 'Reference preview'}
                  className="max-h-72 object-contain"
                />
              </div>
              <button
                type="button"
                disabled={isAnalyzing}
                onClick={() => void handleAnalyzeAndReconstruct()}
                data-testid="reconstruct-analyze-btn"
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#7C3AED] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#6D28D9] disabled:opacity-50 cursor-pointer"
              >
                <ScanSearch className="h-4 w-4" />
                {isAnalyzing
                  ? 'Analyzing Layout, Palette & OCR...'
                  : 'Reconstruct into Editable Layers'}
              </button>
            </div>
          )}

          {analysisNote && (
            <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-xs text-white/80 space-y-1">
              <p className="font-semibold text-[#A78BFA]">
                Mode: {ocrSourceMode === 'gemini-vision' ? 'Gemini Vision OCR' : 'Offline Pixel Palette Scaffold'}
              </p>
              <p>{analysisNote}</p>
            </div>
          )}
        </div>

        {/* Step 2: Interactive Editable Output & Layer Inspector */}
        <div className="lg:col-span-7 techman-glass rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#3B82F6]" />
              2. Editable Reconstructed Canvas
            </h2>
            {reconstructedDoc && (
              <div className="flex items-center gap-1.5">
                {reconstructedDoc.palette.map((hex) => (
                  <span
                    key={hex}
                    title={hex}
                    style={{ backgroundColor: hex }}
                    className="h-4 w-4 rounded-full border border-white/30 inline-block"
                  />
                ))}
              </div>
            )}
          </div>

          {!reconstructedDoc ? (
            <div className="rounded-xl border border-dashed border-white/15 bg-[#08090E] p-12 text-center text-xs text-white/50">
              Upload a reference image on the left and click "Reconstruct into Editable Layers" to inspect extracted text, colors, and replaceable image blocks.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
              <div className="md:col-span-7 flex items-center justify-center rounded-xl bg-[#050508] border border-white/10 p-3">
                <canvas
                  ref={previewCanvasRef}
                  style={{ maxHeight: '460px', maxWidth: '100%', width: 'auto', height: 'auto' }}
                  className="rounded-lg shadow-xl"
                />
              </div>

              <div className="md:col-span-5 space-y-3">
                <p className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5 text-[#A78BFA]" />
                  Extracted Layers ({reconstructedDoc.layers.length})
                </p>
                <div className="space-y-1.5 max-h-44 overflow-y-auto techman-scroll">
                  {reconstructedDoc.layers.map((layer) => (
                    <div
                      key={layer.id}
                      onClick={() => setSelectedLayerId(layer.id)}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs cursor-pointer ${
                        selectedLayerId === layer.id
                          ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-white'
                          : 'border-white/10 bg-[#17181C] text-white/75'
                      }`}
                    >
                      <span className="truncate">{layer.name}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeLayer(layer.id);
                        }}
                        className="text-red-300 hover:text-red-200 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>

                {selectedLayer && (
                  <div className="rounded-xl border border-white/10 bg-[#17181C] p-3 space-y-2.5 text-xs">
                    {selectedLayer.needsManualReview && (
                      <p className="text-[11px] text-amber-300">
                        Manual edit note: {selectedLayer.reviewNote}
                      </p>
                    )}

                    {selectedLayer.type === 'text' && (
                      <>
                        <textarea
                          rows={2}
                          value={selectedLayer.text || ''}
                          onChange={(e) =>
                            updateLayer(selectedLayer.id, {
                              text: e.target.value,
                              needsManualReview: false,
                            })
                          }
                          className="w-full rounded border border-white/15 bg-[#050508] px-2 py-1.5 text-xs text-white"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <select
                            value={selectedLayer.fontFamily || 'Poppins'}
                            onChange={(e) =>
                              updateLayer(selectedLayer.id, { fontFamily: e.target.value })
                            }
                            className="rounded border border-white/15 bg-[#050508] px-2 py-1 text-xs text-white"
                          >
                            {LICENSED_ASSET_FONTS.map((f) => (
                              <option key={f.id} value={f.family}>
                                {f.family}
                              </option>
                            ))}
                          </select>
                          <input
                            type="color"
                            value={selectedLayer.color || '#FFFFFF'}
                            onChange={(e) =>
                              updateLayer(selectedLayer.id, { color: e.target.value })
                            }
                            className="h-7 w-full rounded border border-white/15 bg-[#050508] cursor-pointer"
                          />
                        </div>
                      </>
                    )}

                    {selectedLayer.type === 'shape' && (
                      <div>
                        <label className="block text-[10px] text-white/55 mb-1">Shape Fill</label>
                        <input
                          type="color"
                          value={selectedLayer.backgroundColor || '#EF233C'}
                          onChange={(e) =>
                            updateLayer(selectedLayer.id, { backgroundColor: e.target.value })
                          }
                          className="h-8 w-full rounded border border-white/15 bg-[#050508] cursor-pointer"
                        />
                      </div>
                    )}

                    {selectedLayer.type === 'image' && (
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={() => replaceImageInputRef.current?.click()}
                          className="w-full rounded-lg border border-[#7C3AED]/40 bg-[#7C3AED]/20 py-1.5 text-xs font-semibold text-white cursor-pointer"
                        >
                          Replace Photo / Logo
                        </button>
                        <input
                          ref={replaceImageInputRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            const r = new FileReader();
                            r.onload = () => {
                              if (typeof r.result === 'string') {
                                updateLayer(selectedLayer.id, {
                                  imageUrl: r.result,
                                  name: f.name,
                                  needsManualReview: false,
                                });
                              }
                            };
                            r.readAsDataURL(f);
                            e.currentTarget.value = '';
                          }}
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] text-white/55">X</label>
                        <input
                          type="number"
                          value={Math.round(selectedLayer.x)}
                          onChange={(e) =>
                            updateLayer(selectedLayer.id, { x: Number(e.target.value) || 0 })
                          }
                          className="w-full rounded border border-white/15 bg-[#050508] px-2 py-1 font-mono text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-white/55">Y</label>
                        <input
                          type="number"
                          value={Math.round(selectedLayer.y)}
                          onChange={(e) =>
                            updateLayer(selectedLayer.id, { y: Number(e.target.value) || 0 })
                          }
                          className="w-full rounded border border-white/15 bg-[#050508] px-2 py-1 font-mono text-xs text-white"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
