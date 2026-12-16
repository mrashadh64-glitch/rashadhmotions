import { useMemo, useState } from 'react';
import { ArrowUpRight, Download, History, Search, Trash2 } from 'lucide-react';
import type { GenerationJobRecord, StudioSectionId } from '../types';

interface GenerationHistoryViewProps {
  jobs: GenerationJobRecord[];
  onClearHistory: () => void;
  onNavigate: (section: StudioSectionId) => void;
}

type HistoryFilter = 'all' | 'video' | 'image' | 'voice' | 'story' | 'export';

function mapKindToSection(kind: GenerationJobRecord['kind']): StudioSectionId {
  switch (kind) {
    case 'text-to-video':
      return 'text-to-video';
    case 'image-to-video':
      return 'image-to-video';
    case 'script-to-video':
      return 'script-to-video';
    case 'story':
      return 'story-generator';
    case 'image':
      return 'image-generator';
    case 'voice':
      return 'voice-studio';
    case 'avatar':
      return 'avatar-studio';
    case 'reel':
      return 'reels-shorts';
    case 'export':
      return 'video-editor';
    default:
      return 'dashboard';
  }
}

function matchesFilter(job: GenerationJobRecord, filter: HistoryFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'video') {
    return (
      job.kind === 'text-to-video' ||
      job.kind === 'image-to-video' ||
      job.kind === 'script-to-video' ||
      job.kind === 'avatar' ||
      job.kind === 'reel'
    );
  }
  if (filter === 'image') return job.kind === 'image';
  if (filter === 'voice') return job.kind === 'voice';
  if (filter === 'story') return job.kind === 'story';
  if (filter === 'export') return job.kind === 'export';
  return true;
}

export function GenerationHistoryView({
  jobs,
  onClearHistory,
  onNavigate,
}: GenerationHistoryViewProps) {
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [query, setQuery] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const filteredJobs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return jobs.filter((job) => {
      if (!matchesFilter(job, filter)) return false;
      if (q && !job.title.toLowerCase().includes(q) && !job.model.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [jobs, filter, query]);

  const completedCloudCount = jobs.filter((j) => j.status === 'completed' && !j.isDemo).length;
  const demoCount = jobs.filter((j) => j.isDemo).length;
  const exportCount = jobs.filter((j) => j.kind === 'export').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#A78BFA]">Activity &amp; Render Queue</p>
          <h1 className="text-2xl font-bold text-white">Generation History</h1>
          <p className="text-sm text-white/60">
            Track video renders, image outputs, voice takes, story drafts, and final exports across your studio session.
          </p>
        </div>
        {jobs.length > 0 && (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-3.5 py-2 text-xs font-medium text-white/80 hover:border-red-500/40 hover:text-red-300 cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear History</span>
          </button>
        )}
      </div>

      {/* Summary Metrics */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="techman-surface rounded-xl p-4">
          <p className="text-xs text-white/55">Total Runs Logged</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-white">{jobs.length}</p>
        </div>
        <div className="techman-surface rounded-xl p-4">
          <p className="text-xs text-white/55">Cloud / Server Outputs</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-400">
            {completedCloudCount}
          </p>
        </div>
        <div className="techman-surface rounded-xl p-4">
          <p className="text-xs text-white/55">Demo Previews</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-white">{demoCount}</p>
        </div>
        <div className="techman-surface rounded-xl p-4">
          <p className="text-xs text-white/55">Rendered Exports</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#3B82F6]">{exportCount}</p>
        </div>
      </section>

      {confirmClear && (
        <div
          role="dialog"
          aria-modal="true"
          className="flex flex-col gap-3 rounded-xl border border-red-500/40 bg-red-950/35 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <span className="text-xs text-white">
            Clear all {jobs.length} entries from Generation History? Saved projects and media assets will stay intact.
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="rounded-lg border border-white/15 bg-white/6 px-3 py-1.5 text-xs text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onClearHistory();
                setConfirmClear(false);
              }}
              className="rounded-lg bg-[#3B82F6] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              Confirm Clear
            </button>
          </div>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex flex-wrap gap-1 rounded-xl border border-white/10 bg-[#17181C] p-1">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'video', label: 'Video & Avatars' },
              { id: 'image', label: 'Images' },
              { id: 'voice', label: 'Voice' },
              { id: 'story', label: 'Stories' },
              { id: 'export', label: 'Exports' },
            ] as Array<{ id: HistoryFilter; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
                filter === item.id ? 'bg-[#3B82F6] text-white' : 'text-white/65 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by title or model…"
            className="w-full rounded-lg border border-white/12 bg-[#17181C] py-2 pl-8 pr-3 text-xs text-white placeholder:text-white/40 focus:border-[#3B82F6] focus:outline-none"
          />
        </div>
      </div>

      {/* History Table */}
      <section className="techman-glass rounded-2xl p-5 sm:p-6">
        {filteredJobs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center space-y-3">
            <History className="h-8 w-8 text-white/30" aria-hidden="true" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-white">
                {jobs.length === 0 ? 'No generation runs recorded yet' : 'No matching history entries'}
              </p>
              <p className="max-w-md text-xs text-white/55">
                {jobs.length === 0
                  ? 'Run Text to Video, Image to Video, AI Image Generator, Voice Studio, or Video Export to track jobs here.'
                  : 'Try adjusting your category filter or search query.'}
              </p>
            </div>
            {jobs.length === 0 && (
              <button
                type="button"
                onClick={() => onNavigate('text-to-video')}
                className="rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB] cursor-pointer"
              >
                Open Text to Video
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-white/50">
                  <th className="pb-3 font-medium">Title / Prompt</th>
                  <th className="pb-3 font-medium">Workflow</th>
                  <th className="pb-3 font-medium">Engine / Model</th>
                  <th className="pb-3 font-medium">Format</th>
                  <th className="pb-3 font-medium">Status</th>
                  <th className="pb-3 font-medium">Time</th>
                  <th className="pb-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {filteredJobs.map((job) => (
                  <tr key={job.id} className="hover:bg-white/[0.02]">
                    <td className="py-3 pr-3 font-medium text-white max-w-[260px] truncate">
                      {job.title}
                    </td>
                    <td className="py-3 pr-3 text-white/70">{job.kind}</td>
                    <td className="py-3 pr-3 text-white/65">{job.model}</td>
                    <td className="py-3 pr-3 font-mono tabular-nums text-white/60">
                      {job.aspectRatio}
                      {job.durationSec > 0 ? ` · ${job.durationSec}s` : ''}
                    </td>
                    <td className="py-3 pr-3 font-mono">
                      <span
                        className={
                          job.status === 'completed' && !job.isDemo
                            ? 'text-emerald-400'
                            : job.status === 'needs-provider'
                              ? 'text-amber-300'
                              : 'text-white/70'
                        }
                      >
                        {job.isDemo && job.status !== 'needs-provider' ? 'Demo preview' : job.status}
                      </span>
                    </td>
                    <td className="py-3 pr-3 font-mono tabular-nums text-white/50">
                      {new Date(job.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-3">
                        {job.outputUrl && (
                          <a
                            href={job.outputUrl}
                            download={`techman-output-${job.id}`}
                            className="inline-flex items-center gap-1 text-[#3B82F6] hover:underline font-medium"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>Save</span>
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => onNavigate(mapKindToSection(job.kind))}
                          className="inline-flex items-center gap-1 text-white/70 hover:text-white cursor-pointer"
                        >
                          <span>Open tool</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
