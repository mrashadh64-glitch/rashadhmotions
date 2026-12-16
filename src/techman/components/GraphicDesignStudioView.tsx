import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Copy,
  Crop,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FolderPlus,
  Grid,
  Group,
  ImagePlus,
  Layers,
  Lock,
  Palette,
  Plus,
  Redo2,
  Ruler,
  Shapes,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Ungroup,
  Unlock,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Loader2, Sparkles as SparklesIcon } from 'lucide-react';
import { useFirebaseAuth } from '../../firebase/FirebaseContext';
import { saveCloudProject } from '../../firebase/cloudSync';
import {
  applyClaudeDesignPatchToDocument,
  type ClaudeDesignPatchPayload,
} from '../claudeDesignPatch';
import {
  GRAPHIC_FORMAT_PRESETS,
  GRAPHIC_STARTER_TEMPLATES,
  LICENSED_ASSET_FONTS,
} from '../data';
import { exportGraphicDocument, renderGraphicDocumentToCanvas } from '../pdfExport';
import type {
  ExperienceMode,
  GenerationJobRecord,
  GraphicBlendMode,
  GraphicDocument,
  GraphicFormatPresetId,
  GraphicLayer,
  GraphicMaskShape,
  GraphicShapeType,
  MediaAssetItem,
  StudioProject,
} from '../types';

