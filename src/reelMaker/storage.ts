import { DEFAULT_BRAND_COLORS, DEFAULT_BRAND_SETTINGS, createSeedProject, sanitizePlainText } from './rules';
import type { BrandSettings, MediaAssetMeta, ReferenceFrameCut, ReelProject } from './types';

export const PROJECTS_STORAGE_KEY = 'reel_maker_studio_projects_v1';
export const SETTINGS_STORAGE_KEY = 'reel_maker_studio_settings_v1';
export const ACTIVE_PROJECT_STORAGE_KEY = 'reel_maker_studio_active_id_v1';

const IDB_NAME = 'reel_maker_studio_idb_v1';
const IDB_VERSION = 1;
const BLOB_STORE = 'blobs';

function openAssetDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser. Large files cannot be cached offline.'));
      return;
    }
    const request = indexedDB.open(IDB_NAME, IDB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(BLOB_STORE)) {
        db.createObjectStore(BLOB_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Could not open IndexedDB asset storage.'));
  });
}

export async function saveBinaryBlob(id: string, blob: Blob): Promise<void> {
  const db = await openAssetDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(BLOB_STORE, 'readwrite');
    tx.objectStore(BLOB_STORE).put(blob, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Could not save file to IndexedDB.'));
  });
  db.close();
}

export async function loadBinaryBlob(id: string): Promise<Blob | null> {
  try {
    const db = await openAssetDb();
    const result = await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(BLOB_STORE, 'readonly');
      const req = tx.objectStore(BLOB_STORE).get(id);
      req.onsuccess = () => resolve(req.result instanceof Blob ? req.result : null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result;
  } catch {
    return null;
  }
}

export async function deleteBinaryBlob(id: string): Promise<void> {
  try {
    const db = await openAssetDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(BLOB_STORE, 'readwrite');
      tx.objectStore(BLOB_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // Ignore cleanup errors when storage is locked or absent
  }
}

export async function clearAllBinaryBlobs(): Promise<void> {
  try {
    const db = await openAssetDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(BLOB_STORE, 'readwrite');
      tx.objectStore(BLOB_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // Ignore cleanup failure
  }
}

export const BRAND_PHOTO_BLOB_ID = 'brand-kit-photo-v1';
export const BRAND_AVATAR_BLOB_ID = 'brand-kit-avatar-v1';

export async function loadImageElementFromBlobId(blobId: string | null | undefined): Promise<{ img: HTMLImageElement; url: string } | null> {
  if (!blobId) return null;
  const blob = await loadBinaryBlob(blobId);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  const loaded = await new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
  if (!loaded) {
    URL.revokeObjectURL(url);
    return null;
  }
  return { img: loaded, url };
}

export function loadBrandSettings(): BrandSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_BRAND_SETTINGS, colors: { ...DEFAULT_BRAND_COLORS } };
    const parsed = JSON.parse(raw) as Partial<BrandSettings>;
    const rawColors = parsed.colors;
    const pickHex = (candidate: unknown, fallback: string) =>
      typeof candidate === 'string' && /^#[0-9a-fA-F]{6}$/.test(candidate.trim())
        ? candidate.trim().toUpperCase()
        : fallback;
    const mode = parsed.avatarBadgeMode;
    return {
      ...DEFAULT_BRAND_SETTINGS,
      ...parsed,
      brandName: sanitizePlainText(parsed.brandName ?? DEFAULT_BRAND_SETTINGS.brandName),
      handle: sanitizePlainText(parsed.handle ?? DEFAULT_BRAND_SETTINGS.handle),
      website: sanitizePlainText(parsed.website ?? DEFAULT_BRAND_SETTINGS.website),
      contactNumber: sanitizePlainText(parsed.contactNumber ?? ''),
      tagline: sanitizePlainText(parsed.tagline ?? DEFAULT_BRAND_SETTINGS.tagline),
      colors: {
        primaryBlue: pickHex(rawColors?.primaryBlue, DEFAULT_BRAND_COLORS.primaryBlue),
        lime: pickHex(rawColors?.lime, DEFAULT_BRAND_COLORS.lime),
        orange: pickHex(rawColors?.orange, DEFAULT_BRAND_COLORS.orange),
        darkNavy: pickHex(rawColors?.darkNavy, DEFAULT_BRAND_COLORS.darkNavy),
        white: pickHex(rawColors?.white, DEFAULT_BRAND_COLORS.white),
      },
      brandPhotoBlobId: typeof parsed.brandPhotoBlobId === 'string' ? parsed.brandPhotoBlobId : null,
      brandAvatarBlobId: typeof parsed.brandAvatarBlobId === 'string' ? parsed.brandAvatarBlobId : null,
      avatarBadgeMode: mode === 'avatar' || mode === 'off' || mode === 'photo' ? mode : 'photo',
      ttsMonthlyQuotaChars: Math.max(
        0,
        Number.isFinite(Number(parsed.ttsMonthlyQuotaChars))
          ? Number(parsed.ttsMonthlyQuotaChars)
          : DEFAULT_BRAND_SETTINGS.ttsMonthlyQuotaChars
      ),
      ttsUsedChars: Math.max(
        0,
        Number.isFinite(Number(parsed.ttsUsedChars)) ? Number(parsed.ttsUsedChars) : 0
      ),
    };
  } catch {
    return { ...DEFAULT_BRAND_SETTINGS, colors: { ...DEFAULT_BRAND_COLORS } };
  }
}

