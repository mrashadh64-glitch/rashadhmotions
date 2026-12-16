import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  CloudDownload,
  CloudUpload,
  Copy,
  ExternalLink,
  FolderGit2,
  GitBranch,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { formatSrtSubtitles } from '../creatorPack';
import { slugifyFilename } from '../exporter';
import { serializeProjectBundle } from '../rules';
import type { BrandSettings, ReelProject } from '../types';

interface GithubUser {
  login: string;
  name: string;
  avatarUrl: string;
  htmlUrl: string;
}

interface GithubStatus {
  configured: boolean;
  connected: boolean;
  redirectUri: string;
  user?: GithubUser;
}

interface GithubRepo {
  id: number;
  name: string;
  owner: string;
  fullName: string;
  isPrivate: boolean;
  defaultBranch: string;
  htmlUrl: string;
  updatedAt: string;
}

interface GithubDraftFile {
  name: string;
  path: string;
  size: number;
  htmlUrl: string;
}

interface GitHubSyncPanelProps {
  activeProject: ReelProject;
  brand: BrandSettings;
  onImportProjectJsonText: (rawJson: string, sourceLabel: string) => void;
  onConnectionChange?: (login: string | null) => void;
  onStatusMessage: (msg: string, tone?: 'info' | 'error') => void;
}

