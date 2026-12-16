import { useRef, useState } from 'react';
import { Copy, Download, FolderOpen, Plus, Trash2, Upload } from 'lucide-react';
import {
  LANGUAGE_LABELS,
  STYLE_PRESETS,
  STYLE_PRESET_LIST,
  TEMPLATE_DEFINITIONS,
  evaluateExportReadiness,
  getEffectiveTotalDuration,
} from '../rules';
import type {
  BrandSettings,
  ReelProject,
  ScriptLanguageMode,
  StylePresetId,
  TemplateId,
} from '../types';
import { GuardedInput } from './EmojiGuardInput';

interface ProjectsScreenProps {
  projects: ReelProject[];
  activeProjectId: string;
  brand: BrandSettings;
  onSelectProject: (id: string) => void;
  onOpenTimeline: (id: string) => void;
  onCreateProject: (input: {
    name: string;
    topic: string;
    audience: string;
    language: ScriptLanguageMode;
    targetDurationSec: number;
    ctaKeyword: string;
    templateId: TemplateId;
    stylePreset: StylePresetId;
  }) => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onExportJson: (project: ReelProject) => void;
  onImportJsonFile: (file: File) => void;
  onEmojiRejected: (msg: string) => void;
}

export function ProjectsScreen({
  projects,
  activeProjectId,
  brand,
  onSelectProject,
  onOpenTimeline,
  onCreateProject,
  onDuplicateProject,
  onDeleteProject,
  onExportJson,
  onImportJsonFile,
  onEmojiRejected,
}: ProjectsScreenProps) {
  const [name, setName] = useState('');
  const [topic, setTopic] = useState('');
  const [audience, setAudience] = useState('Tamil creators and students');
  const [language, setLanguage] = useState<ScriptLanguageMode>(brand.defaultLanguage);
  const [targetDurationSec, setTargetDurationSec] = useState(30);
  const [ctaKeyword, setCtaKeyword] = useState('START');
  const [templateId, setTemplateId] = useState<TemplateId>('hook-list');
  const [stylePreset, setStylePreset] = useState<StylePresetId>(brand.defaultStyle);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTopic = topic.trim();
    if (cleanTopic.length < 3) {
      setFormError('Enter a topic with at least 3 characters to create a timed reel project.');
      return;
    }
    setFormError(null);
    onCreateProject({
      name: name.trim() || cleanTopic,
      topic: cleanTopic,
      audience: audience.trim() || 'Tamil creators and students',
      language,
      targetDurationSec,
      ctaKeyword: ctaKeyword.trim() || 'START',
      templateId,
      stylePreset,
    });
    setName('');
    setTopic('');
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-white/10 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#9CA3AF]">Workspace · Stored locally</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#F5F6F3] sm:text-3xl text-balance">
            Reel projects
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#A1A6B3]">
            Create a timed 1080×1920 reel, switch between drafts, or transfer complete project files as JSON.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={importRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            data-testid="import-project-json-input"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportJsonFile(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-white/15 bg-[#14171C] px-4 py-2 text-xs font-semibold text-[#F5F6F3] transition-colors hover:border-white/35 hover:bg-[#1B1F26] whitespace-nowrap cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Import JSON
          </button>
        </div>
      </div>

      {/* Create new project form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-white/10 bg-[#111317] p-5 sm:p-6"
      >
        <div className="mb-5 flex items-baseline justify-between gap-4">
          <h2 className="text-base font-semibold text-[#F5F6F3]">Start a new reel</h2>
          <span className="font-mono text-xs text-[#9CA3AF] tabular-nums">
            1080×1920 · 25 fps · No emoji
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#C5C9D3]">Topic (required)</span>
            <GuardedInput
              type="text"
              value={topic}
              onChangeValue={setTopic}
              onEmojiRejected={onEmojiRejected}
              placeholder="Example: Daily note workflow with AI"
              className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#090A0C] px-3 py-2 text-sm text-[#F5F6F3] placeholder:text-[#6B7280] focus:border-[#C6FF3D] focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#C5C9D3]">Project name (optional)</span>
            <GuardedInput
              type="text"
              value={name}
              onChangeValue={setName}
              onEmojiRejected={onEmojiRejected}
              placeholder="Defaults to topic"
              className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#090A0C] px-3 py-2 text-sm text-[#F5F6F3] placeholder:text-[#6B7280] focus:border-[#C6FF3D] focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#C5C9D3]">Audience</span>
            <GuardedInput
              type="text"
              value={audience}
              onChangeValue={setAudience}
              onEmojiRejected={onEmojiRejected}
              placeholder="Tamil creators and students"
              className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#090A0C] px-3 py-2 text-sm text-[#F5F6F3] placeholder:text-[#6B7280] focus:border-[#C6FF3D] focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#C5C9D3]">Language</span>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as ScriptLanguageMode)}
              className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#090A0C] px-3 py-2 text-sm text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
            >
              <option value="ta-en">Tamil + English</option>
              <option value="ta">Tamil</option>
              <option value="en">English</option>
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#C5C9D3]">
              Target length ({targetDurationSec} s)
            </span>
            <div className="flex min-h-[42px] items-center gap-3 rounded-lg border border-white/12 bg-[#090A0C] px-3">
              <input
                type="range"
                min={20}
                max={35}
                step={1}
                value={targetDurationSec}
                onChange={(e) => setTargetDurationSec(Number(e.target.value))}
                className="w-full accent-[#C6FF3D] cursor-pointer"
              />
              <span className="font-mono text-xs text-[#F5F6F3] tabular-nums shrink-0">
                {targetDurationSec}s
              </span>
            </div>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#C5C9D3]">Call-to-action keyword</span>
            <GuardedInput
              type="text"
              value={ctaKeyword}
              onChangeValue={(v) => setCtaKeyword(v.toUpperCase())}
              onEmojiRejected={onEmojiRejected}
              placeholder="START"
              className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#090A0C] px-3 py-2 font-mono text-sm uppercase text-[#F5F6F3] placeholder:text-[#6B7280] focus:border-[#C6FF3D] focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#C5C9D3]">Primary scene template</span>
            <select
              value={templateId}
              onChange={(e) => setTemplateId(e.target.value as TemplateId)}
              className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#090A0C] px-3 py-2 text-sm text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
            >
              {TEMPLATE_DEFINITIONS.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#C5C9D3]">Visual style preset</span>
            <select
              value={stylePreset}
              onChange={(e) => setStylePreset(e.target.value as StylePresetId)}
              className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#090A0C] px-3 py-2 text-sm text-[#F5F6F3] focus:border-[#C6FF3D] focus:outline-none"
            >
              {STYLE_PRESET_LIST.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.name}
                </option>
              ))}
            </select>
          </label>

          <div className="flex items-end">
            <button
              type="submit"
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[#C6FF3D] px-5 py-2.5 text-sm font-bold text-[#090A0C] transition-colors hover:bg-[#D5FF6B] cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create reel project
            </button>
          </div>
        </div>

        {formError && (
          <p role="alert" className="mt-3 text-xs font-medium text-red-400">
            {formError}
          </p>
        )}
      </form>

      {/* Saved projects list */}
      <section aria-labelledby="saved-projects-heading" className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 id="saved-projects-heading" className="text-base font-semibold text-[#F5F6F3]">
            Saved projects ({projects.length})
          </h2>
          <span className="text-xs text-[#9CA3AF]">
            Autosaved to this browser
          </span>
        </div>

        <div className="divide-y divide-white/10 rounded-xl border border-white/10 bg-[#111317]">
          {projects.map((project) => {
            const isActive = project.id === activeProjectId;
            const duration = getEffectiveTotalDuration(project.lines, project.voice);
            const readiness = evaluateExportReadiness(project);
            const preset = STYLE_PRESETS[project.stylePreset];
            const isDeleting = confirmDeleteId === project.id;

            return (
              <div
                key={project.id}
                className={`flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between transition-colors ${
                  isActive ? 'bg-white/[0.03]' : ''
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <h3 className="truncate text-base font-semibold text-[#F5F6F3]">
                      {project.name}
                    </h3>
                    {isActive && (
                      <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#C6FF3D]">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#9CA3AF] tabular-nums">
                    <span>{LANGUAGE_LABELS[project.language]}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{duration.toFixed(1)}s</span>
                    <span aria-hidden="true">·</span>
                    <span>{project.lines.length} scenes</span>
                    <span aria-hidden="true">·</span>
                    <span>{preset.name}</span>
                    <span aria-hidden="true">·</span>
                    <span>{project.assets.length} assets</span>
                    <span aria-hidden="true">·</span>
                    <span>{project.voice ? `Voice ${project.voice.durationSec.toFixed(1)}s` : 'No voice yet'}</span>
                    <span aria-hidden="true">·</span>
                    <span className={readiness.canExport ? 'text-[#C6FF3D]' : 'text-amber-300'}>
                      {readiness.canExport
                        ? 'Fact check clear'
                        : `${readiness.unverifiedFacts.length} fact item${readiness.unverifiedFacts.length === 1 ? '' : 's'} pending`}
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {!isActive ? (
                    <button
                      type="button"
                      onClick={() => onSelectProject(project.id)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#C6FF3D] px-3.5 py-1.5 text-xs font-bold text-[#090A0C] hover:bg-[#D5FF6B] cursor-pointer whitespace-nowrap"
                    >
                      <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                      Open
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenTimeline(project.id)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#C6FF3D]/45 bg-[#C6FF3D]/10 px-3.5 py-1.5 text-xs font-semibold text-[#C6FF3D] hover:bg-[#C6FF3D]/20 cursor-pointer whitespace-nowrap"
                    >
                      Open timeline
                    </button>
                  )}

                  <button
                    type="button"
                    aria-label={`Duplicate ${project.name}`}
                    onClick={() => onDuplicateProject(project.id)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/12 px-3 py-1.5 text-xs font-medium text-[#D5D9E2] hover:border-white/30 hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Duplicate
                  </button>

                  <button
                    type="button"
                    aria-label={`Export JSON for ${project.name}`}
                    onClick={() => onExportJson(project)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/12 px-3 py-1.5 text-xs font-medium text-[#D5D9E2] hover:border-white/30 hover:text-white cursor-pointer whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    JSON
                  </button>

                  {projects.length > 1 &&
                    (isDeleting ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteProject(project.id);
                            setConfirmDeleteId(null);
                          }}
                          className="min-h-[38px] rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500 cursor-pointer whitespace-nowrap"
                        >
                          Confirm delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[38px] rounded-lg border border-white/12 px-2.5 py-1.5 text-xs text-[#A1A6B3] hover:text-white cursor-pointer whitespace-nowrap"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Delete ${project.name}`}
                        onClick={() => setConfirmDeleteId(project.id)}
                        className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-white/12 px-2.5 py-1.5 text-xs text-[#A1A6B3] hover:border-red-400/50 hover:text-red-300 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