export function persistBrandSettings(settings: BrandSettings): string | null {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    return null;
  } catch {
    return 'Browser storage is full. Brand settings could not be saved.';
  }
}

export function loadProjects(brand: BrandSettings): ReelProject[] {
  try {
    const raw = localStorage.getItem(PROJECTS_STORAGE_KEY);
    if (!raw) return [createSeedProject(brand)];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [createSeedProject(brand)];
    }
    return parsed as ReelProject[];
  } catch {
    return [createSeedProject(brand)];
  }
}

export function persistProjects(projects: ReelProject[]): string | null {
  try {
    localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(projects));
    return null;
  } catch {
    try {
      // Retry without reference video frame data URLs if localStorage quota is tight
      const compact = projects.map((proj) => ({
        ...proj,
        assets: proj.assets.map((asset) => ({
          ...asset,
          referenceFrames: asset.referenceFrames.map((frame) => ({ ...frame, dataUrl: '' })),
        })),
      }));
      localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(compact));
      return 'Project metadata saved without cached video contact-sheet thumbnails due to browser storage limits.';
    } catch {
      return 'Browser storage quota exceeded. Export your project as JSON to avoid losing work.';
    }
  }
}

export function loadActiveProjectId(fallbackId: string): string {
  try {
    return localStorage.getItem(ACTIVE_PROJECT_STORAGE_KEY) || fallbackId;
  } catch {
    return fallbackId;
  }
}

export function persistActiveProjectId(id: string): void {
  try {
    localStorage.setItem(ACTIVE_PROJECT_STORAGE_KEY, id);
  } catch {
    // Non-fatal
  }
}

export function clearReelMakerStorage(): void {
  try {
    localStorage.removeItem(PROJECTS_STORAGE_KEY);
    localStorage.removeItem(SETTINGS_STORAGE_KEY);
    localStorage.removeItem(ACTIVE_PROJECT_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export async function readImageMetaAndThumbnail(
  file: Blob,
  maxThumbPx = 360
): Promise<{ width: number; height: number; thumbnailDataUrl: string }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode the uploaded image file.'));
      el.src = url;
    });

    const width = img.naturalWidth || 1080;
    const height = img.naturalHeight || 1080;
    const scale = Math.min(1, maxThumbPx / Math.max(width, height));
    const tw = Math.max(1, Math.round(width * scale));
    const th = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = tw;
    canvas.height = th;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable.');
    }
    ctx.drawImage(img, 0, 0, tw, th);
    const usePng = file.type === 'image/png' || file.type === 'image/webp';
    const thumbnailDataUrl = usePng
      ? canvas.toDataURL('image/png')
      : canvas.toDataURL('image/jpeg', 0.8);

    return { width, height, thumbnailDataUrl };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function readVideoMetaAndThumbnail(
  source: Blob | string,
  maxThumbPx = 360
): Promise<{ width: number; height: number; durationSec: number; thumbnailDataUrl: string }> {
  const objectUrl = typeof source === 'string' ? null : URL.createObjectURL(source);
  const src = objectUrl ?? (source as string);
  try {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.crossOrigin = 'anonymous';
    video.src = src;

    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(
        () => reject(new Error('Timed out reading video metadata.')),
        12000
      );
      video.onloadeddata = () => {
        window.clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('Could not load video file. Try an MP4 or WebM clip.'));
      };
    });

    const durationSec = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    const width = video.videoWidth || 1080;
    const height = video.videoHeight || 1920;
    if (durationSec > 0.25) {
      await seekVideo(video, Math.min(0.4, durationSec * 0.1));
    }

    const scale = Math.min(1, maxThumbPx / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext('2d');
    let thumbnailDataUrl = '';
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      thumbnailDataUrl = canvas.toDataURL('image/jpeg', 0.78);
    }

    return {
      width,
      height,
      durationSec: Number(durationSec.toFixed(2)),
      thumbnailDataUrl,
    };
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

