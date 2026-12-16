import type {
  AdminSupportConfig,
  AiProviderConfig,
  ExperienceMode,
  GenerationJobRecord,
  InterfaceLanguage,
  MediaAssetItem,
  StudioProject,
  SubtitleCue,
  WorkspacePreferences,
} from './types';

const KEYS = {
  projects: 'techman_ai_studio_projects_v1',
  jobs: 'techman_ai_studio_jobs_v1',
  mediaMeta: 'techman_ai_studio_media_meta_v1',
  providers: 'techman_ai_studio_providers_v1',
  admin: 'techman_ai_studio_admin_v1',
  prefs: 'techman_ai_studio_prefs_v1',
  mode: 'techman_ai_studio_mode_v1',
  uiLang: 'techman_ai_studio_ui_lang_v1',
  exportUsage: 'techman_pro_export_usage_v1',
};

const DB_NAME = 'techman_ai_video_studio_db';
const STORE_NAME = 'media_blobs';

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveMediaBlob(id: string, blob: Blob): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(blob, id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // IndexedDB unavailable in restricted environments; memory URL remains active for session
  }
}

export async function loadMediaBlob(id: string): Promise<Blob | null> {
  try {
    const db = await openMediaDb();
    return await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve((req.result as Blob | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function deleteMediaBlob(id: string): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage cleanup error
  }
}

export async function estimateWorkspaceStorageStats(): Promise<{
  localStorageBytes: number;
  indexedDbCount: number;
  indexedDbBytes: number;
}> {
  let localStorageBytes = 0;
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i) || '';
      const val = localStorage.getItem(key) || '';
      localStorageBytes += (key.length + val.length) * 2;
    }
  } catch {
    localStorageBytes = 0;
  }

  let indexedDbCount = 0;
  let indexedDbBytes = 0;
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const items = (req.result as unknown[]) || [];
        indexedDbCount = items.length;
        for (const item of items) {
          if (item && typeof (item as Blob).size === 'number') {
            indexedDbBytes += (item as Blob).size;
          }
        }
        resolve();
      };
      req.onerror = () => resolve();
    });
  } catch {
    indexedDbCount = 0;
  }
  return { localStorageBytes, indexedDbCount, indexedDbBytes };
}

export function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function saveJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors cleanly
  }
}

function getCurrentMonthKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export const storageApi = {
  loadProjects: (fallback: StudioProject[]) => loadJson(KEYS.projects, fallback),
  saveProjects: (projects: StudioProject[]) => saveJson(KEYS.projects, projects),

  loadJobs: (fallback: GenerationJobRecord[]) => loadJson(KEYS.jobs, fallback),
  saveJobs: (jobs: GenerationJobRecord[]) => saveJson(KEYS.jobs, jobs.slice(0, 60)),

  loadMediaMeta: (fallback: MediaAssetItem[]) => loadJson(KEYS.mediaMeta, fallback),
  saveMediaMeta: (items: MediaAssetItem[]) =>
    saveJson(
      KEYS.mediaMeta,
      items.map((item) => ({
        ...item,
        url: item.url.startsWith('blob:') ? '' : item.url,
      }))
    ),

  loadProviders: (fallback: AiProviderConfig[]) => loadJson(KEYS.providers, fallback),
  saveProviders: (providers: AiProviderConfig[]) => saveJson(KEYS.providers, providers),

  loadAdmin: (fallback: AdminSupportConfig) => loadJson(KEYS.admin, fallback),
  saveAdmin: (config: AdminSupportConfig) => saveJson(KEYS.admin, config),

  loadPrefs: (fallback: WorkspacePreferences) => loadJson(KEYS.prefs, fallback),
  savePrefs: (prefs: WorkspacePreferences) => saveJson(KEYS.prefs, prefs),

  loadMode: (fallback: ExperienceMode = 'beginner') => loadJson<ExperienceMode>(KEYS.mode, fallback),
  saveMode: (mode: ExperienceMode) => saveJson(KEYS.mode, mode),

  loadUiLanguage: (fallback: InterfaceLanguage = 'en') =>
    loadJson<InterfaceLanguage>(KEYS.uiLang, fallback),
  saveUiLanguage: (lang: InterfaceLanguage) => saveJson(KEYS.uiLang, lang),

  loadMonthlyExportCount: () => {
    const monthKey = getCurrentMonthKey();
    const saved = loadJson<{ monthKey: string; count: number }>(KEYS.exportUsage, {
      monthKey,
      count: 0,
    });
    return saved.monthKey === monthKey ? saved : { monthKey, count: 0 };
  },
  incrementMonthlyExportCount: () => {
    const curr = storageApi.loadMonthlyExportCount();
    const next = { monthKey: curr.monthKey, count: curr.count + 1 };
    saveJson(KEYS.exportUsage, next);
    return next;
  },
};

export function buildWhatsappChatUrl(rawNumber: string, presetMessage?: string): string {
  const trimmed = rawNumber.trim();
  const digitsOnly = trimmed.replace(/[^\d]/g, '');
  let normalized = digitsOnly || '94710108803';
  if (!trimmed.startsWith('+') && digitsOnly.length === 10 && digitsOnly.startsWith('0')) {
    normalized = `94${digitsOnly.slice(1)}`;
  }
  const base = `https://wa.me/${normalized}`;
  if (!presetMessage) return base;
  return `${base}?text=${encodeURIComponent(presetMessage)}`;
}

export function formatTimecodeSrt(totalSec: number): string {
  const safe = Math.max(0, totalSec);
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000) % 1000;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function formatTimecodeDisplay(totalSec: number): string {
  const safe = Math.max(0, totalSec);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe - Math.floor(safe)) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function subtitlesToSrt(cues: SubtitleCue[]): string {
  return cues
    .map(
      (cue, idx) =>
        `${idx + 1}\n${formatTimecodeSrt(cue.startSec)} --> ${formatTimecodeSrt(cue.endSec)}\n${cue.text.trim()}`
    )
    .join('\n\n');
}

export function subtitlesToVtt(cues: SubtitleCue[]): string {
  const body = cues
    .map((cue) => {
      const start = formatTimecodeSrt(cue.startSec).replace(',', '.');
      const end = formatTimecodeSrt(cue.endSec).replace(',', '.');
      return `${start} --> ${end}\n${cue.text.trim()}`;
    })
    .join('\n\n');
  return `WEBVTT\n\n${body}`;
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