interface GraphicDesignStudioViewProps {
  activeProject: StudioProject;
  initialGraphicDoc?: GraphicDocument | null;
  mediaLibrary: MediaAssetItem[];
  experienceMode?: ExperienceMode;
  isUnlimitedPlan?: boolean;
  freeWatermarkDefault?: boolean;
  onCheckExportQuota?: () => boolean;
  onSaveAsProject: (proj: StudioProject) => void;
  onLogJob: (job: GenerationJobRecord) => void;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

function cloneDoc(doc: GraphicDocument): GraphicDocument {
  return JSON.parse(JSON.stringify(doc)) as GraphicDocument;
}

function resolveGraphicFromProject(
  project: StudioProject | undefined,
  explicitDoc?: GraphicDocument | null
): GraphicDocument {
  if (explicitDoc) return cloneDoc(explicitDoc);
  const payloadDoc = project?.toolPayload?.graphicDoc as GraphicDocument | undefined;
  if (payloadDoc && Array.isArray(payloadDoc.layers) && payloadDoc.width && payloadDoc.height) {
    return cloneDoc(payloadDoc);
  }
  return cloneDoc(GRAPHIC_STARTER_TEMPLATES[0]);
}

function toAspectBucket(w: number, h: number): '16:9' | '9:16' | '1:1' {
  const ratio = w / Math.max(1, h);
  if (ratio > 1.2) return '16:9';
  if (ratio < 0.85) return '9:16';
  return '1:1';
}

const DEFAULT_FILTERS = {
  brightness: 100,
  contrast: 100,
  saturate: 100,
  blur: 0,
  grayscale: 0,
  hueRotate: 0,
};

export function GraphicDesignStudioView({
  activeProject,
  initialGraphicDoc,
  mediaLibrary,
  experienceMode = 'beginner',
  isUnlimitedPlan = true,
  freeWatermarkDefault = false,
  onCheckExportQuota,
  onSaveAsProject,
  onLogJob,
  onNotify,
}: GraphicDesignStudioViewProps) {
  const { user } = useFirebaseAuth();

  const [docState, setDocState] = useState<GraphicDocument>(() =>
    resolveGraphicFromProject(activeProject, initialGraphicDoc)
  );
  const [undoStack, setUndoStack] = useState<GraphicDocument[]>([]);
  const [redoStack, setRedoStack] = useState<GraphicDocument[]>([]);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(
    () => docState.layers[docState.layers.length - 1]?.id ?? null
  );
  const [multiSelectedIds, setMultiSelectedIds] = useState<string[]>([]);
  const [showGrid, setShowGrid] = useState(false);
  const [showRulers, setShowRulers] = useState(experienceMode === 'advanced');
  const [showSnapGuides, setShowSnapGuides] = useState(true);
  const [canvasZoomPct, setCanvasZoomPct] = useState(100);
  const [showPhotoshopTools, setShowPhotoshopTools] = useState(experienceMode === 'advanced');
  const [addWatermark, setAddWatermark] = useState(freeWatermarkDefault && !isUnlimitedPlan);
  const [showDuplicateModal, setShowDuplicateModal] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // Claude Smart Design Review state
  const [showSmartReview, setShowSmartReview] = useState(false);
  const [smartReviewLang, setSmartReviewLang] = useState<'en' | 'ta'>('en');
  const [smartReviewGoal, setSmartReviewGoal] = useState('');
  const [runningSmartReview, setRunningSmartReview] = useState(false);
  const [smartReviewError, setSmartReviewError] = useState<string | null>(null);
  const [smartReviewResult, setSmartReviewResult] = useState<{
    analysis: {
      overallScore: number;
      strengths: string[];
      layoutWeaknesses: string[];
      extractedVisibleText: string[];
      typographySuggestions: string[];
      recommendedPalette: string[];
      imageReplacementIdeas: string[];
      summary: string;
    };
    editablePatch: ClaudeDesignPatchPayload | null;
    usage: { inputTokens: number; outputTokens: number; estimatedCostUsd: number };
    model: string;
  } | null>(null);

  // Batch Variation Quick-Replace State (Module 3)
  const [varTitle, setVarTitle] = useState('');
  const [varFindHeadline, setVarFindHeadline] = useState('');
  const [varReplaceHeadline, setVarReplaceHeadline] = useState('');
  const [varAccentColor, setVarAccentColor] = useState('#C6F432');
  const [varReplacementImage, setVarReplacementImage] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragRef = useRef<{
    layerId: string;
    groupId?: string;
    startCanvasX: number;
    startCanvasY: number;
    origPositions: Record<string, { x: number; y: number }>;
    origDocSnapshot: GraphicDocument;
    didMove: boolean;
  } | null>(null);

  // Sync incoming reconstructed doc or project switch
  useEffect(() => {
    if (initialGraphicDoc) {
      const next = cloneDoc(initialGraphicDoc);
      setDocState(next);
      setUndoStack([]);
      setRedoStack([]);
      setSelectedLayerId(next.layers[next.layers.length - 1]?.id ?? null);
    }
  }, [initialGraphicDoc]);

  useEffect(() => {
    const payloadDoc = activeProject?.toolPayload?.graphicDoc as GraphicDocument | undefined;
    if (!initialGraphicDoc && payloadDoc && payloadDoc.id !== docState.id) {
      setDocState(cloneDoc(payloadDoc));
      setUndoStack([]);
      setRedoStack([]);
      setSelectedLayerId(payloadDoc.layers[payloadDoc.layers.length - 1]?.id ?? null);
    }
  }, [activeProject.id]);

  // Debounced autosave of current graphic document draft
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem('techman_gd_draft_v1', JSON.stringify(docState));
      } catch {
        // Ignore quota errors
      }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [docState]);

  // Auto-open Photoshop controls when global mode changes
  useEffect(() => {
    setShowPhotoshopTools(experienceMode === 'advanced');
    setShowRulers(experienceMode === 'advanced');
  }, [experienceMode]);

  useEffect(() => {
    setAddWatermark(!isUnlimitedPlan && freeWatermarkDefault);
  }, [isUnlimitedPlan, freeWatermarkDefault]);

  // Render live HTML5 canvas stage
  useEffect(() => {
    if (!canvasRef.current) return;
    void renderGraphicDocumentToCanvas(docState, canvasRef.current, selectedLayerId, showGrid, {
      showSnapGuides,
    });
  }, [docState, selectedLayerId, showGrid, showSnapGuides]);

  const commitChange = useCallback(
    (updater: (prev: GraphicDocument) => GraphicDocument, recordHistory = true) => {
      setDocState((prev) => {
        if (recordHistory) {
          setUndoStack((u) => [...u.slice(-24), cloneDoc(prev)]);
          setRedoStack([]);
        }
        return { ...updater(prev), updatedAt: new Date().toISOString() };
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const prevDoc = undoStack[undoStack.length - 1];
    setUndoStack((u) => u.slice(0, -1));
    setRedoStack((r) => [...r, cloneDoc(docState)]);
    setDocState(prevDoc);
  }, [undoStack, docState]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const nextDoc = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, cloneDoc(docState)]);
    setDocState(nextDoc);
  }, [redoStack, docState]);

  const selectedLayer = useMemo(
    () => docState.layers.find((l) => l.id === selectedLayerId) ?? null,
    [docState.layers, selectedLayerId]
  );

  const updateSelectedLayer = (patch: Partial<GraphicLayer>, recordHistory = true) => {
    if (!selectedLayer) return;
    commitChange(
      (prev) => ({
        ...prev,
        layers: prev.layers.map((l) => (l.id === selectedLayer.id ? { ...l, ...patch } : l)),
      }),
      recordHistory
    );
  };

  const handleApplyPreset = (presetId: GraphicFormatPresetId) => {
    const preset = GRAPHIC_FORMAT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    commitChange((prev) => ({
      ...prev,
      presetId: preset.id,
      category: preset.category,
      width: preset.width,
      height: preset.height,
    }));
    onNotify(`Canvas resized to ${preset.label} (${preset.width}×${preset.height}).`);
  };

  const handleLoadTemplate = (tpl: GraphicDocument) => {
    const next = cloneDoc({ ...tpl, id: `design-${Date.now()}` });
    setUndoStack((u) => [...u.slice(-24), cloneDoc(docState)]);
    setRedoStack([]);
    setDocState(next);
    setSelectedLayerId(next.layers[next.layers.length - 1]?.id ?? null);
    onNotify(`Loaded template "${tpl.title}".`);
  };

  const handleAddTextLayer = () => {
    const id = `txt-${Date.now()}`;
    const newLayer: GraphicLayer = {
      id,
      type: 'text',
      name: 'New Headline',
      x: Math.round(docState.width * 0.1),
      y: Math.round(docState.height * 0.42),
      width: Math.round(docState.width * 0.8),
      height: Math.round(docState.height * 0.14),
      rotation: 0,
      opacity: 1,
      locked: false,
      hidden: false,
      text: 'EDIT YOUR TEXT HERE',
      fontFamily: 'Poppins',
      fontSize: Math.max(28, Math.round(docState.height * 0.048)),
      fontWeight: '800',
      textAlign: 'center',
      color: '#FFFFFF',
    };
    commitChange((prev) => ({ ...prev, layers: [...prev.layers, newLayer] }));
    setSelectedLayerId(id);
  };

  const handleAddShapeLayer = (shapeType: GraphicShapeType = 'rounded') => {
    const id = `shp-${Date.now()}`;
    const newLayer: GraphicLayer = {
      id,
      type: 'shape',
      name: `Shape (${shapeType})`,
      x: Math.round(docState.width * 0.2),
      y: Math.round(docState.height * 0.35),
      width: Math.round(docState.width * 0.6),
      height: Math.round(docState.height * 0.18),
      rotation: 0,
      opacity: 0.95,
      locked: false,
      hidden: false,
      shapeType,
      backgroundColor: '#EF233C',
      borderColor: '#FFFFFF',
      borderWidth: 0,
      borderRadius: shapeType === 'pill' ? 999 : 20,
    };
    commitChange((prev) => ({ ...prev, layers: [...prev.layers, newLayer] }));
    setSelectedLayerId(id);
  };

  const handleAddImageUrlLayer = (url: string, label = 'Uploaded Graphic') => {
    const id = `img-${Date.now()}`;
    const sizeW = Math.round(docState.width * 0.48);
    const sizeH = Math.round(sizeW * 0.75);
    const newLayer: GraphicLayer = {
      id,
      type: 'image',
      name: label,
      x: Math.round((docState.width - sizeW) / 2),
      y: Math.round((docState.height - sizeH) / 2),
      width: sizeW,
      height: sizeH,
      rotation: 0,
      opacity: 1,
      locked: false,
      hidden: false,
      borderRadius: 16,
      imageUrl: url,
    };
    commitChange((prev) => ({ ...prev, layers: [...prev.layers, newLayer] }));
    setSelectedLayerId(id);
  };

  const handleUploadImageFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      if (selectedLayer?.type === 'image' && !selectedLayer.locked) {
        updateSelectedLayer({ imageUrl: dataUrl, name: file.name, needsManualReview: false });
        onNotify(`Replaced image layer with "${file.name}".`);
      } else {
        handleAddImageUrlLayer(dataUrl, file.name);
        onNotify(`Added "${file.name}" to canvas.`);
      }
    };
    reader.readAsDataURL(file);
  };

  const moveLayer = (layerId: string, dir: 'up' | 'down') => {
    commitChange((prev) => {
      const idx = prev.layers.findIndex((l) => l.id === layerId);
      if (idx < 0) return prev;
      const targetIdx = dir === 'up' ? idx + 1 : idx - 1;
      if (targetIdx < 0 || targetIdx >= prev.layers.length) return prev;
      const next = [...prev.layers];
      const [item] = next.splice(idx, 1);
      next.splice(targetIdx, 0, item);
      return { ...prev, layers: next };
    });
  };

  const duplicateLayer = useCallback(
    (layer: GraphicLayer) => {
      const copy: GraphicLayer = {
        ...layer,
        id: `${layer.type}-${Date.now()}`,
        name: `${layer.name} Copy`,
        x: Math.min(docState.width - 40, layer.x + 28),
        y: Math.min(docState.height - 40, layer.y + 28),
        locked: false,
      };
      commitChange((prev) => ({ ...prev, layers: [...prev.layers, copy] }));
      setSelectedLayerId(copy.id);
    },
    [commitChange, docState.height, docState.width]
  );

  const deleteLayer = useCallback(
    (layerId: string) => {
      commitChange((prev) => ({
        ...prev,
        layers: prev.layers.filter((l) => l.id !== layerId),
      }));
      if (selectedLayerId === layerId) {
        setSelectedLayerId(null);
      }
      setMultiSelectedIds((ids) => ids.filter((id) => id !== layerId));
    },
    [commitChange, selectedLayerId]
  );

  // Keyboard shortcuts (Undo, Redo, Duplicate, Delete, Nudge)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const mod = e.ctrlKey || e.metaKey;

      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
        return;
      }
      if ((mod && e.shiftKey && e.key.toLowerCase() === 'z') || (mod && e.key.toLowerCase() === 'y')) {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'd' && selectedLayer) {
        e.preventDefault();
        duplicateLayer(selectedLayer);
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedLayer && !selectedLayer.locked) {
        e.preventDefault();
        deleteLayer(selectedLayer.id);
        return;
      }
      if (selectedLayer && !selectedLayer.locked && e.key.startsWith('Arrow')) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        updateSelectedLayer({ x: selectedLayer.x + dx, y: selectedLayer.y + dy }, false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedLayer, handleUndo, handleRedo, duplicateLayer, deleteLayer]);

  const handleGroupSelected = () => {
    const targets =
      multiSelectedIds.length >= 2
        ? multiSelectedIds
        : selectedLayer
          ? [selectedLayer.id]
          : [];
    if (targets.length < 2) {
      onNotify('Select 2 or more layers using checkboxes in the Layers panel to group.', 'error');
      return;
    }
    const groupId = `grp-${Date.now().toString(36)}`;
    commitChange((prev) => ({
      ...prev,
      layers: prev.layers.map((l) => (targets.includes(l.id) ? { ...l, groupId } : l)),
    }));
    onNotify(`Grouped ${targets.length} layers together.`);
  };

  const handleUngroupSelected = () => {
    const groupId = selectedLayer?.groupId;
    if (!groupId && multiSelectedIds.length === 0) return;
    commitChange((prev) => ({
      ...prev,
      layers: prev.layers.map((l) =>
        (groupId && l.groupId === groupId) || multiSelectedIds.includes(l.id)
          ? { ...l, groupId: undefined }
          : l
      ),
    }));
    onNotify('Ungrouped layers.');
  };

  // Pointer dragging on canvas
  const toCanvasCoords = (clientX: number, clientY: number) => {
    const el = canvasRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / Math.max(1, rect.width)) * docState.width,
      y: ((clientY - rect.top) / Math.max(1, rect.height)) * docState.height,
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = toCanvasCoords(e.clientX, e.clientY);
    const hit = [...docState.layers]
      .reverse()
      .find(
        (l) =>
          !l.hidden &&
          pt.x >= l.x &&
          pt.x <= l.x + l.width &&
          pt.y >= l.y &&
          pt.y <= l.y + l.height
      );
    if (!hit) {
      setSelectedLayerId(null);
      return;
    }
    setSelectedLayerId(hit.id);
    if (hit.locked) {
      onNotify(`Layer "${hit.name}" is locked. Unlock it to move.`);
      return;
    }
    const origPositions: Record<string, { x: number; y: number }> = {};
    for (const layer of docState.layers) {
      if (!layer.locked && (layer.id === hit.id || (hit.groupId && layer.groupId === hit.groupId))) {
        origPositions[layer.id] = { x: layer.x, y: layer.y };
      }
    }
    dragRef.current = {
      layerId: hit.id,
      groupId: hit.groupId,
      startCanvasX: pt.x,
      startCanvasY: pt.y,
      origPositions,
      origDocSnapshot: cloneDoc(docState),
      didMove: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const pt = toCanvasCoords(e.clientX, e.clientY);
    const dx = Math.round(pt.x - drag.startCanvasX);
    const dy = Math.round(pt.y - drag.startCanvasY);
    if (Math.abs(dx) >= 1 || Math.abs(dy) >= 1) {
      drag.didMove = true;
    }

    setDocState((prev) => ({
      ...prev,
      layers: prev.layers.map((l) => {
        if (l.locked) return l;
        const orig = drag.origPositions[l.id];
        if (!orig) return l;
        return {
          ...l,
          x: orig.x + dx,
          y: orig.y + dy,
        };
      }),
    }));
  };

  const handleCanvasPointerUp = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (drag?.didMove) {
      setUndoStack((u) => [...u.slice(-24), drag.origDocSnapshot]);
      setRedoStack([]);
    }
  };

  // Save Project (localStorage + Firestore if verified user signed in)
  const handleSaveProject = async (targetDoc: GraphicDocument = docState, asNewCopy = false) => {
    const projectId = asNewCopy
      ? `proj-gd-${Date.now()}`
      : activeProject.studioTool === 'graphic-design'
        ? activeProject.id
        : `proj-gd-${Date.now()}`;
    const aspect = toAspectBucket(targetDoc.width, targetDoc.height);

    const projectPayload: StudioProject = {
      id: projectId,
      name: targetDoc.title,
      category: `Graphic Design · ${targetDoc.category}`,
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
      toolPayload: { graphicDoc: targetDoc },
      createdAt: asNewCopy ? new Date().toISOString() : activeProject.createdAt,
      updatedAt: new Date().toISOString(),
    };
    onSaveAsProject(projectPayload);

    if (user && user.emailVerified) {
      try {
        await saveCloudProject(user, {
          id: projectId,
          title: targetDoc.title,
          category: targetDoc.category,
          studioTool: 'graphic-design',
          aspectRatio: aspect,
          canvasWidth: targetDoc.width,
          canvasHeight: targetDoc.height,
          durationSec: 0,
          layerCount: targetDoc.layers.length,
          designState: targetDoc as unknown as Record<string, unknown>,
        });
        onNotify(`Saved "${targetDoc.title}" to My Projects & Cloud.`);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Saved locally; cloud sync paused.', 'error');
      }
    }
  };

  // Module 3: Duplicate & Create Variation
  const handleCreateVariation = () => {
    const variation = cloneDoc(docState);
    variation.id = `design-var-${Date.now()}`;
    variation.title = varTitle.trim() || `${docState.title} (Variation)`;
    variation.layers = variation.layers.map((layer) => {
      let next = { ...layer };
      if (next.type === 'text' && varReplaceHeadline.trim()) {
        if (!varFindHeadline.trim() || (next.text || '').includes(varFindHeadline.trim())) {
          if (varFindHeadline.trim()) {
            next.text = (next.text || '').replaceAll(varFindHeadline.trim(), varReplaceHeadline.trim());
          } else if (next.fontSize && next.fontSize >= 42) {
            next.text = varReplaceHeadline.trim();
          }
        }
      }
      if (next.type === 'shape' && varAccentColor && next.backgroundColor && next.backgroundColor !== 'transparent') {
        next.backgroundColor = varAccentColor;
      }
      if (next.type === 'image' && varReplacementImage) {
        next.imageUrl = varReplacementImage;
      }
      return next;
    });

    setUndoStack((u) => [...u.slice(-24), cloneDoc(docState)]);
    setDocState(variation);
    setSelectedLayerId(variation.layers[variation.layers.length - 1]?.id ?? null);
    setShowDuplicateModal(false);
    void handleSaveProject(variation, true);
  };

  const handleExport = async (format: 'png' | 'jpg' | 'pdf' | 'svg') => {
    if (onCheckExportQuota && !onCheckExportQuota()) {
      return;
    }
    setIsExporting(true);
    try {
      const { blob, filename, mimeType } = await exportGraphicDocument(docState, format, {
        addWatermark,
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      anchor.click();

      onLogJob({
        id: `job-gd-${Date.now()}`,
        kind: 'graphic-design',
        title: `${docState.title} (${format.toUpperCase()})`,
        model: `Canvas ${docState.width}×${docState.height}`,
        status: 'completed',
        isDemo: false,
        aspectRatio: toAspectBucket(docState.width, docState.height),
        durationSec: 0,
        createdAt: new Date().toISOString(),
        outputUrl: url,
        outputMime: mimeType,
        note: `Exported ${filename}`,
      });
      onNotify(`Exported ${filename} (${format.toUpperCase()}).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Export failed.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleRunSmartDesignReview = async () => {
    if (!user) {
      onNotify('Sign in with Google first to run Claude Smart Design Review.', 'error');
      return;
    }
    setShowSmartReview(true);
    setRunningSmartReview(true);
    setSmartReviewError(null);

    let previewImageBase64: string | undefined;
    let previewImageMime: string | undefined;
    if (canvasRef.current) {
      try {
        const dataUrl = canvasRef.current.toDataURL('image/jpeg', 0.8);
        const commaIdx = dataUrl.indexOf(',');
        if (commaIdx > 0) {
          previewImageBase64 = dataUrl.slice(commaIdx + 1);
          previewImageMime = 'image/jpeg';
        }
      } catch {
        // Cross-origin asset canvas taint fallback: analyze structured layers cleanly
      }
    }

    try {
      const token = await user.getIdToken();
      const resp = await fetch('/api/claude/analyze-design', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          graphicDoc: docState,
          language: smartReviewLang,
          goal: smartReviewGoal.trim() || undefined,
          previewImageBase64,
          previewImageMime,
        }),
      });
      const data = (await resp.json()) as {
        error?: string;
        analysis?: {
          overallScore: number;
          strengths: string[];
          layoutWeaknesses: string[];
          extractedVisibleText: string[];
          typographySuggestions: string[];
          recommendedPalette: string[];
          imageReplacementIdeas: string[];
          summary: string;
        };
        editablePatch?: ClaudeDesignPatchPayload | null;
        usage?: { inputTokens: number; outputTokens: number; estimatedCostUsd: number };
        model?: string;
      };
      if (!resp.ok || !data.analysis) {
        throw new Error(data.error || 'Claude Smart Design Review failed.');
      }
      setSmartReviewResult({
        analysis: data.analysis,
        editablePatch: data.editablePatch ?? null,
        usage: data.usage ?? { inputTokens: 0, outputTokens: 0, estimatedCostUsd: 0 },
        model: data.model ?? 'claude-sonnet-4-20250514',
      });
      onNotify(`Claude analyzed "${docState.title}" (Score: ${data.analysis.overallScore}/100).`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to run Smart Design Review.';
      setSmartReviewError(message);
      onNotify(message, 'error');
    } finally {
      setRunningSmartReview(false);
    }
  };

  const handleApplySmartPatch = () => {
    if (!smartReviewResult?.editablePatch) return;
    const patch = smartReviewResult.editablePatch;
    commitChange((prev) => applyClaudeDesignPatchToDocument(prev, patch), true);
    onNotify(`Applied Claude editable patch: ${patch.summary || 'Updated design layers'}. Press Ctrl+Z to undo.`);
  };

  const imageAssets = mediaLibrary.filter((m) => m.kind === 'image' && m.url);

  return (
    <div className="space-y-6" data-testid="graphic-design-studio">
      {/* Header & Top Toolbar */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#3B82F6]">
            TECHMAN PRO · Graphic Design &amp; Photo Studio
          </p>
          <h1 className="text-2xl font-bold text-white">Graphic Design &amp; Variation Workspace</h1>
          <p className="text-xs text-white/60">
            Shortcuts: Ctrl+Z Undo · Ctrl+D Duplicate · Arrows Nudge · Del Remove layer
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/6 px-3 py-2 text-xs font-medium text-white disabled:opacity-35 hover:bg-white/12 cursor-pointer"
          >
            <Undo2 className="h-3.5 w-3.5" />
            Undo
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/6 px-3 py-2 text-xs font-medium text-white disabled:opacity-35 hover:bg-white/12 cursor-pointer"
          >
            <Redo2 className="h-3.5 w-3.5" />
            Redo
          </button>
          <button
            type="button"
            onClick={() => setShowGrid((g) => !g)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium cursor-pointer ${
              showGrid
                ? 'border-[#7C3AED] bg-[#7C3AED]/20 text-white'
                : 'border-white/12 bg-white/6 text-white/80'
            }`}
          >
            <Grid className="h-3.5 w-3.5" />
            Grid
          </button>
          <button
            type="button"
            onClick={() => setShowRulers((r) => !r)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium cursor-pointer ${
              showRulers
                ? 'border-[#7C3AED] bg-[#7C3AED]/20 text-white'
                : 'border-white/12 bg-white/6 text-white/80'
            }`}
          >
            <Ruler className="h-3.5 w-3.5" />
            Rulers
          </button>
          <button
            type="button"
            onClick={() => setShowSmartReview((s) => !s)}
            data-testid="gd-claude-review-btn"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer ${
              showSmartReview
                ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                : 'border-[#7C3AED]/45 bg-[#7C3AED]/15 text-white hover:bg-[#7C3AED]/30'
            }`}
          >
            <SparklesIcon className="h-3.5 w-3.5 text-[#A78BFA]" />
            Claude Design Review
          </button>
          <button
            type="button"
            onClick={() => {
              setVarTitle(`${docState.title} V2`);
              setShowDuplicateModal((s) => !s);
            }}
            data-testid="gd-duplicate-btn"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#7C3AED]/50 bg-[#7C3AED]/20 px-3 py-2 text-xs font-semibold text-white hover:bg-[#7C3AED]/35 cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" />
            Duplicate &amp; Vary
          </button>
          <button
            type="button"
            onClick={() => void handleSaveProject(docState, false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            Save
          </button>
          <button
            type="button"
            disabled={isExporting}
            onClick={() => void handleExport('png')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-3 py-2 text-xs font-semibold text-white hover:bg-[#2563EB] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            PNG
          </button>
          <button
            type="button"
            disabled={isExporting}
            onClick={() => void handleExport('jpg')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/8 px-3 py-2 text-xs font-semibold text-white hover:bg-white/15 cursor-pointer"
          >
            JPG
          </button>
          <button
            type="button"
            disabled={isExporting}
            onClick={() => void handleExport('svg')}
            data-testid="gd-export-svg"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#A78BFA]/45 bg-[#A78BFA]/15 px-3 py-2 text-xs font-semibold text-white hover:bg-[#A78BFA]/25 cursor-pointer"
          >
            SVG
          </button>
          <button
            type="button"
            disabled={isExporting}
            onClick={() => void handleExport('pdf')}
            data-testid="gd-export-pdf"
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 cursor-pointer"
          >
            PDF
          </button>
        </div>
      </div>

      {/* Claude Smart Design Assistant Review Panel */}
      {showSmartReview && (
        <section
          data-testid="gd-claude-review-panel"
          className="techman-glass rounded-2xl border border-[#7C3AED]/40 p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <SparklesIcon className="h-4 w-4 text-[#A78BFA]" />
              <div>
                <h2 className="text-sm font-bold text-white">
                  Claude Smart Design Assistant
                </h2>
                <p className="text-[11px] text-white/55">
                  Analyzes canvas layers &amp; rendered image, extracts text, detects layout weaknesses, and builds undoable layer patches.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSmartReviewLang((l) => (l === 'en' ? 'ta' : 'en'))}
                className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-white/10 cursor-pointer"
              >
                {smartReviewLang === 'ta' ? 'தமிழ்' : 'English'}
              </button>
              <button
                type="button"
                onClick={() => setShowSmartReview(false)}
                className="text-xs text-white/60 hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={smartReviewGoal}
              onChange={(e) => setSmartReviewGoal(e.target.value)}
              placeholder="Optional goal (e.g. Make headline punchier for Instagram Sale, boost contrast...)"
              className="flex-1 rounded-lg border border-white/12 bg-[#17181C] px-3 py-2 text-xs text-white"
            />
            <button
              type="button"
              disabled={runningSmartReview}
              onClick={() => void handleRunSmartDesignReview()}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {runningSmartReview ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <SparklesIcon className="h-3.5 w-3.5" />
              )}
              <span>{runningSmartReview ? 'Analyzing Design...' : 'Analyze Current Design'}</span>
            </button>
          </div>

          {smartReviewError && (
            <div className="rounded-xl border border-red-500/35 bg-red-950/35 px-3.5 py-2.5 text-xs text-red-200">
              {smartReviewError}
            </div>
          )}

          {smartReviewResult && (
            <div className="space-y-4 border-t border-white/10 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl border border-white/15 bg-[#090A0F] px-3.5 py-2 text-center">
                    <p className="text-[10px] uppercase text-white/50">Score</p>
                    <p className="font-mono text-xl font-bold text-emerald-400">
                      {smartReviewResult.analysis.overallScore}/100
                    </p>
                  </div>
                  <p className="text-xs text-white/85 max-w-2xl">
                    {smartReviewResult.analysis.summary}
                  </p>
                </div>

                {smartReviewResult.editablePatch && (
                  <button
                    type="button"
                    data-testid="gd-apply-claude-patch-btn"
                    onClick={handleApplySmartPatch}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                  >
                    <SparklesIcon className="h-3.5 w-3.5" />
                    <span>Apply Editable Patch (Ctrl+Z Undoable)</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 text-xs">
                <div className="rounded-xl border border-white/10 bg-[#101114] p-3.5 space-y-1.5">
                  <p className="font-semibold text-amber-300">Layout Weaknesses</p>
                  <ul className="space-y-1 text-white/75 list-disc pl-4">
                    {smartReviewResult.analysis.layoutWeaknesses.length > 0
                      ? smartReviewResult.analysis.layoutWeaknesses.map((w, i) => <li key={i}>{w}</li>)
                      : <li>No critical layout issues detected.</li>}
                  </ul>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#101114] p-3.5 space-y-1.5">
                  <p className="font-semibold text-[#A78BFA]">Typography &amp; Image Ideas</p>
                  <ul className="space-y-1 text-white/75 list-disc pl-4">
                    {smartReviewResult.analysis.typographySuggestions.map((t, i) => (
                      <li key={`t-${i}`}>{t}</li>
                    ))}
                    {smartReviewResult.analysis.imageReplacementIdeas.map((img, i) => (
                      <li key={`img-${i}`}>{img}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#101114] p-3.5 space-y-2">
                  <p className="font-semibold text-emerald-300">Extracted Text &amp; Palette</p>
                  {smartReviewResult.analysis.extractedVisibleText.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {smartReviewResult.analysis.extractedVisibleText.map((txt, i) => (
                        <span
                          key={i}
                          className="rounded border border-white/12 bg-white/5 px-2 py-0.5 text-[11px] text-white/85"
                        >
                          {txt}
                        </span>
                      ))}
                    </div>
                  )}
                  {smartReviewResult.analysis.recommendedPalette.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {smartReviewResult.analysis.recommendedPalette.map((hex, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() =>
                            commitChange((prev) => ({
                              ...prev,
                              backgroundColor: /^#[0-9a-f]{6}$/i.test(hex) ? hex : prev.backgroundColor,
                            }))
                          }
                          title={`Apply ${hex} as background`}
                          className="inline-flex items-center gap-1.5 rounded border border-white/15 bg-black/40 px-2 py-1 text-[10px] font-mono text-white/80 hover:border-white cursor-pointer"
                        >
                          <svg
                            className="inline-block h-3 w-3 shrink-0 rounded-sm border border-white/25"
                            viewBox="0 0 12 12"
                            aria-hidden="true"
                          >
                            <rect
                              width="12"
                              height="12"
                              fill={/^#[0-9a-f]{3,8}$/i.test(hex) ? hex : '#EF233C'}
                            />
                          </svg>
                          {hex}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              <p className="text-[10px] font-mono text-white/45">
                Model: {smartReviewResult.model} · Tokens: {smartReviewResult.usage.inputTokens + smartReviewResult.usage.outputTokens} · Est. ${smartReviewResult.usage.estimatedCostUsd.toFixed(5)}
              </p>
            </div>
          )}
        </section>
      )}

      {/* Module 3: Design Duplication & Variation Quick-Replace Panel */}
      {showDuplicateModal && (
        <section className="techman-glass rounded-2xl border border-[#7C3AED]/40 p-5 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#A78BFA]" />
              <h2 className="text-sm font-bold text-white">
                Duplicate Design & Batch Variation Generator
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowDuplicateModal(false)}
              className="text-xs text-white/60 hover:text-white cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label className="block text-[11px] text-white/60 mb-1">Variation Project Name</label>
              <input
                type="text"
                value={varTitle}
                onChange={(e) => setVarTitle(e.target.value)}
                placeholder="e.g. Weekend Flash Poster"
                className="w-full rounded-lg border border-white/12 bg-[#17181C] px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-white/60 mb-1">Find Text (optional)</label>
              <input
                type="text"
                value={varFindHeadline}
                onChange={(e) => setVarFindHeadline(e.target.value)}
                placeholder="Leave blank to swap main title"
                className="w-full rounded-lg border border-white/12 bg-[#17181C] px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-white/60 mb-1">New Headline / Offer Text</label>
              <input
                type="text"
                value={varReplaceHeadline}
                onChange={(e) => setVarReplaceHeadline(e.target.value)}
                placeholder="e.g. NEW TAMIL COHORT OPEN"
                className="w-full rounded-lg border border-white/12 bg-[#17181C] px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-white/60 mb-1">Theme Shape Accent Color</label>
              <input
                type="color"
                value={varAccentColor}
                onChange={(e) => setVarAccentColor(e.target.value)}
                className="h-9 w-full rounded-lg border border-white/12 bg-[#17181C] p-1 cursor-pointer"
              />
            </div>
            <div>
              <label className="block text-[11px] text-white/60 mb-1">Swap Photo / Logo</label>
              <select
                value={varReplacementImage}
                onChange={(e) => setVarReplacementImage(e.target.value)}
                className="w-full rounded-lg border border-white/12 bg-[#17181C] px-2.5 py-2 text-xs text-white"
              >
                <option value="">Keep existing images</option>
                {imageAssets.map((asset) => (
                  <option key={asset.id} value={asset.url}>
                    {asset.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={handleCreateVariation}
              className="rounded-lg bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9] cursor-pointer"
            >
              Duplicate & Save Variation
            </button>
          </div>
        </section>
      )}

      {/* Template & Size Strip */}
      <div className="techman-surface rounded-2xl p-4 grid grid-cols-1 gap-3 md:grid-cols-12 items-end">
        <div className="md:col-span-3">
          <label className="block text-[11px] text-white/60 mb-1">Design Title</label>
          <input
            type="text"
            value={docState.title}
            onChange={(e) =>
              commitChange((prev) => ({ ...prev, title: e.target.value }), false)
            }
            className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
          />
        </div>
        <div className="md:col-span-3">
          <label className="block text-[11px] text-white/60 mb-1">Format Preset</label>
          <select
            value={docState.presetId}
            onChange={(e) => handleApplyPreset(e.target.value as GraphicFormatPresetId)}
            className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
          >
            {GRAPHIC_FORMAT_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label} · {p.width}×{p.height}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-2 grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[11px] text-white/60 mb-1">Width (px)</label>
            <input
              type="number"
              min={100}
              max={4096}
              value={docState.width}
              onChange={(e) =>
                commitChange((prev) => ({
                  ...prev,
                  presetId: 'custom',
                  width: Math.max(100, Math.min(4096, Number(e.target.value) || 1080)),
                }))
              }
              className="w-full rounded-lg border border-white/12 bg-[#101114] px-2.5 py-2 text-xs font-mono text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] text-white/60 mb-1">Height (px)</label>
            <input
              type="number"
              min={100}
              max={4096}
              value={docState.height}
              onChange={(e) =>
                commitChange((prev) => ({
                  ...prev,
                  presetId: 'custom',
                  height: Math.max(100, Math.min(4096, Number(e.target.value) || 1080)),
                }))
              }
              className="w-full rounded-lg border border-white/12 bg-[#101114] px-2.5 py-2 text-xs font-mono text-white"
            />
          </div>
        </div>
        <div className="md:col-span-4">
          <label className="block text-[11px] text-white/60 mb-1">Load Starter Template</label>
          <div className="flex flex-wrap gap-1.5">
            {GRAPHIC_STARTER_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => handleLoadTemplate(tpl)}
                className="rounded-md border border-white/12 bg-white/5 px-2.5 py-1.5 text-[11px] text-white/85 hover:bg-white/15 cursor-pointer"
              >
                {tpl.category}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main 3-Column Studio Workspace */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Add Elements + Layers Panel */}
        <div className="xl:col-span-3 space-y-4">
          <div className="techman-surface rounded-2xl p-4 space-y-3">
            <p className="text-xs font-semibold text-white flex items-center gap-2">
              <Plus className="h-3.5 w-3.5 text-[#3B82F6]" />
              Add Canvas Elements
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleAddTextLayer}
                data-testid="gd-add-text"
                className="flex items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/6 px-3 py-2 text-xs font-medium text-white hover:bg-white/15 cursor-pointer"
              >
                <Type className="h-3.5 w-3.5 text-[#3B82F6]" />
                Add Text
              </button>
              <button
                type="button"
                onClick={() => handleAddShapeLayer('rounded')}
                data-testid="gd-add-shape"
                className="flex items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/6 px-3 py-2 text-xs font-medium text-white hover:bg-white/15 cursor-pointer"
              >
                <Shapes className="h-3.5 w-3.5 text-[#A78BFA]" />
                Add Shape
              </button>
              <button
                type="button"
                onClick={() => handleAddShapeLayer('circle')}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/6 px-3 py-2 text-xs font-medium text-white hover:bg-white/15 cursor-pointer"
              >
                Circle
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/6 px-3 py-2 text-xs font-medium text-white hover:bg-white/15 cursor-pointer"
              >
                <ImagePlus className="h-3.5 w-3.5 text-emerald-400" />
                Upload Image
              </button>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.svg"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleUploadImageFile(file);
                e.currentTarget.value = '';
              }}
            />
            {imageAssets.length > 0 && (
              <div className="pt-1">
                <p className="text-[11px] text-white/50 mb-1.5">Insert from Asset Library</p>
                <div className="grid grid-cols-4 gap-1.5">
                  {imageAssets.slice(0, 8).map((asset) => (
                    <button
                      key={asset.id}
                      type="button"
                      title={asset.name}
                      onClick={() => handleAddImageUrlLayer(asset.url, asset.name)}
                      className="overflow-hidden rounded-md border border-white/10 hover:border-[#3B82F6] cursor-pointer aspect-square"
                    >
                      <img src={asset.url} alt={asset.name} className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Layers Panel with Group / Lock / Reorder */}
          <div className="techman-surface rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-white flex items-center gap-2">
                <Layers className="h-3.5 w-3.5 text-[#A78BFA]" />
                Layers ({docState.layers.length})
              </p>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  title="Group selected layers"
                  onClick={handleGroupSelected}
                  className="rounded border border-white/12 bg-white/5 px-2 py-1 text-[10px] text-white hover:bg-white/15 cursor-pointer flex items-center gap-1"
                >
                  <Group className="h-3 w-3" />
                  Group
                </button>
                <button
                  type="button"
                  title="Ungroup layers"
                  onClick={handleUngroupSelected}
                  className="rounded border border-white/12 bg-white/5 px-2 py-1 text-[10px] text-white hover:bg-white/15 cursor-pointer flex items-center gap-1"
                >
                  <Ungroup className="h-3 w-3" />
                  Ungroup
                </button>
              </div>
            </div>

            <div className="space-y-1.5 max-h-[380px] overflow-y-auto techman-scroll pr-1">
              {[...docState.layers].reverse().map((layer) => {
                const isSelected = layer.id === selectedLayerId;
                const isChecked = multiSelectedIds.includes(layer.id);
                return (
                  <div
                    key={layer.id}
                    onClick={() => setSelectedLayerId(layer.id)}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs cursor-pointer transition-colors ${
                      isSelected
                        ? 'border-[#3B82F6] bg-[#3B82F6]/12 text-white'
                        : 'border-white/8 bg-[#17181C] text-white/75 hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => {
                          setMultiSelectedIds((prev) =>
                            e.target.checked
                              ? [...prev, layer.id]
                              : prev.filter((id) => id !== layer.id)
                          );
                        }}
                        aria-label={`Select ${layer.name} for grouping`}
                      />
                      <div className="min-w-0">
                        <p className="truncate font-medium">{layer.name}</p>
                        <p className="text-[10px] text-white/45">
                          {layer.type}
                          {layer.groupId ? ' · grouped' : ''}
                          {layer.needsManualReview ? ' · manual check' : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        title="Bring forward"
                        onClick={() => moveLayer(layer.id, 'up')}
                        className="p-1 text-white/55 hover:text-white cursor-pointer"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        title="Send backward"
                        onClick={() => moveLayer(layer.id, 'down')}
                        className="p-1 text-white/55 hover:text-white cursor-pointer"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        title={layer.locked ? 'Unlock layer' : 'Lock layer'}
                        onClick={() =>
                          commitChange((prev) => ({
                            ...prev,
                            layers: prev.layers.map((l) =>
                              l.id === layer.id ? { ...l, locked: !l.locked } : l
                            ),
                          }))
                        }
                        className={`p-1 cursor-pointer ${
                          layer.locked ? 'text-amber-400' : 'text-white/45 hover:text-white'
                        }`}
                      >
                        {layer.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                      </button>
                      <button
                        type="button"
                        title={layer.hidden ? 'Show layer' : 'Hide layer'}
                        onClick={() =>
                          commitChange((prev) => ({
                            ...prev,
                            layers: prev.layers.map((l) =>
                              l.id === layer.id ? { ...l, hidden: !l.hidden } : l
                            ),
                          }))
                        }
                        className="p-1 text-white/45 hover:text-white cursor-pointer"
                      >
                        {layer.hidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Center: Live WYSIWYG Canvas Stage with Zoom, Rulers, Guides & Export Options */}
        <div className="xl:col-span-6 flex flex-col items-center justify-start space-y-4">
          <div className="w-full techman-glass rounded-2xl p-4 sm:p-5 flex flex-col items-center justify-center space-y-3">
            <div className="flex w-full flex-wrap items-center justify-between gap-2 text-[11px] text-white/60 font-mono">
              <span>
                {docState.width} × {docState.height} px · {docState.category}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  title="Zoom out"
                  onClick={() => setCanvasZoomPct((z) => Math.max(50, z - 25))}
                  className="rounded border border-white/12 bg-white/5 p-1 text-white/75 hover:text-white cursor-pointer"
                >
                  <ZoomOut className="h-3 w-3" />
                </button>
                <span className="tabular-nums">{canvasZoomPct}%</span>
                <button
                  type="button"
                  title="Zoom in"
                  onClick={() => setCanvasZoomPct((z) => Math.min(200, z + 25))}
                  className="rounded border border-white/12 bg-white/5 p-1 text-white/75 hover:text-white cursor-pointer"
                >
                  <ZoomIn className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowSnapGuides((s) => !s)}
                  className={`rounded border px-2 py-0.5 text-[10px] cursor-pointer ${
                    showSnapGuides
                      ? 'border-[#3B82F6]/50 bg-[#3B82F6]/15 text-white'
                      : 'border-white/12 bg-white/5 text-white/60'
                  }`}
                >
                  Center Guides
                </button>
              </div>
            </div>

            {showRulers && (
              <div className="flex w-full justify-between px-4 text-[10px] font-mono text-white/40 border-b border-white/10 pb-1">
                <span>0px</span>
                <span>{Math.round(docState.width * 0.25)}px</span>
                <span>{Math.round(docState.width * 0.5)}px</span>
                <span>{Math.round(docState.width * 0.75)}px</span>
                <span>{docState.width}px</span>
              </div>
            )}

            <div className="w-full max-h-[660px] overflow-auto rounded-xl bg-[#050508] border border-white/10 p-3 flex items-center justify-center techman-scroll">
              <div
                style={{
                  transform: `scale(${canvasZoomPct / 100})`,
                  transformOrigin: 'center center',
                  transition: 'transform 150ms ease',
                }}
              >
                <canvas
                  ref={canvasRef}
                  data-testid="graphic-design-canvas"
                  onPointerDown={handleCanvasPointerDown}
                  onPointerMove={handleCanvasPointerMove}
                  onPointerUp={handleCanvasPointerUp}
                  onPointerCancel={handleCanvasPointerUp}
                  style={{
                    maxHeight: '610px',
                    maxWidth: '100%',
                    width: 'auto',
                    height: 'auto',
                    touchAction: 'none',
                  }}
                  className="rounded-lg shadow-2xl cursor-move"
                />
              </div>
            </div>

            <div className="flex w-full flex-wrap items-center justify-between gap-2 text-[11px] text-white/55 pt-1">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={addWatermark}
                  onChange={(e) => setAddWatermark(e.target.checked)}
                />
                <span>Include Free Plan corner watermark on export</span>
              </label>
              <span className="text-white/45">Native read/write: PNG · JPG · SVG · PDF</span>
            </div>
          </div>

          {/* Transparent Compatibility Note for Adobe PSD / AI / EPS */}
          <div className="w-full rounded-xl border border-white/10 bg-[#17181C] px-4 py-3 text-[11px] text-white/60">
            <strong className="text-white/85">Format Compatibility:</strong> Supports PNG, JPG, SVG vector upload/export, and print-ready PDF. Proprietary Adobe binary PSD / AI / EPS layered parsing is not active in the browser—use SVG or PDF export for vector interchange.
          </div>
        </div>

        {/* Right: Background & Selected Layer Inspector */}
        <div className="xl:col-span-3 space-y-4">
          {/* Background Controls */}
          <div className="techman-surface rounded-2xl p-4 space-y-3">
            <p className="text-xs font-semibold text-white flex items-center gap-2">
              <Palette className="h-3.5 w-3.5 text-[#3B82F6]" />
              Canvas Background
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => commitChange((prev) => ({ ...prev, backgroundType: 'solid' }))}
                className={`rounded-lg py-1.5 text-xs font-medium cursor-pointer border ${
                  docState.backgroundType === 'solid'
                    ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                    : 'border-white/10 bg-white/5 text-white/70'
                }`}
              >
                Solid
              </button>
              <button
                type="button"
                onClick={() => commitChange((prev) => ({ ...prev, backgroundType: 'gradient' }))}
                className={`rounded-lg py-1.5 text-xs font-medium cursor-pointer border ${
                  docState.backgroundType === 'gradient'
                    ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                    : 'border-white/10 bg-white/5 text-white/70'
                }`}
              >
                Gradient
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-white/55 mb-1">Primary Color</label>
                <input
                  type="color"
                  value={docState.backgroundColor}
                  onChange={(e) =>
                    commitChange((prev) => ({ ...prev, backgroundColor: e.target.value }))
                  }
                  className="h-8 w-full rounded border border-white/12 bg-[#101114] cursor-pointer"
                />
              </div>
              {docState.backgroundType === 'gradient' && (
                <div>
                  <label className="block text-[10px] text-white/55 mb-1">End Color</label>
                  <input
                    type="color"
                    value={docState.gradientEndColor}
                    onChange={(e) =>
                      commitChange((prev) => ({ ...prev, gradientEndColor: e.target.value }))
                    }
                    className="h-8 w-full rounded border border-white/12 bg-[#101114] cursor-pointer"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Selected Layer Inspector */}
          <div className="techman-surface rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-white">Layer Properties</p>
              {selectedLayer && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    title="Duplicate layer"
                    onClick={() => duplicateLayer(selectedLayer)}
                    className="rounded border border-white/12 bg-white/6 p-1.5 text-white hover:bg-white/15 cursor-pointer"
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    title="Delete layer"
                    onClick={() => deleteLayer(selectedLayer.id)}
                    className="rounded border border-red-500/30 bg-red-500/10 p-1.5 text-red-300 hover:bg-red-500/20 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>

            {!selectedLayer ? (
              <p className="text-xs text-white/50">
                Click any element on the canvas or in the Layers panel to edit its typography, color, size, or photo.
              </p>
            ) : (
              <div className="space-y-3 text-xs">
                {selectedLayer.needsManualReview && (
                  <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-2.5 text-[11px] text-amber-200">
                    Manual Review Recommended: {selectedLayer.reviewNote || 'Verify text alignment or photo replacement.'}
                  </div>
                )}

                <div>
                  <label className="block text-[10px] text-white/55 mb-1">Layer Name</label>
                  <input
                    type="text"
                    value={selectedLayer.name}
                    onChange={(e) => updateSelectedLayer({ name: e.target.value }, false)}
                    className="w-full rounded-lg border border-white/12 bg-[#101114] px-2.5 py-1.5 text-xs text-white"
                  />
                </div>

                {selectedLayer.type === 'text' && (
                  <>
                    <div>
                      <label className="block text-[10px] text-white/55 mb-1">Text Content</label>
                      <textarea
                        rows={3}
                        value={selectedLayer.text || ''}
                        onChange={(e) => updateSelectedLayer({ text: e.target.value }, false)}
                        className="w-full rounded-lg border border-white/12 bg-[#101114] px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] text-white/55 mb-1">Font Family</label>
                        <select
                          value={selectedLayer.fontFamily || 'Poppins'}
                          onChange={(e) => updateSelectedLayer({ fontFamily: e.target.value })}
                          className="w-full rounded-lg border border-white/12 bg-[#101114] px-2 py-1.5 text-xs text-white"
                        >
                          {LICENSED_ASSET_FONTS.map((f) => (
                            <option key={f.id} value={f.family}>
                              {f.family}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] text-white/55 mb-1">Font Size (px)</label>
                        <input
                          type="number"
                          min={10}
                          max={320}
                          value={selectedLayer.fontSize || 36}
                          onChange={(e) =>
                            updateSelectedLayer({ fontSize: Number(e.target.value) || 36 })
                          }
                          className="w-full rounded-lg border border-white/12 bg-[#101114] px-2.5 py-1.5 text-xs font-mono text-white"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] text-white/55 mb-1">Text Color</label>
                        <input
                          type="color"
                          value={selectedLayer.color || '#FFFFFF'}
                          onChange={(e) => updateSelectedLayer({ color: e.target.value })}
                          className="h-8 w-full rounded border border-white/12 bg-[#101114] cursor-pointer"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-white/55 mb-1">Weight</label>
                        <select
                          value={selectedLayer.fontWeight || 'bold'}
                          onChange={(e) =>
                            updateSelectedLayer({
                              fontWeight: e.target.value as 'normal' | 'bold' | '800',
                            })
                          }
                          className="w-full rounded-lg border border-white/12 bg-[#101114] px-2 py-1.5 text-xs text-white"
                        >
                          <option value="normal">Regular</option>
                          <option value="bold">Bold</option>
                          <option value="800">ExtraBold</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] text-white/55 mb-1">Align</label>
                        <select
                          value={selectedLayer.textAlign || 'left'}
                          onChange={(e) =>
                            updateSelectedLayer({
                              textAlign: e.target.value as 'left' | 'center' | 'right',
                            })
                          }
                          className="w-full rounded-lg border border-white/12 bg-[#101114] px-2 py-1.5 text-xs text-white"
                        >
                          <option value="left">Left</option>
                          <option value="center">Center</option>
                          <option value="right">Right</option>
                        </select>
                      </div>
                    </div>
                  </>
                )}

                {selectedLayer.type === 'shape' && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] text-white/55 mb-1">Fill Color</label>
                      <input
                        type="color"
                        value={
                          selectedLayer.backgroundColor && selectedLayer.backgroundColor !== 'transparent'
                            ? selectedLayer.backgroundColor
                            : '#EF233C'
                        }
                        onChange={(e) => updateSelectedLayer({ backgroundColor: e.target.value })}
                        className="h-8 w-full rounded border border-white/12 bg-[#101114] cursor-pointer"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-white/55 mb-1">Corner Radius</label>
                      <input
                        type="number"
                        min={0}
                        max={400}
                        value={selectedLayer.borderRadius ?? 16}
                        onChange={(e) =>
                          updateSelectedLayer({ borderRadius: Math.max(0, Number(e.target.value) || 0) })
                        }
                        className="w-full rounded-lg border border-white/12 bg-[#101114] px-2.5 py-1.5 text-xs font-mono text-white"
                      />
                    </div>
                  </div>
                )}

                {selectedLayer.type === 'image' && (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full rounded-lg border border-[#7C3AED]/40 bg-[#7C3AED]/15 py-2 text-xs font-semibold text-white hover:bg-[#7C3AED]/30 cursor-pointer"
                    >
                      Replace Image / Logo File
                    </button>
                    {imageAssets.length > 0 && (
                      <select
                        value=""
                        onChange={(e) => {
                          if (!e.target.value) return;
                          updateSelectedLayer({ imageUrl: e.target.value, needsManualReview: false });
                        }}
                        className="w-full rounded-lg border border-white/12 bg-[#101114] px-2.5 py-1.5 text-xs text-white"
                      >
                        <option value="">Or pick from Asset Library...</option>
                        {imageAssets.map((a) => (
                          <option key={a.id} value={a.url}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-white/55 mb-1">X Position</label>
                    <input
                      type="number"
                      value={Math.round(selectedLayer.x)}
                      onChange={(e) => updateSelectedLayer({ x: Number(e.target.value) || 0 })}
                      className="w-full rounded-lg border border-white/12 bg-[#101114] px-2.5 py-1.5 text-xs font-mono text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-white/55 mb-1">Y Position</label>
                    <input
                      type="number"
                      value={Math.round(selectedLayer.y)}
                      onChange={(e) => updateSelectedLayer({ y: Number(e.target.value) || 0 })}
                      className="w-full rounded-lg border border-white/12 bg-[#101114] px-2.5 py-1.5 text-xs font-mono text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-white/55 mb-1">Width</label>
                    <input
                      type="number"
                      min={20}
                      value={Math.round(selectedLayer.width)}
                      onChange={(e) =>
                        updateSelectedLayer({ width: Math.max(20, Number(e.target.value) || 100) })
                      }
                      className="w-full rounded-lg border border-white/12 bg-[#101114] px-2.5 py-1.5 text-xs font-mono text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-white/55 mb-1">Height</label>
                    <input
                      type="number"
                      min={20}
                      value={Math.round(selectedLayer.height)}
                      onChange={(e) =>
                        updateSelectedLayer({ height: Math.max(20, Number(e.target.value) || 100) })
                      }
                      className="w-full rounded-lg border border-white/12 bg-[#101114] px-2.5 py-1.5 text-xs font-mono text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="flex justify-between text-[10px] text-white/55 mb-1">
                    <span>Opacity</span>
                    <span>{Math.round((selectedLayer.opacity ?? 1) * 100)}%</span>
                  </label>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={selectedLayer.opacity ?? 1}
                    onChange={(e) =>
                      updateSelectedLayer({ opacity: Number(e.target.value) }, false)
                    }
                    className="w-full accent-[#3B82F6]"
                  />
                </div>

                {/* Quick Layer Alignment & Rotation */}
                <div className="grid grid-cols-4 gap-1.5 pt-1">
                  <button
                    type="button"
                    title="Align Left"
                    onClick={() => updateSelectedLayer({ x: 40 })}
                    className="flex items-center justify-center rounded border border-white/10 bg-white/5 py-1.5 text-white/75 hover:text-white cursor-pointer"
                  >
                    <AlignLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Center Horizontally"
                    onClick={() =>
                      updateSelectedLayer({ x: Math.round((docState.width - selectedLayer.width) / 2) })
                    }
                    className="flex items-center justify-center rounded border border-white/10 bg-white/5 py-1.5 text-white/75 hover:text-white cursor-pointer"
                  >
                    <AlignCenterHorizontal className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Align Right"
                    onClick={() =>
                      updateSelectedLayer({ x: Math.max(0, docState.width - selectedLayer.width - 40) })
                    }
                    className="flex items-center justify-center rounded border border-white/10 bg-white/5 py-1.5 text-white/75 hover:text-white cursor-pointer"
                  >
                    <AlignRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Center Vertically"
                    onClick={() =>
                      updateSelectedLayer({ y: Math.round((docState.height - selectedLayer.height) / 2) })
                    }
                    className="flex items-center justify-center rounded border border-white/10 bg-white/5 py-1.5 text-white/75 hover:text-white cursor-pointer"
                  >
                    <AlignCenterVertical className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Photoshop Tools Accordion (Blend Mode, Mask, Filters, BG Removal, Crop) */}
                <div className="border-t border-white/10 pt-3 space-y-2.5">
                  <button
                    type="button"
                    data-testid="gd-photoshop-tools-toggle"
                    onClick={() => setShowPhotoshopTools((s) => !s)}
                    className="flex w-full items-center justify-between text-[11px] font-semibold text-[#A78BFA] hover:text-white cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      Photo &amp; Pro Layer Tools
                    </span>
                    <span>{showPhotoshopTools ? 'Hide' : 'Show'}</span>
                  </button>

                  {showPhotoshopTools && (
                    <div className="space-y-3 pt-1" data-testid="gd-photoshop-tools-panel">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] text-white/55 mb-1">Blend Mode</label>
                          <select
                            data-testid="gd-blend-mode-select"
                            value={selectedLayer.blendMode || 'source-over'}
                            onChange={(e) =>
                              updateSelectedLayer({ blendMode: e.target.value as GraphicBlendMode })
                            }
                            className="w-full rounded-lg border border-white/12 bg-[#101114] px-2 py-1.5 text-[11px] text-white"
                          >
                            <option value="source-over">Normal</option>
                            <option value="multiply">Multiply</option>
                            <option value="screen">Screen</option>
                            <option value="overlay">Overlay</option>
                            <option value="darken">Darken</option>
                            <option value="lighten">Lighten</option>
                            <option value="hard-light">Hard Light</option>
                            <option value="soft-light">Soft Light</option>
                            <option value="difference">Difference</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] text-white/55 mb-1">Mask Shape</label>
                          <select
                            data-testid="gd-mask-shape-select"
                            value={selectedLayer.maskShape || 'none'}
                            onChange={(e) =>
                              updateSelectedLayer({ maskShape: e.target.value as GraphicMaskShape })
                            }
                            className="w-full rounded-lg border border-white/12 bg-[#101114] px-2 py-1.5 text-[11px] text-white"
                          >
                            <option value="none">None / Rect</option>
                            <option value="rounded">Rounded Mask</option>
                            <option value="circle">Circle / Oval</option>
                            <option value="inset">Inset Frame</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="flex justify-between text-[10px] text-white/55 mb-1">
                          <span>Rotation</span>
                          <span className="font-mono">{selectedLayer.rotation || 0}°</span>
                        </label>
                        <input
                          type="range"
                          min={-180}
                          max={180}
                          value={selectedLayer.rotation || 0}
                          onChange={(e) =>
                            updateSelectedLayer({ rotation: Number(e.target.value) }, false)
                          }
                          className="w-full accent-[#7C3AED]"
                        />
                      </div>

                      {/* Image Background Removal & Crop */}
                      {selectedLayer.type === 'image' && (
                        <div className="rounded-xl border border-white/10 bg-[#101114] p-2.5 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-white">
                              <Eraser className="h-3 w-3 text-[#3B82F6]" />
                              Background Removal
                            </span>
                            <button
                              type="button"
                              data-testid="gd-bg-remove-btn"
                              onClick={() =>
                                updateSelectedLayer({
                                  bgRemoval: {
                                    enabled: !(selectedLayer.bgRemoval?.enabled ?? false),
                                    targetColor: selectedLayer.bgRemoval?.targetColor ?? 'auto',
                                    tolerance: selectedLayer.bgRemoval?.tolerance ?? 28,
                                  },
                                })
                              }
                              className={`rounded px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                                selectedLayer.bgRemoval?.enabled
                                  ? 'bg-[#3B82F6] text-white'
                                  : 'bg-white/10 text-white/75 hover:text-white'
                              }`}
                            >
                              {selectedLayer.bgRemoval?.enabled ? 'Active' : 'Enable'}
                            </button>
                          </div>

                          {selectedLayer.bgRemoval?.enabled && (
                            <div className="grid grid-cols-2 gap-2 pt-1">
                              <select
                                value={selectedLayer.bgRemoval.targetColor}
                                onChange={(e) =>
                                  updateSelectedLayer({
                                    bgRemoval: {
                                      ...selectedLayer.bgRemoval!,
                                      targetColor: e.target.value as 'auto' | 'white' | 'black',
                                    },
                                  })
                                }
                                className="rounded border border-white/12 bg-[#101114] px-2 py-1 text-[10px] text-white"
                              >
                                <option value="auto">Auto Corner Key</option>
                                <option value="white">Remove White</option>
                                <option value="black">Remove Black</option>
                              </select>
                              <div>
                                <input
                                  type="range"
                                  min={8}
                                  max={75}
                                  value={selectedLayer.bgRemoval.tolerance}
                                  onChange={(e) =>
                                    updateSelectedLayer({
                                      bgRemoval: {
                                        ...selectedLayer.bgRemoval!,
                                        tolerance: Number(e.target.value),
                                      },
                                    })
                                  }
                                  aria-label="Background removal tolerance"
                                  className="w-full accent-[#3B82F6]"
                                />
                              </div>
                            </div>
                          )}

                          <div className="border-t border-white/8 pt-2 space-y-1.5">
                            <span className="inline-flex items-center gap-1 text-[10px] text-white/70">
                              <Crop className="h-3 w-3 text-[#A78BFA]" />
                              Crop Zoom &amp; Pan ({(selectedLayer.crop?.zoom ?? 1).toFixed(2)}x)
                            </span>
                            <input
                              type="range"
                              min={0.9}
                              max={2.2}
                              step={0.05}
                              value={selectedLayer.crop?.zoom ?? 1}
                              onChange={(e) =>
                                updateSelectedLayer({
                                  crop: {
                                    zoom: Number(e.target.value),
                                    offsetX: selectedLayer.crop?.offsetX ?? 0,
                                    offsetY: selectedLayer.crop?.offsetY ?? 0,
                                  },
                                })
                              }
                              className="w-full accent-[#7C3AED]"
                            />
                          </div>
                        </div>
                      )}

                      {/* Color Adjustments */}
                      <div className="rounded-xl border border-white/10 bg-[#101114] p-2.5 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-white">Color Adjustments</span>
                          <button
                            type="button"
                            onClick={() => updateSelectedLayer({ filters: { ...DEFAULT_FILTERS } })}
                            className="text-[10px] text-[#A78BFA] hover:text-white cursor-pointer"
                          >
                            Reset
                          </button>
                        </div>
                        {(
                          [
                            { key: 'brightness', label: 'Brightness', min: 40, max: 180, unit: '%' },
                            { key: 'contrast', label: 'Contrast', min: 40, max: 180, unit: '%' },
                            { key: 'saturate', label: 'Saturation', min: 0, max: 200, unit: '%' },
                            { key: 'blur', label: 'Blur', min: 0, max: 20, unit: 'px' },
                            { key: 'grayscale', label: 'Grayscale', min: 0, max: 100, unit: '%' },
                          ] as const
                        ).map((adj) => {
                          const curr = selectedLayer.filters ?? DEFAULT_FILTERS;
                          const val = curr[adj.key];
                          return (
                            <div key={adj.key}>
                              <div className="flex justify-between text-[10px] text-white/55">
                                <span>{adj.label}</span>
                                <span className="font-mono">
                                  {val}
                                  {adj.unit}
                                </span>
                              </div>
                              <input
                                type="range"
                                min={adj.min}
                                max={adj.max}
                                value={val}
                                onChange={(e) =>
                                  updateSelectedLayer(
                                    { filters: { ...curr, [adj.key]: Number(e.target.value) } },
                                    false
                                  )
                                }
                                className="w-full accent-[#3B82F6]"
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