function seekVideo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve) => {
    const clamped = Math.max(0, Math.min(Math.max(0, (video.duration || 0) - 0.04), timeSec));
    if (Math.abs(video.currentTime - clamped) < 0.02) {
      resolve();
      return;
    }
    const timer = window.setTimeout(resolve, 2500);
    const done = () => {
      window.clearTimeout(timer);
      video.removeEventListener('seeked', done);
      resolve();
    };
    video.addEventListener('seeked', done);
    video.currentTime = clamped;
  });
}

/**
 * Extracts one frame every 2 seconds from a reference video and marks visual
 * scene cuts using normalized frame-to-frame luminance delta.
 */
export async function analyzeReferenceVideo(
  source: Blob | string,
  intervalSec = 2,
  onProgress?: (pct: number) => void
): Promise<{ durationSec: number; frames: ReferenceFrameCut[] }> {
  const objectUrl = typeof source === 'string' ? null : URL.createObjectURL(source);
  const src = objectUrl ?? (source as string);
  try {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.crossOrigin = 'anonymous';
    video.src = src;

    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(
        () => reject(new Error('Timed out while opening reference video for analysis.')),
        14000
      );
      video.onloadeddata = () => {
        window.clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('Browser could not decode this reference video.'));
      };
    });

    const durationSec = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    if (durationSec <= 0) {
      throw new Error('Reference video reported zero duration.');
    }

    const timestamps: number[] = [];
    for (let t = 0; t < durationSec && timestamps.length < 30; t += intervalSec) {
      timestamps.push(Number(t.toFixed(1)));
    }
    if (timestamps.length === 0) timestamps.push(0);

    const aspect = (video.videoWidth || 9) / (video.videoHeight || 16);
    const frameW = 144;
    const frameH = Math.max(80, Math.round(frameW / Math.max(0.4, Math.min(2.2, aspect))));
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = frameW;
    thumbCanvas.height = frameH;
    const thumbCtx = thumbCanvas.getContext('2d');

    const probeCanvas = document.createElement('canvas');
    probeCanvas.width = 48;
    probeCanvas.height = 48;
    const probeCtx = probeCanvas.getContext('2d', { willReadFrequently: true });

    if (!thumbCtx || !probeCtx) {
      throw new Error('Canvas 2D context unavailable for frame extraction.');
    }

    let prevLuma: Float32Array | null = null;
    const frames: ReferenceFrameCut[] = [];

    for (let i = 0; i < timestamps.length; i += 1) {
      const t = timestamps[i];
      await seekVideo(video, t);
      thumbCtx.drawImage(video, 0, 0, frameW, frameH);
      probeCtx.drawImage(video, 0, 0, 48, 48);
      const pixels = probeCtx.getImageData(0, 0, 48, 48).data;
      const luma = new Float32Array(48 * 48);
      for (let p = 0; p < luma.length; p += 1) {
        const idx = p * 4;
        luma[p] = 0.299 * pixels[idx] + 0.587 * pixels[idx + 1] + 0.114 * pixels[idx + 2];
      }

      let deltaScore = 0;
      if (prevLuma) {
        let diff = 0;
        for (let p = 0; p < luma.length; p += 1) {
          diff += Math.abs(luma[p] - prevLuma[p]);
        }
        deltaScore = Number((diff / (luma.length * 255)).toFixed(3));
      }
      prevLuma = luma;

      frames.push({
        id: `frame-${i}`,
        timeSec: t,
        dataUrl: thumbCanvas.toDataURL('image/jpeg', 0.68),
        deltaScore,
        isCut: i === 0 || deltaScore >= 0.18,
        label: i === 0 ? 'hook' : '',
      });
      onProgress?.(Math.round(((i + 1) / timestamps.length) * 100));
    }

    return { durationSec: Number(durationSec.toFixed(2)), frames };
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Optional local background cutout helper for person photos shot against
 * relatively uniform backdrops. Samples outer border color and flood-clears
 * connected pixels within tolerance, returning a transparent PNG blob.
 */
