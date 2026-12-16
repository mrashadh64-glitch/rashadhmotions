import { useMemo, useState } from 'react';
import { Copy, Download, Edit3, FolderKanban, History, Scissors, Search, Trash2 } from 'lucide-react';
import { downloadTextFile, subtitlesToSrt } from '../storage';
import type { AspectRatioOption, StudioProject, StudioSectionId } from '../types';

interface MyProjectsViewProps {
  projects: StudioProject[];
  activeProjectId: string;
  onSaveCurrentWorkspace: () => void;
  onOpenProject: (id: string) => void;
  onRenameProject: (id: string, name: string) => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onNavigate: (section: StudioSectionId) => void;
}

export function MyProjectsView({
  projects,
  activeProjectId,
  onSaveCurrentWorkspace,
  onOpenProject,
  onRenameProject,
  onDuplicateProject,
  onDeleteProject,
  onNavigate,
}: MyProjectsViewProps) {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [aspectFilter, setAspectFilter] = useState<'all' | AspectRatioOption>('all');

  const filteredProjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects.filter((p) => {
      if (aspectFilter !== 'all' && p.aspectRatio !== aspectFilter) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [projects, query, aspectFilter]);

  const projectToDelete = projects.find((p) => p.id === confirmDeleteId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#3B82F6]">Project Workspace</p>
          <h1 className="text-2xl font-bold text-white">My Projects</h1>
          <p className="text-sm text-white/60">
            Save, search, rename, duplicate, and export your video production workspaces.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('generation-history')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/10 cursor-pointer whitespace-nowrap"
          >
            <History className="h-3.5 w-3.5 text-[#A78BFA]" />
            <span>Generation History</span>
          </button>
          <button
            type="button"
            onClick={onSaveCurrentWorkspace}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB] cursor-pointer whitespace-nowrap"
          >
            <FolderKanban className="h-3.5 w-3.5" />
            <span>Save Active Project Snapshot</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-xl border border-white/10 bg-[#17181C] p-1">
          {(['all', '16:9', '9:16', '1:1'] as const).map((ratio) => (
            <button
              key={ratio}
              type="button"
              onClick={() => setAspectFilter(ratio)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                aspectFilter === ratio ? 'bg-[#3B82F6] text-white' : 'text-white/65 hover:text-white'
              }`}
            >
              {ratio === 'all' ? 'All Ratios' : ratio}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search projects…"
            className="w-full rounded-lg border border-white/12 bg-[#17181C] py-2 pl-8 pr-3 text-xs text-white placeholder:text-white/40 focus:border-[#3B82F6] focus:outline-none"
          />
        </div>
      </div>

      {/* Confirmation Dialog */}
      {projectToDelete && (
        <div
          role="dialog"
          aria-modal="true"
          className="rounded-xl border border-red-500/40 bg-red-950/35 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="text-xs text-white">
            Delete project <strong>{projectToDelete.name}</strong>? This removes it from your saved list.
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmDeleteId(null)}
              className="rounded-lg border border-white/15 bg-white/6 px-3 py-1.5 text-xs text-white hover:bg-white/12 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onDeleteProject(projectToDelete.id);
                setConfirmDeleteId(null);
              }}
              className="rounded-lg bg-[#3B82F6] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2563EB] cursor-pointer"
            >
              Confirm Delete
            </button>
          </div>
        </div>
      )}

      {/* Projects Grid */}
      {filteredProjects.length === 0 ? (
        <div className="techman-surface rounded-2xl p-12 text-center space-y-2">
          <p className="text-sm font-medium text-white">
            {projects.length === 0 ? 'No saved projects' : 'No matching projects'}
          </p>
          <p className="text-xs text-white/55">
            {projects.length === 0
              ? 'Create a composition in Text to Video, Script to Video, or Reels Creator and save it here.'
              : 'Adjust your search term or aspect ratio filter.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {filteredProjects.map((proj) => {
            const isActive = proj.id === activeProjectId;
            return (
              <div
                key={proj.id}
                className={`techman-glass flex flex-col justify-between overflow-hidden rounded-2xl ${
                  isActive ? 'ring-1 ring-[#3B82F6]' : ''
                }`}
              >
                <div>
                  <div className="relative h-40 w-full bg-[#101114]">
                    {proj.thumbnailUrl ? (
                      <img
                        src={proj.thumbnailUrl}
                        alt={proj.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center font-mono text-xs text-white/40">
                        {proj.aspectRatio}
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#17181C] via-transparent to-transparent" />
                    <span className="absolute bottom-2.5 left-3 font-mono text-[11px] text-white/80 tabular-nums">
                      {proj.aspectRatio} · {proj.durationSec}s · {proj.scenes.length} scenes
                    </span>
                  </div>

                  <div className="p-4 space-y-2">
                    {renamingId === proj.id ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          className="min-w-0 flex-1 rounded border border-white/20 bg-[#101114] px-2.5 py-1 text-xs text-white"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (renameDraft.trim()) onRenameProject(proj.id, renameDraft.trim());
                            setRenamingId(null);
                          }}
                          className="rounded bg-[#3B82F6] px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="text-sm font-semibold text-white line-clamp-1">{proj.name}</h2>
                        {isActive && (
                          <span className="text-[11px] font-medium text-[#3B82F6] shrink-0">Active</span>
                        )}
                      </div>
                    )}

                    <p className="text-xs text-white/55">
                      {proj.category} · Updated {new Date(proj.updatedAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/8 px-4 py-3">
                  <button
                    type="button"
                    onClick={() => onOpenProject(proj.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2563EB] cursor-pointer"
                  >
                    <Scissors className="h-3.5 w-3.5" />
                    <span>{proj.studioTool && proj.studioTool !== 'video-editor' ? 'Reopen Tool' : 'Open in Editor'}</span>
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      title="Rename project"
                      aria-label={`Rename ${proj.name}`}
                      onClick={() => {
                        setRenamingId(proj.id);
                        setRenameDraft(proj.name);
                      }}
                      className="rounded-lg p-1.5 text-white/65 hover:bg-white/10 hover:text-white cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Duplicate project"
                      aria-label={`Duplicate ${proj.name}`}
                      onClick={() => onDuplicateProject(proj.id)}
                      className="rounded-lg p-1.5 text-white/65 hover:bg-white/10 hover:text-white cursor-pointer"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Download project bundle JSON"
                      aria-label={`Download ${proj.name} JSON`}
                      onClick={() =>
                        downloadTextFile(
                          `${proj.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`,
                          JSON.stringify(proj, null, 2),
                          'application/json'
                        )
                      }
                      className="rounded-lg p-1.5 text-white/65 hover:bg-white/10 hover:text-white cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                    {proj.subtitles.length > 0 && (
                      <button
                        type="button"
                        title="Download SRT subtitles"
                        onClick={() =>
                          downloadTextFile(
                            `${proj.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.srt`,
                            subtitlesToSrt(proj.subtitles)
                          )
                        }
                        className="rounded-lg px-2 py-1 text-[11px] font-mono text-white/65 hover:bg-white/10 hover:text-white cursor-pointer"
                      >
                        .SRT
                      </button>
                    )}
                    <button
                      type="button"
                      title="Delete project"
                      aria-label={`Delete ${proj.name}`}
                      onClick={() => setConfirmDeleteId(proj.id)}
                      className="rounded-lg p-1.5 text-white/65 hover:bg-red-500/15 hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
