import { useState } from 'react';
import { Layers, PenTool, ScanSearch, Sparkles } from 'lucide-react';
import { GRAPHIC_STARTER_TEMPLATES } from '../data';
import type {
  ExperienceMode,
  GenerationJobRecord,
  GraphicDocument,
  MediaAssetItem,
  StudioProject,
} from '../types';
import { GraphicDesignStudioView } from './GraphicDesignStudioView';
import { ReferenceReconstructView } from './ReferenceReconstructView';

interface PosterEditorViewProps {
  activeProject: StudioProject;
  initialGraphicDoc?: GraphicDocument | null;
  initialMode?: 'canvas' | 'reconstruct';
  mediaLibrary: MediaAssetItem[];
  geminiConfigured: boolean;
  experienceMode?: ExperienceMode;
  isUnlimitedPlan?: boolean;
  freeWatermarkDefault?: boolean;
  onCheckExportQuota?: () => boolean;
  onSaveAsProject: (proj: StudioProject) => void;
  onLogJob: (job: GenerationJobRecord) => void;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

export function PosterEditorView({
  activeProject,
  initialGraphicDoc,
  initialMode = 'canvas',
  mediaLibrary,
  geminiConfigured,
  experienceMode = 'beginner',
  isUnlimitedPlan = true,
  freeWatermarkDefault = false,
  onCheckExportQuota,
  onSaveAsProject,
  onLogJob,
  onNotify,
}: PosterEditorViewProps) {
  const [mode, setMode] = useState<'canvas' | 'reconstruct'>(initialMode);
  const [posterDoc, setPosterDoc] = useState<GraphicDocument>(
    () => initialGraphicDoc ?? GRAPHIC_STARTER_TEMPLATES[0]
  );

  return (
    <div className="space-y-5" data-testid="poster-editor-view">
      {/* Unified Poster Studio Sub-Header */}
      <div className="flex flex-col gap-3 rounded-2xl border border-white/[0.08] bg-[#17181C] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-[#8B5CF6]">
            <PenTool className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Poster Editor &amp; Reference Reconstruction</span>
          </div>
          <h1 className="text-xl font-bold text-white">Poster Studio Workspace</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-white/[0.08] bg-[#101114] p-1">
            <button
              type="button"
              onClick={() => setMode('canvas')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'canvas'
                  ? 'bg-[#25262B] text-white shadow-sm'
                  : 'text-[#A1A1AA] hover:text-white'
              }`}
            >
              <Layers className="h-3.5 w-3.5 text-[#3B82F6]" aria-hidden="true" />
              <span>Poster Layer Canvas</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('reconstruct')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'reconstruct'
                  ? 'bg-[#25262B] text-white shadow-sm'
                  : 'text-[#A1A1AA] hover:text-white'
              }`}
            >
              <ScanSearch className="h-3.5 w-3.5 text-[#8B5CF6]" aria-hidden="true" />
              <span>Reference to Poster AI</span>
            </button>
          </div>
        </div>
      </div>

      {mode === 'canvas' && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/[0.08] bg-[#17181C] px-4 py-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-[#A1A1AA] mr-1">
            <Sparkles className="h-3.5 w-3.5 text-[#3B82F6]" aria-hidden="true" />
            <span>Starter Poster Layouts:</span>
          </span>
          {GRAPHIC_STARTER_TEMPLATES.map((tpl) => {
            const active = posterDoc.title === tpl.title;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  setPosterDoc({
                    ...JSON.parse(JSON.stringify(tpl)),
                    id: `poster-${tpl.id}-${Date.now()}`,
                    updatedAt: new Date().toISOString(),
                  });
                  onNotify(`Loaded "${tpl.title}" into Poster Editor.`);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#3B82F6] text-white'
                    : 'border border-white/[0.08] bg-[#101114] text-[#A1A1AA] hover:bg-[#25262B] hover:text-white'
                }`}
              >
                {tpl.category}
              </button>
            );
          })}
        </div>
      )}

      {mode === 'canvas' ? (
        <GraphicDesignStudioView
          activeProject={activeProject}
          initialGraphicDoc={posterDoc}
          mediaLibrary={mediaLibrary}
          experienceMode={experienceMode}
          isUnlimitedPlan={isUnlimitedPlan}
          freeWatermarkDefault={freeWatermarkDefault}
          onCheckExportQuota={onCheckExportQuota}
          onSaveAsProject={onSaveAsProject}
          onLogJob={onLogJob}
          onNotify={onNotify}
        />
      ) : (
        <ReferenceReconstructView
          geminiConfigured={geminiConfigured}
          mediaLibrary={mediaLibrary}
          onOpenInGraphicStudio={(doc) => {
            setPosterDoc(doc);
            setMode('canvas');
            onNotify(`Reconstructed "${doc.title}" into editable Poster Canvas layers.`);
          }}
          onSaveAsProject={onSaveAsProject}
          onLogJob={onLogJob}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