export async function removeSolidBackgroundInBrowser(
  sourceBlob: Blob,
  tolerance = 42
): Promise<{ blob: Blob; thumbnailDataUrl: string }> {
  const url = URL.createObjectURL(sourceBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode person photo for background removal.'));
      el.src = url;
    });

    const maxDim = 960;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const w = Math.max(1, Math.round((img.naturalWidth || 400) * scale));
    const h = Math.max(1, Math.round((img.naturalHeight || 400) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas 2D unavailable.');
    ctx.drawImage(img, 0, 0, w, h);

    const imageData = ctx.getImageData(0, 0, w, h);
    const data = imageData.data;

    // Average color along the 4 image corners as backdrop reference
    const cornerCoords = [
      [0, 0],
      [w - 1, 0],
      [0, h - 1],
      [w - 1, h - 1],
    ];
    let bgR = 0;
    let bgG = 0;
    let bgB = 0;
    for (const [cx, cy] of cornerCoords) {
      const idx = (cy * w + cx) * 4;
      bgR += data[idx];
      bgG += data[idx + 1];
      bgB += data[idx + 2];
    }
    bgR /= 4;
    bgG /= 4;
    bgB /= 4;

    const visited = new Uint8Array(w * h);
    const queue = new Int32Array(w * h);
    let head = 0;
    let tail = 0;

    const enqueue = (x: number, y: number) => {
      const pos = y * w + x;
      if (visited[pos]) return;
      visited[pos] = 1;
      queue[tail] = pos;
      tail += 1;
    };

    for (let x = 0; x < w; x += 1) {
      enqueue(x, 0);
      enqueue(x, h - 1);
    }
    for (let y = 0; y < h; y += 1) {
      enqueue(0, y);
      enqueue(w - 1, y);
    }

    const tolSq = tolerance * tolerance * 3;
    const softTolSq = (tolerance + 18) * (tolerance + 18) * 3;

    while (head < tail) {
      const pos = queue[head];
      head += 1;
      const idx = pos * 4;
      const dr = data[idx] - bgR;
      const dg = data[idx + 1] - bgG;
      const db = data[idx + 2] - bgB;
      const distSq = dr * dr + dg * dg + db * db;
      if (distSq > softTolSq) continue;

      if (distSq <= tolSq) {
        data[idx + 3] = 0;
        const x = pos % w;
        const y = (pos - x) / w;
        if (x > 0) enqueue(x - 1, y);
        if (x < w - 1) enqueue(x + 1, y);
        if (y > 0) enqueue(x, y - 1);
        if (y < h - 1) enqueue(x, y + 1);
      } else {
        const factor = (distSq - tolSq) / Math.max(1, softTolSq - tolSq);
        data[idx + 3] = Math.round(data[idx + 3] * factor);
      }
    }

    ctx.putImageData(imageData, 0, 0);
    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Could not encode cutout PNG.'))),
        'image/png'
      );
    });
    const thumbMeta = await readImageMetaAndThumbnail(pngBlob, 360);
    return { blob: pngBlob, thumbnailDataUrl: thumbMeta.thumbnailDataUrl };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function loadImageElementForAsset(
  asset: MediaAssetMeta
): Promise<HTMLImageElement | null> {
  let src = asset.sourceUrl || asset.thumbnailDataUrl;
  let objectUrl: string | null = null;
  if (asset.kind === 'image') {
    const blob = await loadBinaryBlob(asset.id);
    if (blob) {
      objectUrl = URL.createObjectURL(blob);
      src = objectUrl;
    }
  }
  if (!src) return null;
  return new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      resolve(img);
    };
    img.onerror = () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      if (asset.thumbnailDataUrl && asset.thumbnailDataUrl !== src) {
        const fallback = new Image();
        fallback.crossOrigin = 'anonymous';
        fallback.onload = () => resolve(fallback);
        fallback.onerror = () => resolve(null);
        fallback.src = asset.thumbnailDataUrl;
        return;
      }
      resolve(null);
    };
    img.src = src;
  });
}

export async function loadVideoElementForAsset(
  asset: MediaAssetMeta
): Promise<{ video: HTMLVideoElement; objectUrl: string | null } | null> {
  if (asset.kind !== 'video') return null;
  let objectUrl: string | null = null;
  let src = asset.sourceUrl || '';
  const blob = await loadBinaryBlob(asset.id);
  if (blob) {
    objectUrl = URL.createObjectURL(blob);
    src = objectUrl;
  }
  if (!src) return null;

  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.loop = true;
    video.preload = 'auto';
    video.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => {
      if (video.readyState >= 1) {
        resolve({ video, objectUrl });
      } else {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        resolve(null);
      }
    }, 10000);
    const finish = () => {
      window.clearTimeout(timer);
      video.onloadeddata = null;
      video.onerror = null;
      resolve({ video, objectUrl });
    };
    video.onloadeddata = finish;
    video.onerror = () => {
      window.clearTimeout(timer);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      resolve(null);
    };
    video.src = src;
  });
}