export function GitHubSyncPanel({
  activeProject,
  brand,
  onImportProjectJsonText,
  onConnectionChange,
  onStatusMessage,
}: GitHubSyncPanelProps) {
  const [status, setStatus] = useState<GithubStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [repos, setRepos] = useState<GithubRepo[]>([]);
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [selectedRepoKey, setSelectedRepoKey] = useState('');
  const [filePath, setFilePath] = useState(
    `projects/${slugifyFilename(activeProject.name)}.reelmaker.json`
  );
  const [includeDirectorJson, setIncludeDirectorJson] = useState(true);
  const [includeSrt, setIncludeSrt] = useState(true);
  const [commitMessage, setCommitMessage] = useState('');
  const [pushing, setPushing] = useState(false);
  const [lastPushedFiles, setLastPushedFiles] = useState<Array<{ path: string; htmlUrl: string }>>(
    []
  );
  const [repoFiles, setRepoFiles] = useState<GithubDraftFile[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [pullingPath, setPullingPath] = useState<string | null>(null);
  const [showCreateRepo, setShowCreateRepo] = useState(false);
  const [newRepoName, setNewRepoName] = useState('rashadh-motion-reels');
  const [newRepoPrivate, setNewRepoPrivate] = useState(true);
  const [creatingRepo, setCreatingRepo] = useState(false);
  const [copiedCallback, setCopiedCallback] = useState(false);
  const [panelError, setPanelError] = useState<string | null>(null);

  const popupRef = useRef<Window | null>(null);
  const pollRef = useRef<number | null>(null);

  useEffect(() => {
    setFilePath(`projects/${slugifyFilename(activeProject.name)}.reelmaker.json`);
  }, [activeProject.id, activeProject.name]);

  const stopPolling = () => {
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  const loadRepoFiles = useCallback(async (repo: GithubRepo) => {
    setLoadingFiles(true);
    try {
      const qs = new URLSearchParams({
        owner: repo.owner,
        repo: repo.name,
        branch: repo.defaultBranch,
      });
      const res = await fetch(`/api/github/repo-files?${qs.toString()}`, {
        credentials: 'include',
      });
      const data = (await res.json()) as { files?: GithubDraftFile[] };
      if (res.ok && Array.isArray(data.files)) {
        setRepoFiles(data.files);
      } else {
        setRepoFiles([]);
      }
    } catch {
      setRepoFiles([]);
    } finally {
      setLoadingFiles(false);
    }
  }, []);

  const loadRepos = useCallback(async () => {
    setLoadingRepos(true);
    setPanelError(null);
    try {
      const res = await fetch('/api/github/repos', { credentials: 'include' });
      const data = (await res.json()) as { repos?: GithubRepo[]; error?: string };
      if (!res.ok) {
        setPanelError(data.error || 'Could not load GitHub repositories.');
        setRepos([]);
        return;
      }
      const list = Array.isArray(data.repos) ? data.repos : [];
      setRepos(list);
      if (list.length > 0) {
        setSelectedRepoKey((prev) => {
          const valid = prev && list.some((r) => r.fullName === prev);
          return valid ? prev : list[0].fullName;
        });
      }
    } catch {
      setPanelError('Network error while loading GitHub repositories.');
    } finally {
      setLoadingRepos(false);
    }
  }, []);

  const refreshStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const res = await fetch('/api/auth/status', { credentials: 'include' });
      const data = (await res.json()) as GithubStatus;
      setStatus(data);
      onConnectionChange?.(data.connected && data.user ? data.user.login : null);
      if (data.connected) {
        await loadRepos();
      } else {
        setRepos([]);
        setRepoFiles([]);
      }
    } catch {
      setStatus({
        configured: false,
        connected: false,
        redirectUri: `${window.location.origin}/auth/callback`,
      });
      onConnectionChange?.(null);
    } finally {
      setLoadingStatus(false);
    }
  }, [loadRepos, onConnectionChange]);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const selectedRepo = repos.find((r) => r.fullName === selectedRepoKey) ?? null;

  useEffect(() => {
    if (selectedRepo) {
      void loadRepoFiles(selectedRepo);
    } else {
      setRepoFiles([]);
    }
  }, [selectedRepo, loadRepoFiles]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (popupRef.current && event.source !== popupRef.current) return;
      const payload = event.data as { type?: string; error?: string } | null;
      if (!payload || typeof payload !== 'object') return;
      if (payload.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setPanelError(null);
        void refreshStatus();
        onStatusMessage('Connected your GitHub account.');
      } else if (payload.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        const errText = payload.error || 'GitHub sign-in did not finish.';
        setPanelError(errText);
        onStatusMessage(errText, 'error');
      }
    };
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
  }, [onStatusMessage, refreshStatus]);

  const handleConnect = async () => {
    setPanelError(null);
    setConnecting(true);
    try {
      const res = await fetch('/api/auth/url', { credentials: 'include' });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setConnecting(false);
        const msg = data.error || 'GitHub OAuth credentials are not configured yet.';
        setPanelError(msg);
        onStatusMessage(msg, 'error');
        return;
      }
      const popup = window.open(data.url, 'github_oauth_popup', 'width=620,height=720');
      if (!popup) {
        setConnecting(false);
        setPanelError(
          'Your browser blocked the GitHub sign-in popup. Allow popups for this site and click Connect GitHub again.'
        );
        return;
      }
      popupRef.current = popup;
      stopPolling();
      pollRef.current = window.setInterval(() => {
        if (!popupRef.current || popupRef.current.closed) {
          stopPolling();
          popupRef.current = null;
          setConnecting(false);
          void refreshStatus();
        }
      }, 500);
    } catch {
      setConnecting(false);
      setPanelError('Could not start GitHub sign-in. Check your network connection.');
    }
  };

  const handleDisconnect = async () => {
    setPanelError(null);
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
      setLastPushedFiles([]);
      setRepos([]);
      setRepoFiles([]);
      onConnectionChange?.(null);
      await refreshStatus();
      onStatusMessage('Disconnected GitHub account from this session.');
    } catch {
      setPanelError('Could not disconnect GitHub session.');
    }
  };

  const handleCreateRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingRepo(true);
    setPanelError(null);
    try {
      const res = await fetch('/api/github/create-repo', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newRepoName.trim(),
          private: newRepoPrivate,
          description: 'Reel Maker scripts, Director JSON plans, and Tamil SRT captions',
        }),
      });
      const data = (await res.json()) as { repo?: GithubRepo; error?: string };
      if (!res.ok || !data.repo) {
        setPanelError(data.error || 'Could not create GitHub repository.');
        return;
      }
      setRepos((prev) => [data.repo!, ...prev.filter((r) => r.fullName !== data.repo!.fullName)]);
      setSelectedRepoKey(data.repo.fullName);
      setShowCreateRepo(false);
      onStatusMessage(`Created GitHub repository ${data.repo.fullName}.`);
    } catch {
      setPanelError('Network error while creating repository.');
    } finally {
      setCreatingRepo(false);
    }
  };

  const handlePushProject = async () => {
    if (!selectedRepo) return;
    setPushing(true);
    setPanelError(null);
    setLastPushedFiles([]);
    try {
      const projectJson = serializeProjectBundle(activeProject, brand);
      const directorJson =
        includeDirectorJson && activeProject.directorPlanJson?.trim()
          ? activeProject.directorPlanJson
          : undefined;
      const srtContent = includeSrt ? formatSrtSubtitles(activeProject) : undefined;

      const res = await fetch('/api/github/push-project', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          owner: selectedRepo.owner,
          repo: selectedRepo.name,
          branch: selectedRepo.defaultBranch,
          filePath: filePath.trim(),
          commitMessage:
            commitMessage.trim() || `Save ${activeProject.name} reel draft`,
          projectJson,
          directorJson,
          srtContent,
        }),
      });
      const data = (await res.json()) as {
        files?: Array<{ path: string; htmlUrl: string }>;
        error?: string;
      };
      if (!res.ok || !data.files) {
        setPanelError(data.error || 'Could not push project files to GitHub.');
        return;
      }
      setLastPushedFiles(data.files);
      setCommitMessage('');
      void loadRepoFiles(selectedRepo);
      onStatusMessage(
        `Committed ${data.files.length} file${data.files.length === 1 ? '' : 's'} to ${selectedRepo.fullName}.`
      );
    } catch {
      setPanelError('Network error while pushing project to GitHub.');
    } finally {
      setPushing(false);
    }
  };

  const handlePullFile = async (draft: GithubDraftFile) => {
    if (!selectedRepo) return;
    setPullingPath(draft.path);
    setPanelError(null);
    try {
      const qs = new URLSearchParams({
        owner: selectedRepo.owner,
        repo: selectedRepo.name,
        branch: selectedRepo.defaultBranch,
        path: draft.path,
      });
      const res = await fetch(`/api/github/file-content?${qs.toString()}`, {
        credentials: 'include',
      });
      const data = (await res.json()) as { content?: string; error?: string };
      if (!res.ok || !data.content) {
        setPanelError(data.error || 'Could not pull project JSON from GitHub.');
        return;
      }
      onImportProjectJsonText(data.content, `${selectedRepo.fullName}/${draft.path}`);
    } catch {
      setPanelError('Network error while downloading project draft from GitHub.');
    } finally {
      setPullingPath(null);
    }
  };

  const displayCallbackUrl =
    status?.redirectUri && !status.redirectUri.includes('localhost')
      ? status.redirectUri
      : typeof window !== 'undefined'
        ? `${window.location.origin}/auth/callback`
        : status?.redirectUri || '/auth/callback';

  const handleCopyCallback = async () => {
    try {
      await navigator.clipboard.writeText(displayCallbackUrl);
      setCopiedCallback(true);
      window.setTimeout(() => setCopiedCallback(false), 1800);
      onStatusMessage('Copied GitHub OAuth callback URL.');
    } catch {
      onStatusMessage('Could not copy automatically. Select the URL text to copy.', 'error');
    }
  };

  return (
    <section
      id="github-sync-panel"
      data-testid="github-sync-panel"
      className="rounded-xl border border-white/12 bg-[#111317] p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <FolderGit2 className="h-4 w-4 text-[#C6FF3D]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[#F5F6F3]">GitHub sync and backup</h2>
          </div>
          <p className="max-w-xl text-xs leading-relaxed text-[#A1A6B3]">
            Sign in with GitHub OAuth to push active Reel Maker projects, Director JSON plans, and Tamil/English SRT subtitle files straight into a repository, or pull saved drafts back.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {loadingStatus ? (
            <span className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-white/10 bg-[#090A0C] px-3 text-xs text-[#9CA3AF]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              Checking
            </span>
          ) : status?.connected && status.user ? (
            <>
              <a
                href={status.user.htmlUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-white/12 bg-[#090A0C] px-3 text-xs font-medium text-[#F5F6F3] hover:border-[#C6FF3D]"
              >
                {status.user.avatarUrl && (
                  <img
                    src={status.user.avatarUrl}
                    alt={status.user.login}
                    referrerPolicy="no-referrer"
                    className="h-5 w-5 rounded-full object-cover"
                  />
                )}
                <span className="font-mono">@{status.user.login}</span>
                <ExternalLink className="h-3 w-3 text-[#9CA3AF]" aria-hidden="true" />
              </a>
              <button
                type="button"
                data-testid="github-disconnect-btn"
                onClick={() => void handleDisconnect()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs font-medium text-[#C5C9D3] hover:border-red-400/50 hover:text-red-300 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Disconnect
              </button>
            </>
          ) : (
            <button
              type="button"
              data-testid="github-connect-btn"
              disabled={connecting || status?.configured === false}
              onClick={() => void handleConnect()}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#C6FF3D] px-4 py-2 text-xs font-bold text-[#090A0C] hover:bg-[#D5FF6B] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              {connecting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {connecting ? 'Waiting for GitHub...' : 'Connect GitHub'}
            </button>
          )}
        </div>
      </div>

      {panelError && (
        <div
          role="alert"
          className="rounded-lg border border-red-400/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200"
        >
          {panelError}
        </div>
      )}

      {!loadingStatus && !status?.connected && (
        <div className="rounded-lg border border-white/10 bg-[#090A0C] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#F5F6F3]">
              {status?.configured
                ? 'Ready to authorize via GitHub OAuth'
                : 'Add GitHub OAuth app secrets to enable sign-in'}
            </p>
            <span
              className={`font-mono text-[11px] ${
                status?.configured ? 'text-[#C6FF3D]' : 'text-amber-300'
              }`}
            >
              {status?.configured ? 'Credentials detected' : 'Waiting for secrets'}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-[#9CA3AF]">
            Register an OAuth App in GitHub Developer Settings with the Authorization callback URL below, then store{' '}
            <span className="font-mono text-[#E5E7EB]">GITHUB_CLIENT_ID</span> and{' '}
            <span className="font-mono text-[#E5E7EB]">GITHUB_CLIENT_SECRET</span> inside environment secrets. Tokens stay strictly on the server inside protected session cookies.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <code
              data-testid="github-callback-uri"
              className="flex-1 overflow-x-auto rounded-md border border-white/10 bg-[#111317] px-3 py-2 font-mono text-[11px] text-[#E5E7EB] whitespace-nowrap"
            >
              {displayCallbackUrl}
            </code>
            <button
              type="button"
              onClick={() => void handleCopyCallback()}
              className="inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1.5 rounded-md border border-white/15 px-3 text-xs font-medium text-[#E5E7EB] hover:border-[#C6FF3D] hover:text-[#C6FF3D] cursor-pointer whitespace-nowrap"
            >
              {copiedCallback ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#C6FF3D]" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy URL
                </>
              )}
            </button>
          </div>
          <p className="text-[11px] text-[#7D8594]">
            Pushed backups store your Reel Maker bundle, Director JSON plan, and SRT subtitles inside your selected repository branch.
          </p>
        </div>
      )}

      {status?.connected && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end">
            <label className="sm:col-span-7 block space-y-1.5">
              <span className="text-xs font-medium text-[#C5C9D3]">Target repository</span>
              <select
                value={selectedRepoKey}
                onChange={(e) => setSelectedRepoKey(e.target.value)}
                disabled={loadingRepos || repos.length === 0}
                className="w-full min-h-[40px] rounded-lg border border-white/12 bg-[#090A0C] px-3 font-mono text-xs text-[#F5F6F3]"
              >
                {repos.length === 0 ? (
                  <option value="">No repositories found</option>
                ) : (
                  repos.map((r) => (
                    <option key={r.id} value={r.fullName}>
                      {r.fullName} ({r.defaultBranch}{r.isPrivate ? ' · private' : ''})
                    </option>
                  ))
                )}
              </select>
            </label>
            <div className="sm:col-span-5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => void loadRepos()}
                disabled={loadingRepos}
                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs font-medium text-[#D5D9E2] hover:border-white/35 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingRepos ? 'animate-spin' : ''}`} aria-hidden="true" />
                Refresh
              </button>
              <button
                type="button"
                onClick={() => setShowCreateRepo((v) => !v)}
                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs font-medium text-[#F5F6F3] hover:border-[#C6FF3D] hover:text-[#C6FF3D] cursor-pointer whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                New repo
              </button>
            </div>
          </div>

          {showCreateRepo && (
            <form
              onSubmit={(e) => void handleCreateRepo(e)}
              className="grid grid-cols-1 gap-3 rounded-lg border border-white/12 bg-[#090A0C] p-3.5 sm:grid-cols-12 sm:items-end"
            >
              <label className="sm:col-span-6 block space-y-1">
                <span className="text-[11px] text-[#9CA3AF]">Repository name</span>
                <input
                  type="text"
                  required
                  value={newRepoName}
                  onChange={(e) => setNewRepoName(e.target.value)}
                  className="w-full min-h-[36px] rounded-md border border-white/12 bg-[#111317] px-2.5 font-mono text-xs text-[#F5F6F3]"
                />
              </label>
              <label className="sm:col-span-3 inline-flex min-h-[36px] items-center gap-2 text-xs text-[#C5C9D3] cursor-pointer">
                <input
                  type="checkbox"
                  checked={newRepoPrivate}
                  onChange={(e) => setNewRepoPrivate(e.target.checked)}
                  className="accent-[#C6FF3D]"
                />
                Private repo
              </label>
              <button
                type="submit"
                disabled={creatingRepo}
                className="sm:col-span-3 min-h-[36px] rounded-md bg-[#C6FF3D] px-3 text-xs font-bold text-[#090A0C] hover:bg-[#D5FF6B] disabled:opacity-50 cursor-pointer"
              >
                {creatingRepo ? 'Creating...' : 'Create'}
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#C5C9D3]">Project JSON path</span>
              <input
                type="text"
                value={filePath}
                onChange={(e) => setFilePath(e.target.value)}
                className="w-full min-h-[38px] rounded-lg border border-white/12 bg-[#090A0C] px-3 font-mono text-xs text-[#F5F6F3]"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#C5C9D3]">Commit message (optional)</span>
              <input
                type="text"
                value={commitMessage}
                onChange={(e) => setCommitMessage(e.target.value)}
                placeholder={`Save ${activeProject.name} reel draft`}
                className="w-full min-h-[38px] rounded-lg border border-white/12 bg-[#090A0C] px-3 text-xs text-[#F5F6F3] placeholder:text-[#6B7280]"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4 text-xs text-[#C5C9D3]">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeDirectorJson}
                  onChange={(e) => setIncludeDirectorJson(e.target.checked)}
                  className="accent-[#C6FF3D]"
                />
                Include Director JSON
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeSrt}
                  onChange={(e) => setIncludeSrt(e.target.checked)}
                  className="accent-[#C6FF3D]"
                />
                Include .srt subtitles
              </label>
            </div>
            <button
              type="button"
              disabled={!selectedRepo || pushing}
              onClick={() => void handlePushProject()}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#C6FF3D] px-4 py-2 text-xs font-bold text-[#090A0C] hover:bg-[#D5FF6B] disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              {pushing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <CloudUpload className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {pushing ? 'Pushing...' : 'Push active reel to GitHub'}
            </button>
          </div>

          {lastPushedFiles.length > 0 && (
            <div className="rounded-lg border border-[#C6FF3D]/35 bg-[#C6FF3D]/8 p-3 text-xs space-y-1">
              <p className="font-semibold text-[#C6FF3D]">Committed to GitHub</p>
              <div className="flex flex-wrap gap-3">
                {lastPushedFiles.map((file) => (
                  <a
                    key={file.path}
                    href={file.htmlUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-[11px] text-[#F5F6F3] underline decoration-white/30 hover:text-[#C6FF3D]"
                  >
                    {file.path}
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                ))}
              </div>
            </div>
          )}

          {selectedRepo && (
            <div className="border-t border-white/10 pt-3.5 space-y-2">
              <p className="text-xs font-semibold text-[#D5D9E2]">
                Saved drafts in {selectedRepo.fullName}
                {loadingFiles ? ' · loading...' : ` (${repoFiles.length})`}
              </p>
              {repoFiles.length === 0 ? (
                <p className="text-[11px] text-[#8E95A4]">
                  No .reelmaker.json backups found inside root or projects/ yet.
                </p>
              ) : (
                <div className="divide-y divide-white/8 rounded-lg border border-white/10 bg-[#090A0C]">
                  {repoFiles.map((draft) => (
                    <div
                      key={draft.path}
                      className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                    >
                      <span className="truncate font-mono text-[11px] text-[#E5E7EB]">
                        {draft.path}
                      </span>
                      <button
                        type="button"
                        disabled={pullingPath === draft.path}
                        onClick={() => void handlePullFile(draft)}
                        className="inline-flex min-h-[30px] shrink-0 items-center gap-1.5 rounded border border-white/15 px-2.5 text-[11px] font-medium text-[#C6FF3D] hover:border-[#C6FF3D] cursor-pointer"
                      >
                        <CloudDownload className="h-3 w-3" aria-hidden="true" />
                        {pullingPath === draft.path ? 'Importing...' : 'Pull draft'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
