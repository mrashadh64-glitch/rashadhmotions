import { useState } from 'react';
import { Bot, ShieldCheck } from 'lucide-react';
import type {
  GenerationJobRecord,
  GraphicDocument,
  MediaAssetItem,
  StudioProject,
  StudioSectionId,
} from '../types';
import { AiManagerView } from './AiManagerView';
import { TechmanAiAssistantDrawer } from './TechmanAiAssistantDrawer';

interface AiAssistantViewProps {
  initialTab?: 'assistant' | 'manager';
  activeSection: StudioSectionId;
  activeProject: StudioProject;
  projects: StudioProject[];
  media: MediaAssetItem[];
  jobs: GenerationJobRecord[];
  activeGraphicDoc?: GraphicDocument | null;
  onOpenGraphicDoc: (doc: GraphicDocument) => void;
  onCreateOrOpenProject: (proj: StudioProject, targetSection: StudioSectionId) => void;
  onDeleteProject: (projectId: string) => void;
  onNavigate: (section: StudioSectionId) => void;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

export function AiAssistantView({
  initialTab = 'assistant',
  activeSection,
  activeProject,
  projects,
  media,
  jobs,
  activeGraphicDoc,
  onOpenGraphicDoc,
  onCreateOrOpenProject,
  onDeleteProject,
  onNavigate,
  onNotify,
}: AiAssistantViewProps) {
  const [tab, setTab] = useState<'assistant' | 'manager'>(initialTab);

  return (
    <div className="space-y-5" data-testid="ai-assistant-workspace">
      <div className="flex flex-col gap-3 rounded-2xl border border-white/[0.08] bg-[#17181C] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#8B5CF6]">Claude AI &amp; Autonomous Studio Ops</p>
          <h1 className="text-xl font-bold text-white">TECHMAN AI Assistant</h1>
        </div>

        <div className="inline-flex rounded-xl border border-white/[0.08] bg-[#101114] p-1 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setTab('assistant')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'assistant'
                ? 'bg-[#25262B] text-white'
                : 'text-[#A1A1AA] hover:text-white'
            }`}
          >
            <Bot className="h-3.5 w-3.5 text-[#3B82F6]" aria-hidden="true" />
            <span>Creative Copilot</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('manager')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'manager'
                ? 'bg-[#25262B] text-white'
                : 'text-[#A1A1AA] hover:text-white'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#8B5CF6]" aria-hidden="true" />
            <span>AI Manager &amp; Health</span>
          </button>
        </div>
      </div>

      {tab === 'assistant' ? (
        <TechmanAiAssistantDrawer
          open
          inlineMode
          onClose={() => onNavigate('dashboard')}
          activeSection={activeSection}
          activeProject={activeProject}
          projects={projects}
          media={media}
          jobs={jobs}
          activeGraphicDoc={activeGraphicDoc}
          onOpenGraphicDoc={onOpenGraphicDoc}
          onCreateOrOpenProject={onCreateOrOpenProject}
          onDeleteProject={onDeleteProject}
          onNavigate={onNavigate}
          onNotify={onNotify}
        />
      ) : (
        <AiManagerView
          projects={projects}
          media={media}
          jobs={jobs}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
