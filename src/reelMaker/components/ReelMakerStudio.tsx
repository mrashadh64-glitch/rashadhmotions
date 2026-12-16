import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clapperboard,
  Download,
  FileText,
  Film,
  FolderKanban,
  GitBranch,
  Image as ImageIcon,
  Mic,
  Settings,
  SlidersHorizontal,
  Type,
  Upload,
  X,
} from 'lucide-react';
import {
  autoPairCutoutsToLines,
  mergeCreatorPackAssets,
} from '../creatorPack';
import { applyDirectorPlanToProject, type DirectorReelPlan } from '../director';
import type { ReferenceVideoSpec } from '../../types/studio';
import {
  analyzeVoiceBuffer,
  decodeAudioBlob,
  normalizeVoiceBuffer,
} from '../audioEngine';
import { downloadProjectJson } from '../exporter';
import {
  DEFAULT_BRAND_SETTINGS,
  FPS,
  buildCaptionAndCover,
  buildStructuredScript,
  createProject,
  createProjectFromDayDraft,
  createSeedProject,
  evaluateExportReadiness,
  getEffectiveTotalDuration,
  getPosterMaskStatus,
  mapSegmentsToScriptLines,
  parseProjectBundle,
  rebalanceReferenceTimings,
  sanitizePlainText,
} from '../rules';
import {
  BRAND_AVATAR_BLOB_ID,
  BRAND_PHOTO_BLOB_ID,
  clearAllBinaryBlobs,
  clearReelMakerStorage,
  deleteBinaryBlob,
  loadActiveProjectId,
  loadBinaryBlob,
  loadBrandSettings,
  loadImageElementForAsset,
  loadImageElementFromBlobId,
  loadProjects,
  loadVideoElementForAsset,
  persistActiveProjectId,
  persistBrandSettings,
  persistProjects,
  readImageMetaAndThumbnail,
  readVideoMetaAndThumbnail,
  saveBinaryBlob,
} from '../storage';
import { parseSixLineScript } from '../sixLineWorkflow';
import type {
  AssetTag,
  AudioMixSettings,
  BrandSettings,
  CaptionCoverData,
  IncomingDayDraft,
  LineTimingMapping,
  MediaAssetMeta,
  ReelProject,
  ReelScreenId,
  ScriptLine,
  StylePresetId,
} from '../types';
import { CaptionCoverScreen } from './CaptionCoverScreen';
import { DirectorScreen } from './DirectorScreen';
import { ExportScreen } from './ExportScreen';
import { LibraryScreen } from './LibraryScreen';
import { ProjectsScreen } from './ProjectsScreen';
import { ScriptScreen } from './ScriptScreen';
import { SettingsScreen } from './SettingsScreen';
import { TimelineScreen } from './TimelineScreen';
import { VoiceScreen } from './VoiceScreen';

interface ReelMakerStudioProps {
  referenceVideos: ReferenceVideoSpec[];
  incomingDayDraft?: IncomingDayDraft | null;
}

const SCREENS: Array<{
  id: ReelScreenId;
  label: string;
  stepHint: string;
  icon: typeof FolderKanban;
}> = [
  { id: 'director', label: 'Director JSON', stepHint: 'Techman Director', icon: Clapperboard },
  { id: 'projects', label: 'Projects', stepHint: 'Manage drafts', icon: FolderKanban },
  { id: 'library', label: 'Library', stepHint: 'Step 1 of 6', icon: ImageIcon },
  { id: 'script', label: 'Script', stepHint: 'Step 2 of 6', icon: FileText },
  { id: 'voice', label: 'Voice', stepHint: 'Step 3 of 6', icon: Mic },
  { id: 'timeline', label: 'Timeline', stepHint: 'Step 4 of 6', icon: SlidersHorizontal },
  { id: 'caption', label: 'Caption & Cover', stepHint: 'Step 5 of 6', icon: Type },
  { id: 'export', label: 'Export', stepHint: 'Step 6 of 6', icon: Film },
  { id: 'settings', label: 'Settings', stepHint: 'Defaults', icon: Settings },
];

export function ReelMakerStudio({
  referenceVideos,
  incomingDayDraft,
}: ReelMakerStudioProps) {
  const [brand, setBrand] = useState<BrandSettings>(() => loadBrandSettings());
  const [projects, setProjects] = useState<ReelProject[]>(() =>
    loadProjects(loadBrandSettings()).map((proj) =>
      !proj.creatorPackLoaded && proj.assets.length === 0
        ? mergeCreatorPackAssets(proj).project
        : proj
    )
  );
  const [activeProjectId, setActiveProjectId] = useState<string>(() => {
    const initial = loadProjects(loadBrandSettings());
    const stored = loadActiveProjectId(initial[0].id);
    return initial.some((p) => p.id === stored) ? stored : initial[0].id;
  });
  const [activeScreen, setActiveScreen] = useState<ReelScreenId>('director');
  const [banner, setBanner] = useState<{ text: string; tone: 'info' | 'warn' | 'error' } | null>(
    null
  );
  const [imageMap, setImageMap] = useState<Map<string, HTMLImageElement>>(() => new Map());
  const [videoMap, setVideoMap] = useState<Map<string, HTMLVideoElement>>(() => new Map());
  const [githubLogin, setGithubLogin] = useState<string | null>(null);
  const [voiceBuffer, setVoiceBuffer] = useState<AudioBuffer | null>(null);
  const [voiceAudioUrl, setVoiceAudioUrl] = useState<string | null>(null);
  const [uploadedMusicBuffer, setUploadedMusicBuffer] = useState<AudioBuffer | null>(null);
  const [brandPhoto, setBrandPhoto] = useState<{ img: HTMLImageElement; url: string } | null>(null);
  const [brandAvatar, setBrandAvatar] = useState<{ img: HTMLImageElement; url: string } | null>(null);

  const voiceUrlRef = useRef<string | null>(null);
  const brandPhotoUrlRef = useRef<string | null>(null);
  const brandAvatarUrlRef = useRef<string | null>(null);
  const lastDraftNonceRef = useRef<number | null>(null);
  const headerImportRef = useRef<HTMLInputElement | null>(null);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? projects[0],
    [projects, activeProjectId]
  );

  const showBanner = useCallback((text: string, tone: 'info' | 'warn' | 'error' = 'info') => {
    setBanner({ text: sanitizePlainText(text), tone });
  }, []);

  const handleEmojiRejected = useCallback(
    (msg: string) => {
      showBanner(msg, 'warn');
    },
    [showBanner]
  );

  // Persist projects, brand settings, and active selection to localStorage
  useEffect(() => {
    const err = persistProjects(projects);
    if (err) setBanner({ text: err, tone: 'warn' });
  }, [projects]);

  useEffect(() => {
    const err = persistBrandSettings(brand);
    if (err) setBanner({ text: err, tone: 'warn' });
  }, [brand]);

  useEffect(() => {
    persistActiveProjectId(activeProjectId);
  }, [activeProjectId]);

  // Accept incoming day draft handed over from the 100-Day Plan tab
  useEffect(() => {
    if (!incomingDayDraft || incomingDayDraft.nonce === lastDraftNonceRef.current) return;
    lastDraftNonceRef.current = incomingDayDraft.nonce;
    const created = createProjectFromDayDraft(incomingDayDraft, brand);
    setProjects((prev) => [created, ...prev]);
    setActiveProjectId(created.id);
    setActiveScreen('script');
    showBanner(`Created Reel Maker draft "${created.name}" from 100-Day Plan.`, 'info');
  }, [incomingDayDraft, brand, showBanner]);

  // Hydrate HTMLImageElement cache from IndexedDB / thumbnail URLs for active project
  useEffect(() => {
    let cancelled = false;
    const imageAssets = activeProject.assets.filter((a) => a.kind === 'image');
    const createdObjectUrls: string[] = [];

    void Promise.all(
      imageAssets.map(async (asset) => {
        const img = await loadImageElementForAsset(asset);
        if (img && img.src.startsWith('blob:')) createdObjectUrls.push(img.src);
        return [asset.id, img] as const;
      })
    ).then((entries) => {
      if (cancelled) {
        createdObjectUrls.forEach((u) => URL.revokeObjectURL(u));
        return;
      }
      const next = new Map<string, HTMLImageElement>();
      for (const [id, img] of entries) {
        if (img) next.set(id, img);
      }
      setImageMap((prev) => {
        prev.forEach((oldImg) => {
          if (oldImg.src.startsWith('blob:') && !createdObjectUrls.includes(oldImg.src)) {
            URL.revokeObjectURL(oldImg.src);
          }
        });
        return next;
      });
    });

    return () => {
      cancelled = true;
    };
  }, [activeProject.id, activeProject.assets]);

  // Hydrate HTMLVideoElement map for live MP4 scene clips
  useEffect(() => {
    let cancelled = false;
    const videoAssets = activeProject.assets.filter((a) => a.kind === 'video');
    const createdUrls: string[] = [];

    if (videoAssets.length === 0) {
      setVideoMap(new Map());
      return;
    }

    void Promise.all(
      videoAssets.map(async (asset) => {
        const loaded = await loadVideoElementForAsset(asset);
        if (loaded?.objectUrl) createdUrls.push(loaded.objectUrl);
        return [asset.id, loaded?.video ?? null] as const;
      })
    ).then((entries) => {
      if (cancelled) {
        createdUrls.forEach((u) => URL.revokeObjectURL(u));
        return;
      }
      const next = new Map<string, HTMLVideoElement>();
      for (const [id, vid] of entries) {
        if (vid) next.set(id, vid);
      }
      setVideoMap(next);
    });

    return () => {
      cancelled = true;
      createdUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [activeProject.id, activeProject.assets]);

  // Check GitHub OAuth session badge quietly once on mount
  useEffect(() => {
    let active = true;
    fetch('/api/auth/status', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { connected?: boolean; user?: { login?: string } } | null) => {
        if (active) setGithubLogin(data?.connected && data.user?.login ? data.user.login : null);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  // Hydrate voice blob from IndexedDB when active project voice changes
  useEffect(() => {
    let cancelled = false;
    const voiceId = activeProject.voice?.id;
    if (!voiceId) {
      if (voiceUrlRef.current) {
        URL.revokeObjectURL(voiceUrlRef.current);
        voiceUrlRef.current = null;
      }
      setVoiceAudioUrl(null);
      setVoiceBuffer(null);
      return;
    }

    void loadBinaryBlob(voiceId).then(async (blob) => {
      if (cancelled) return;
      if (!blob) {
        if (voiceUrlRef.current) {
          URL.revokeObjectURL(voiceUrlRef.current);
          voiceUrlRef.current = null;
        }
        setVoiceAudioUrl(null);
        setVoiceBuffer(null);
        return;
      }
      const url = URL.createObjectURL(blob);
      if (voiceUrlRef.current) URL.revokeObjectURL(voiceUrlRef.current);
      voiceUrlRef.current = url;
      setVoiceAudioUrl(url);
      try {
        const decoded = await decodeAudioBlob(blob);
        if (!cancelled) setVoiceBuffer(decoded);
      } catch {
        if (!cancelled) setVoiceBuffer(null);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [activeProject.id, activeProject.voice?.id]);

  // Hydrate optional uploaded music blob
  useEffect(() => {
    let cancelled = false;
    const musicId = activeProject.audio.uploadedMusicId;
    if (!musicId) {
      setUploadedMusicBuffer(null);
      return;
    }
    void loadBinaryBlob(musicId).then(async (blob) => {
      if (cancelled || !blob) return;
      try {
        const decoded = await decodeAudioBlob(blob);
        if (!cancelled) setUploadedMusicBuffer(decoded);
      } catch {
        if (!cancelled) setUploadedMusicBuffer(null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeProject.id, activeProject.audio.uploadedMusicId]);

  // Hydrate Brand Kit photo and cartoon avatar images from IndexedDB
  useEffect(() => {
    let cancelled = false;
    const blobId = brand.brandPhotoBlobId;
    if (!blobId) {
      if (brandPhotoUrlRef.current) {
        URL.revokeObjectURL(brandPhotoUrlRef.current);
        brandPhotoUrlRef.current = null;
      }
      setBrandPhoto(null);
      return;
    }
    void loadImageElementFromBlobId(blobId).then((loaded) => {
      if (cancelled) {
        if (loaded?.url) URL.revokeObjectURL(loaded.url);
        return;
      }
      if (brandPhotoUrlRef.current && brandPhotoUrlRef.current !== loaded?.url) {
        URL.revokeObjectURL(brandPhotoUrlRef.current);
      }
      brandPhotoUrlRef.current = loaded?.url ?? null;
      setBrandPhoto(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [brand.brandPhotoBlobId]);

  useEffect(() => {
    let cancelled = false;
    const blobId = brand.brandAvatarBlobId;
    if (!blobId) {
      if (brandAvatarUrlRef.current) {
        URL.revokeObjectURL(brandAvatarUrlRef.current);
        brandAvatarUrlRef.current = null;
      }
      setBrandAvatar(null);
      return;
    }
    void loadImageElementFromBlobId(blobId).then((loaded) => {
      if (cancelled) {
        if (loaded?.url) URL.revokeObjectURL(loaded.url);
        return;
      }
      if (brandAvatarUrlRef.current && brandAvatarUrlRef.current !== loaded?.url) {
        URL.revokeObjectURL(brandAvatarUrlRef.current);
      }
      brandAvatarUrlRef.current = loaded?.url ?? null;
      setBrandAvatar(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [brand.brandAvatarBlobId]);

  useEffect(() => {
    return () => {
      if (voiceUrlRef.current) URL.revokeObjectURL(voiceUrlRef.current);
      if (brandPhotoUrlRef.current) URL.revokeObjectURL(brandPhotoUrlRef.current);
      if (brandAvatarUrlRef.current) URL.revokeObjectURL(brandAvatarUrlRef.current);
    };
  }, []);

  const activeBrandAvatarImage = useMemo(() => {
    const mode = brand.avatarBadgeMode ?? 'photo';
    if (mode === 'off') return null;
    if (mode === 'avatar') return brandAvatar?.img ?? brandPhoto?.img ?? null;
    return brandPhoto?.img ?? brandAvatar?.img ?? null;
  }, [brand.avatarBadgeMode, brandPhoto, brandAvatar]);

  const handleUploadBrandImage = useCallback(
    async (slot: 'photo' | 'avatar', file: File) => {
      if (!file.type.startsWith('image/')) {
        showBanner('Please upload an image file (PNG, JPG, or WebP).', 'error');
        return;
      }
      const blobId = slot === 'photo' ? BRAND_PHOTO_BLOB_ID : BRAND_AVATAR_BLOB_ID;
      try {
        await saveBinaryBlob(blobId, file);
        const loaded = await loadImageElementFromBlobId(blobId);
        if (!loaded) {
          throw new Error('Could not decode the uploaded image file.');
        }
        if (slot === 'photo') {
          if (brandPhotoUrlRef.current) URL.revokeObjectURL(brandPhotoUrlRef.current);
          brandPhotoUrlRef.current = loaded.url;
          setBrandPhoto(loaded);
          setBrand((prev) => ({
            ...prev,
            brandPhotoBlobId: blobId,
            avatarBadgeMode: 'photo',
          }));
          showBanner('Saved creator photo in browser IndexedDB for every reel.', 'info');
        } else {
          if (brandAvatarUrlRef.current) URL.revokeObjectURL(brandAvatarUrlRef.current);
          brandAvatarUrlRef.current = loaded.url;
          setBrandAvatar(loaded);
          setBrand((prev) => ({
            ...prev,
            brandAvatarBlobId: blobId,
            avatarBadgeMode: 'avatar',
          }));
          showBanner('Saved cartoon avatar in browser IndexedDB for every reel.', 'info');
        }
      } catch (err) {
        showBanner(
          err instanceof Error ? err.message : 'Could not save brand image.',
          'error'
        );
      }
    },
    [showBanner]
  );

  const handleRemoveBrandImage = useCallback(
    (slot: 'photo' | 'avatar') => {
      const blobId = slot === 'photo' ? BRAND_PHOTO_BLOB_ID : BRAND_AVATAR_BLOB_ID;
      void deleteBinaryBlob(blobId);
      if (slot === 'photo') {
        if (brandPhotoUrlRef.current) {
          URL.revokeObjectURL(brandPhotoUrlRef.current);
          brandPhotoUrlRef.current = null;
        }
        setBrandPhoto(null);
        setBrand((prev) => ({ ...prev, brandPhotoBlobId: null }));
        showBanner('Removed creator photo from Brand Kit.', 'info');
      } else {
        if (brandAvatarUrlRef.current) {
          URL.revokeObjectURL(brandAvatarUrlRef.current);
          brandAvatarUrlRef.current = null;
        }
        setBrandAvatar(null);
        setBrand((prev) => ({ ...prev, brandAvatarBlobId: null }));
        showBanner('Removed cartoon avatar from Brand Kit.', 'info');
      }
    },
    [showBanner]
  );

  const updateActiveProject = useCallback(
    (updater: (prev: ReelProject) => ReelProject) => {
      setProjects((prev) =>
        prev.map((proj) =>
          proj.id === activeProject.id
            ? { ...updater(proj), updatedAt: new Date().toISOString() }
            : proj
        )
      );
    },
    [activeProject.id]
  );

  const patchActiveProject = useCallback(
    (patch: Partial<ReelProject>) => {
      updateActiveProject((prev) => ({ ...prev, ...patch }));
    },
    [updateActiveProject]
  );

  const handleCreateProject = (input: Parameters<typeof createProject>[0] extends infer P ? Omit<P, 'brand'> : never) => {
    const created = createProject({ ...input, brand });
    setProjects((prev) => [created, ...prev]);
    setActiveProjectId(created.id);
    setActiveScreen('script');
    showBanner(`Created "${created.name}" (${created.targetDurationSec} s, hook at 0.0 s).`, 'info');
  };

  const handleDuplicateProject = (id: string) => {
    const source = projects.find((p) => p.id === id);
    if (!source) return;
    const now = new Date().toISOString();
    const clone: ReelProject = {
      ...JSON.parse(JSON.stringify(source)),
      id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: `${source.name} copy`,
      createdAt: now,
      updatedAt: now,
    };
    setProjects((prev) => [clone, ...prev]);
    setActiveProjectId(clone.id);
    showBanner(`Duplicated "${source.name}".`, 'info');
  };

  const handleDeleteProject = (id: string) => {
    if (projects.length <= 1) return;
    const target = projects.find((p) => p.id === id);
    setProjects((prev) => {
      const remaining = prev.filter((p) => p.id !== id);
      if (activeProjectId === id && remaining[0]) {
        setActiveProjectId(remaining[0].id);
      }
      return remaining;
    });
    if (target) {
      target.assets.forEach((a) => void deleteBinaryBlob(a.id));
      if (target.voice) void deleteBinaryBlob(target.voice.id);
      if (target.audio.uploadedMusicId) void deleteBinaryBlob(target.audio.uploadedMusicId);
      showBanner(`Deleted project "${target.name}".`, 'info');
    }
  };

  const handleImportProjectJsonText = useCallback(
    (raw: string, sourceLabel = 'JSON') => {
      try {
        const { project: imported, brand: importedBrand } = parseProjectBundle(raw);
        if (importedBrand) {
          setBrand((prev) => ({
            ...prev,
            ...importedBrand,
            brandName: sanitizePlainText(importedBrand.brandName ?? prev.brandName),
            handle: sanitizePlainText(importedBrand.handle ?? prev.handle),
            website: sanitizePlainText(importedBrand.website ?? prev.website),
            contactNumber: sanitizePlainText(importedBrand.contactNumber ?? prev.contactNumber),
            tagline: sanitizePlainText(importedBrand.tagline ?? prev.tagline),
          }));
        }
        setProjects((prev) => {
          const exists = prev.some((p) => p.id === imported.id);
          return exists
            ? prev.map((p) => (p.id === imported.id ? imported : p))
            : [imported, ...prev];
        });
        setActiveProjectId(imported.id);
        showBanner(`Imported project "${imported.name}" from ${sourceLabel}.`, 'info');
      } catch (err) {
        showBanner(err instanceof Error ? err.message : 'Failed to import project JSON.', 'error');
      }
    },
    [showBanner]
  );

  const handleImportJsonFile = async (file: File) => {
    try {
      const raw = await file.text();
      handleImportProjectJsonText(raw, file.name);
    } catch (err) {
      showBanner(err instanceof Error ? err.message : 'Failed to read project JSON file.', 'error');
    }
  };

  const handleLoadCreatorPack = useCallback(() => {
    let added = 0;
    updateActiveProject((prev) => {
      const merged = mergeCreatorPackAssets(prev);
      added = merged.addedCount;
      return merged.project;
    });
    showBanner(
      added > 0
        ? `Added ${added} uploaded studio files (images, cutouts, and motion reference videos) to Library.`
        : 'All 19 uploaded studio files are already loaded in Library.',
      'info'
    );
  }, [updateActiveProject, showBanner]);

  const handleAutoPairCutouts = useCallback(() => {
    updateActiveProject((prev) => {
      const ready = prev.assets.length === 0 ? mergeCreatorPackAssets(prev).project : prev;
      return {
        ...ready,
        lines: autoPairCutoutsToLines(ready.lines, ready.assets, ready.stylePreset, {
          overwriteExisting: true,
        }),
      };
    });
    showBanner('Auto-paired matched transparent cutouts and motion styles across every scene.', 'info');
  }, [updateActiveProject, showBanner]);

  const handleApplyStylePreset = useCallback(
    (presetId: StylePresetId) => {
      patchActiveProject({ stylePreset: presetId });
      setActiveScreen('timeline');
      showBanner(`Applied "${presetId}" reference motion style to Timeline.`, 'info');
    },
    [patchActiveProject, showBanner]
  );

  const handleUploadFiles = async (fileList: FileList, defaultTag: AssetTag) => {
    const added: MediaAssetMeta[] = [];
    const errors: string[] = [];

    for (const file of Array.from(fileList)) {
      const isVideo = file.type.startsWith('video/');
      const isImage = file.type.startsWith('image/');
      if (!isVideo && !isImage) {
        errors.push(`Skipped "${file.name}" (only image and video files are supported).`);
        continue;
      }
      const id = `asset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      try {
        await saveBinaryBlob(id, file);
        if (isImage) {
          const meta = await readImageMetaAndThumbnail(file, 360);
          const tag: AssetTag = defaultTag === 'reference-video' ? 'poster' : defaultTag;
          added.push({
            id,
            name: sanitizePlainText(file.name),
            mimeType: file.type || 'image/png',
            kind: 'image',
            tag,
            sizeBytes: file.size,
            width: meta.width,
            height: meta.height,
            thumbnailDataUrl: meta.thumbnailDataUrl,
            crop: { id: 'crop', x: 0, y: 0, w: 1, h: 1 },
            masks: [],
            posterText: '',
            flagDateManually: false,
            isCutoutPng: file.type === 'image/png' && /cutout|nobg|transparent/i.test(file.name),
            referenceFrames: [],
            createdAt: new Date().toISOString(),
          });
        } else {
          const meta = await readVideoMetaAndThumbnail(file, 320);
          added.push({
            id,
            name: sanitizePlainText(file.name),
            mimeType: file.type || 'video/mp4',
            kind: 'video',
            tag: 'reference-video',
            sizeBytes: file.size,
            width: meta.width,
            height: meta.height,
            durationSec: meta.durationSec,
            thumbnailDataUrl: meta.thumbnailDataUrl,
            crop: { id: 'crop', x: 0, y: 0, w: 1, h: 1 },
            masks: [],
            posterText: '',
            flagDateManually: false,
            isCutoutPng: false,
            referenceFrames: [],
            createdAt: new Date().toISOString(),
          });
        }
      } catch (err) {
        void deleteBinaryBlob(id);
        errors.push(
          `${file.name}: ${err instanceof Error ? err.message : 'could not process file.'}`
        );
      }
    }

    if (added.length > 0) {
      updateActiveProject((prev) => ({ ...prev, assets: [...added, ...prev.assets] }));
      const needsMaskCount = added.filter(
        (a) => getPosterMaskStatus(a).status === 'needs-mask'
      ).length;
      if (needsMaskCount > 0) {
        showBanner(
          `Uploaded ${added.length} file${added.length === 1 ? '' : 's'}. Possible date detected on ${needsMaskCount} poster — add a mask before assigning it to a scene.`,
          'warn'
        );
      } else {
        showBanner(`Uploaded ${added.length} file${added.length === 1 ? '' : 's'} to IndexedDB library.`, 'info');
      }
    }
    if (errors.length > 0) {
      showBanner(errors[0], 'error');
    }
  };

  const handleImportBundledReference = async (ref: ReferenceVideoSpec) => {
    try {
      const meta = await readVideoMetaAndThumbnail(ref.videoUrl, 300);
      const asset: MediaAssetMeta = {
        id: `asset-ref-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: sanitizePlainText(`${ref.code} - ${ref.shortName}.mp4`),
        mimeType: 'video/mp4',
        kind: 'video',
        tag: 'reference-video',
        sizeBytes: 0,
        width: meta.width,
        height: meta.height,
        durationSec: meta.durationSec || ref.durationSec,
        thumbnailDataUrl: meta.thumbnailDataUrl,
        sourceUrl: ref.videoUrl,
        crop: { id: 'crop', x: 0, y: 0, w: 1, h: 1 },
        masks: [],
        posterText: '',
        flagDateManually: false,
        isCutoutPng: false,
        referenceFrames: [],
        createdAt: new Date().toISOString(),
      };
      updateActiveProject((prev) => ({ ...prev, assets: [asset, ...prev.assets] }));
      showBanner(`Added "${asset.name}" to Library. Click Analyze frames to inspect cuts.`, 'info');
    } catch (err) {
      showBanner(
        err instanceof Error ? err.message : 'Could not load workspace reference clip.',
        'error'
      );
    }
  };

  const handleUpdateAsset = (assetId: string, patch: Partial<MediaAssetMeta>) => {
    updateActiveProject((prev) => {
      const nextAssets = prev.assets.map((a) => (a.id === assetId ? { ...a, ...patch } : a));
      return { ...prev, assets: nextAssets };
    });
  };

  const handleReplaceAssetImage = async (
    assetId: string,
    blob: Blob,
    thumbnailDataUrl: string,
    isCutoutPng: boolean
  ) => {
    await saveBinaryBlob(assetId, blob);
    updateActiveProject((prev) => ({
      ...prev,
      assets: prev.assets.map((a) =>
        a.id === assetId
          ? { ...a, thumbnailDataUrl, isCutoutPng, mimeType: 'image/png', sizeBytes: blob.size }
          : a
      ),
    }));
  };

  const handleDeleteAsset = (assetId: string) => {
    void deleteBinaryBlob(assetId);
    updateActiveProject((prev) => ({
      ...prev,
      assets: prev.assets.filter((a) => a.id !== assetId),
      lines: prev.lines.map((l) => ({
        ...l,
        assetId: l.assetId === assetId ? null : l.assetId,
        secondaryAssetIds: l.secondaryAssetIds.filter((id) => id !== assetId),
      })),
      captionCover: {
        ...prev.captionCover,
        coverAssetId:
          prev.captionCover.coverAssetId === assetId ? null : prev.captionCover.coverAssetId,
      },
    }));
    showBanner('Removed asset from library.', 'info');
  };

  const handleUpdateLine = (lineId: string, patch: Partial<ScriptLine>) => {
    updateActiveProject((prev) => ({
      ...prev,
      lines: prev.lines.map((line, idx) =>
        line.id === lineId
          ? {
              ...line,
              ...patch,
              refStartSec: idx === 0 ? 0 : (patch.refStartSec ?? line.refStartSec),
            }
          : line
      ),
    }));
  };

  const handleReplaceLines = (lines: ScriptLine[]) => {
    updateActiveProject((prev) => ({ ...prev, lines }));
  };

  const handleRegenerateScript = () => {
    const built = buildStructuredScript({
      topic: activeProject.topic,
      audience: activeProject.audience,
      language: activeProject.language,
      targetDurationSec: activeProject.targetDurationSec,
      ctaKeyword: activeProject.ctaKeyword,
      templateId: activeProject.defaultTemplate,
      brand,
    });
    const captionCover = buildCaptionAndCover({
      topic: activeProject.topic,
      audience: activeProject.audience,
      language: activeProject.language,
      ctaKeyword: activeProject.ctaKeyword,
      brand,
      coverAssetId: activeProject.captionCover.coverAssetId,
    });
    updateActiveProject((prev) => ({
      ...prev,
      hookOptions: built.hookOptions,
      selectedHookIndex: 0,
      lines: built.lines,
      captionCover,
      voice: prev.voice
        ? {
            ...prev.voice,
            mappings: mapSegmentsToScriptLines(
              built.lines,
              prev.voice.segments,
              prev.voice.durationSec
            ),
          }
        : null,
    }));
    showBanner('Rebuilt timed script, 3 opening hooks, and matching caption.', 'info');
  };

  const handleApplySixLineScript = (rawText: string, autoPair: boolean) => {
    const parsed = parseSixLineScript(rawText, {
      targetDurationSec: activeProject.targetDurationSec,
      fallbackKeyword: activeProject.ctaKeyword,
      existingLines: activeProject.lines,
    });
    if (!parsed.ok) {
      return { ok: false as const, error: parsed.error };
    }

    const captionCover = buildCaptionAndCover({
      topic: parsed.lines[0].voiceoverText.slice(0, 72) || activeProject.topic,
      audience: activeProject.audience,
      language: activeProject.language,
      ctaKeyword: parsed.ctaKeyword,
      brand,
      coverAssetId: activeProject.captionCover.coverAssetId,
    });

    updateActiveProject((prev) => {
      const nextLines =
        autoPair && prev.assets.length > 0
          ? autoPairCutoutsToLines(parsed.lines, prev.assets, prev.stylePreset, {
              overwriteExisting: false,
            })
          : parsed.lines;
      return {
        ...prev,
        ctaKeyword: parsed.ctaKeyword,
        hookOptions: [
          nextLines[0].voiceoverText,
          prev.hookOptions[1] ?? nextLines[0].voiceoverText,
          prev.hookOptions[2] ?? nextLines[0].voiceoverText,
        ],
        selectedHookIndex: 0,
        lines: nextLines,
        captionCover,
        voice: prev.voice
          ? {
              ...prev.voice,
              mappings: mapSegmentsToScriptLines(
                nextLines,
                prev.voice.segments,
                prev.voice.durationSec
              ),
            }
          : null,
      };
    });

    showBanner(
      `Created 6 timed scenes (${parsed.totalDurationSec.toFixed(1)} s) with bottom caption bars.${parsed.hadExtraLinesMerged ? ' Extra lines were merged into the CTA scene.' : ''}`,
      'info'
    );
    return {
      ok: true as const,
      totalDurationSec: parsed.totalDurationSec,
      hadExtraLinesMerged: parsed.hadExtraLinesMerged,
    };
  };

  const handleSelectHookOption = (index: number) => {
    const chosen = activeProject.hookOptions[index];
    if (!chosen) return;
    updateActiveProject((prev) => ({
      ...prev,
      selectedHookIndex: index,
      lines: prev.lines.map((line, i) =>
        i === 0 ? { ...line, onScreenText: chosen, voiceoverText: chosen } : line
      ),
    }));
  };

  const handleAddLine = () => {
    updateActiveProject((prev) => {
      const insertAt = Math.max(1, prev.lines.length - 1);
      const newLine: ScriptLine = {
        id: `line-${Date.now()}`,
        role: 'solution',
        label: `Point ${insertAt}`,
        refStartSec: 0,
        refEndSec: 4,
        onScreenText:
          prev.language === 'en' ? 'Clear supporting step' : 'தெளிவான அடுத்த படி',
        secondaryText: '',
        highlightWord: '',
        voiceoverText:
          prev.language === 'en'
            ? 'Explain the next practical step clearly in plain words.'
            : 'அடுத்த செயல்முறையை எளிய வார்த்தைகளில் சொல்லுங்கள்.',
        captionTa:
          prev.language === 'en'
            ? 'Explain the next practical step clearly.'
            : 'அடுத்த செயல்முறையை எளிய வார்த்தைகளில் சொல்லுங்கள்.',
        assetId: null,
        secondaryAssetIds: [],
        listItems: [],
        leftHeading: 'Manual',
        leftText: '',
        rightHeading: 'AI System',
        rightText: '',
        counterTarget: null,
        counterSuffix: '',
        animation: 'up',
        templateId: 'story-alt',
        invertSurface: insertAt % 2 === 1,
      };
      const next = [...prev.lines];
      next.splice(insertAt, 0, newLine);
      const balanced = rebalanceReferenceTimings(next);
      return {
        ...prev,
        lines: balanced,
        voice: prev.voice
          ? {
              ...prev.voice,
              mappings: mapSegmentsToScriptLines(
                balanced,
                prev.voice.segments,
                prev.voice.durationSec
              ),
            }
          : null,
      };
    });
  };

  const handleDeleteLine = (lineId: string) => {
    updateActiveProject((prev) => {
      const filtered = prev.lines.filter((l) => l.id !== lineId);
      if (filtered.length < 2) return prev;
      const balanced = rebalanceReferenceTimings(filtered);
      return {
        ...prev,
        lines: balanced,
        voice: prev.voice
          ? {
              ...prev.voice,
              mappings: mapSegmentsToScriptLines(
                balanced,
                prev.voice.segments,
                prev.voice.durationSec
              ),
            }
          : null,
      };
    });
  };

  const handleToggleFactVerified = (factId: string) => {
    updateActiveProject((prev) => {
      const exists = prev.verifiedFactIds.includes(factId);
      return {
        ...prev,
        verifiedFactIds: exists
          ? prev.verifiedFactIds.filter((id) => id !== factId)
          : [...prev.verifiedFactIds, factId],
      };
    });
  };

  const handleIngestVoiceBlob = async (
    blob: Blob,
    meta: { name: string; source: 'recorded' | 'uploaded' | 'tts'; voiceName?: string }
  ) => {
    const decoded = await decodeAudioBlob(blob);
    const analysis = analyzeVoiceBuffer(decoded);
    const norm = normalizeVoiceBuffer(decoded, -15, -1.5);
    const voiceId = `voice-${Date.now()}`;
    if (activeProject.voice) {
      void deleteBinaryBlob(activeProject.voice.id);
    }
    await saveBinaryBlob(voiceId, blob);

    const mappings = mapSegmentsToScriptLines(
      activeProject.lines,
      analysis.segments,
      analysis.durationSec
    );

    const url = URL.createObjectURL(blob);
    if (voiceUrlRef.current) URL.revokeObjectURL(voiceUrlRef.current);
    voiceUrlRef.current = url;
    setVoiceAudioUrl(url);
    setVoiceBuffer(decoded);

    updateActiveProject((prev) => ({
      ...prev,
      voice: {
        id: voiceId,
        name: sanitizePlainText(meta.name),
        source: meta.source,
        mimeType: blob.type || 'audio/wav',
        durationSec: analysis.durationSec,
        sampleRate: analysis.sampleRate,
        originalLufs: norm.originalLufs,
        normalizedLufs: norm.normalizedLufs,
        peakDb: norm.peakDb,
        voiceName: meta.voiceName,
        createdAt: new Date().toISOString(),
        segments: analysis.segments,
        mappings,
        waveformPeaks: analysis.waveformPeaks,
      },
    }));
    showBanner(
      `Analyzed "${meta.name}" (${analysis.durationSec.toFixed(2)} s, ${analysis.segments.length} speech segment${analysis.segments.length === 1 ? '' : 's'}, normalized to ${norm.normalizedLufs.toFixed(1)} LUFS). Scenes retimed with 2.0 s closing CTA hold.`,
      'info'
    );
  };

  const handleUpdateVoiceMappings = (mappings: LineTimingMapping[]) => {
    updateActiveProject((prev) =>
      prev.voice ? { ...prev, voice: { ...prev.voice, mappings } } : prev
    );
  };

  const handleReanalyzeVoiceThreshold = (thresholdDb: number) => {
    if (!voiceBuffer || !activeProject.voice) return;
    const analysis = analyzeVoiceBuffer(voiceBuffer, thresholdDb);
    const mappings = mapSegmentsToScriptLines(
      activeProject.lines,
      analysis.segments,
      analysis.durationSec
    );
    updateActiveProject((prev) =>
      prev.voice
        ? {
            ...prev,
            voice: {
              ...prev.voice,
              segments: analysis.segments,
              mappings,
              waveformPeaks: analysis.waveformPeaks,
            },
          }
        : prev
    );
    showBanner(
      `Re-detected ${analysis.segments.length} speech segment${analysis.segments.length === 1 ? '' : 's'} using ${thresholdDb} dB pause threshold and aligned ${activeProject.lines.length} scene starts.`,
      'info'
    );
  };

  const handleRemoveVoice = () => {
    if (activeProject.voice) {
      void deleteBinaryBlob(activeProject.voice.id);
    }
    if (voiceUrlRef.current) {
      URL.revokeObjectURL(voiceUrlRef.current);
      voiceUrlRef.current = null;
    }
    setVoiceAudioUrl(null);
    setVoiceBuffer(null);
    patchActiveProject({ voice: null });
    showBanner('Removed voice track. Timeline returned to reference timing.', 'info');
  };

  const handleUpdateAudio = (patch: Partial<AudioMixSettings>) => {
    updateActiveProject((prev) => ({ ...prev, audio: { ...prev.audio, ...patch } }));
  };

  const handleUploadMusicFile = async (file: File) => {
    try {
      const decoded = await decodeAudioBlob(file);
      const id = `music-${Date.now()}`;
      if (activeProject.audio.uploadedMusicId) {
        void deleteBinaryBlob(activeProject.audio.uploadedMusicId);
      }
      await saveBinaryBlob(id, file);
      setUploadedMusicBuffer(decoded);
      handleUpdateAudio({
        musicStyle: 'uploaded',
        uploadedMusicId: id,
        uploadedMusicName: sanitizePlainText(file.name),
      });
      showBanner(`Loaded music track "${file.name}" (${decoded.duration.toFixed(1)} s).`, 'info');
    } catch (err) {
      showBanner(err instanceof Error ? err.message : 'Could not decode music file.', 'error');
    }
  };

  const handleApplyDirectorPlan = (
    plan: DirectorReelPlan,
    options?: { autoPairCutouts?: boolean }
  ) => {
    updateActiveProject((prev) => {
      const applied = applyDirectorPlanToProject(plan, prev);
      if (options?.autoPairCutouts && applied.assets.length > 0) {
        return {
          ...applied,
          lines: autoPairCutoutsToLines(applied.lines, applied.assets, applied.stylePreset, {
            overwriteExisting: true,
          }),
        };
      }
      return applied;
    });
    setActiveScreen('timeline');
    showBanner(
      `Applied Techman College plan (${plan.scenes.length} scenes · ${plan.format.duration_sec.toFixed(1)} s · ${plan.style.default_transition}${options?.autoPairCutouts ? ' · cutouts paired' : ''}) to Timeline and Caption.`,
      'info'
    );
  };

  const handleUpdateCaptionCover = (patch: Partial<CaptionCoverData>) => {
    updateActiveProject((prev) => ({
      ...prev,
      captionCover: { ...prev.captionCover, ...patch },
    }));
  };

  const handleResetAllData = async () => {
    clearReelMakerStorage();
    await clearAllBinaryBlobs();
    const freshBrand = { ...DEFAULT_BRAND_SETTINGS };
    const seed = createSeedProject(freshBrand);
    setBrand(freshBrand);
    setProjects([seed]);
    setActiveProjectId(seed.id);
    setImageMap(new Map());
    setVoiceBuffer(null);
    setVoiceAudioUrl(null);
    setUploadedMusicBuffer(null);
    if (brandPhotoUrlRef.current) {
      URL.revokeObjectURL(brandPhotoUrlRef.current);
      brandPhotoUrlRef.current = null;
    }
    if (brandAvatarUrlRef.current) {
      URL.revokeObjectURL(brandAvatarUrlRef.current);
      brandAvatarUrlRef.current = null;
    }
    setBrandPhoto(null);
    setBrandAvatar(null);
    setActiveScreen('projects');
    showBanner('Reset Reel Maker local storage and restored default settings.', 'info');
  };

  const readiness = evaluateExportReadiness(activeProject);
  const effectiveDuration = getEffectiveTotalDuration(activeProject.lines, activeProject.voice);
  const currentScreenMeta = SCREENS.find((s) => s.id === activeScreen) ?? SCREENS[0];

  return (
    <div
      data-testid="reel-maker-studio"
      className="min-h-[calc(100vh-4rem)] w-full bg-[#090A0C] text-[#F5F6F3]"
    >
      {/* Clear status strip for current step & active project (non-sticky so mobile stays under 15% sticky cap) */}
      <div className="border-b border-white/10 bg-[#0E1014]">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5 sm:px-6">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
            <span className="font-mono font-semibold text-[#C6FF3D] whitespace-nowrap">
              {currentScreenMeta.stepHint}
            </span>
            <span aria-hidden="true" className="text-white/25">
              /
            </span>
            <span className="truncate font-semibold text-[#F5F6F3] max-w-[200px] sm:max-w-[300px]">
              {activeProject.name}
            </span>
            <span aria-hidden="true" className="hidden sm:inline text-white/25">
              ·
            </span>
            <span className="hidden sm:inline font-mono text-[#9CA3AF] tabular-nums">
              {effectiveDuration.toFixed(1)}s · {FPS} fps
            </span>
            <span aria-hidden="true" className="hidden md:inline text-white/25">
              ·
            </span>
            {readiness.canExport ? (
              <span className="hidden md:inline text-[#C5C9D3]">Fact check clear</span>
            ) : (
              <button
                type="button"
                onClick={() =>
                  setActiveScreen(
                    readiness.unverifiedFacts.length > 0 || !readiness.hookAtFrameZero
                      ? 'script'
                      : 'library'
                  )
                }
                className="text-amber-300 font-medium hover:underline cursor-pointer text-left"
              >
                Export locked: {readiness.unverifiedFacts.length > 0
                  ? `${readiness.unverifiedFacts.length} fact check pending`
                  : 'poster mask required'}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={headerImportRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleImportJsonFile(f);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => headerImportRef.current?.click()}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md border border-white/12 px-2.5 py-1 text-[11px] font-medium text-[#D5D9E2] hover:border-white/30 hover:text-white cursor-pointer whitespace-nowrap"
            >
              <Upload className="h-3 w-3" aria-hidden="true" />
              Import JSON
            </button>
            <button
              type="button"
              data-testid="rm-header-github-btn"
              onClick={() => setActiveScreen('settings')}
              className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                githubLogin
                  ? 'border-[#C6FF3D]/50 bg-[#182012] text-[#C6FF3D]'
                  : 'border-white/12 text-[#D5D9E2] hover:border-[#C6FF3D] hover:text-[#C6FF3D]'
              }`}
            >
              <GitBranch className="h-3 w-3" aria-hidden="true" />
              {githubLogin ? `@${githubLogin}` : 'GitHub'}
            </button>
            <button
              type="button"
              onClick={() => {
                downloadProjectJson(activeProject, brand);
                showBanner(`Exported "${activeProject.name}" as JSON.`, 'info');
              }}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md border border-white/12 px-2.5 py-1 text-[11px] font-medium text-[#D5D9E2] hover:border-[#C6FF3D] hover:text-[#C6FF3D] cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3 w-3" aria-hidden="true" />
              Export JSON
            </button>
          </div>
        </div>
      </div>

      {/* Mobile horizontal 8-screen switcher (non-sticky in flow) */}
      <nav
        aria-label="Reel Maker sections"
        className="flex lg:hidden items-center gap-1 overflow-x-auto border-b border-white/10 bg-[#0B0C0F] px-3 py-2"
      >
        {SCREENS.map((screen) => {
          const active = activeScreen === screen.id;
          return (
            <button
              key={screen.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              data-testid={`rm-mobile-nav-${screen.id}`}
              onClick={() => setActiveScreen(screen.id)}
              className={`min-h-[38px] rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                active
                  ? 'bg-[#C6FF3D] text-[#090A0C] font-bold'
                  : 'text-[#A1A6B3] hover:bg-white/6 hover:text-white'
              }`}
            >
              {screen.label}
            </button>
          );
        })}
      </nav>

      {/* Main desktop layout: 224px studio rail + wide workspace */}
      <div className="mx-auto flex max-w-[1440px] flex-col lg:flex-row">
        <aside className="hidden lg:sticky lg:top-16 lg:flex lg:h-[calc(100vh-4rem)] lg:w-[224px] lg:shrink-0 lg:flex-col lg:overflow-y-auto lg:border-r lg:border-white/10 lg:px-4 lg:py-6">
          <div className="px-2.5 pb-5 border-b border-white/10">
            <p className="text-sm font-bold tracking-tight text-[#F5F6F3]">Reel Maker</p>
            <p className="mt-0.5 truncate font-mono text-[11px] text-[#9CA3AF]">{brand.handle}</p>
          </div>

          <nav aria-label="Reel Maker workflow" className="mt-4 space-y-1">
            {SCREENS.map((screen) => {
              const Icon = screen.icon;
              const active = activeScreen === screen.id;
              let metaCount = '';
              if (screen.id === 'projects') metaCount = String(projects.length);
              if (screen.id === 'library') metaCount = String(activeProject.assets.length);
              if (screen.id === 'script' && readiness.unverifiedFacts.length > 0) {
                metaCount = `${readiness.unverifiedFacts.length}!`;
              }
              return (
                <button
                  key={screen.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  data-testid={`rm-nav-${screen.id}`}
                  onClick={() => setActiveScreen(screen.id)}
                  className={`flex min-h-[40px] w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#C6FF3D] text-[#090A0C] font-bold'
                      : 'text-[#B5BAC6] font-medium hover:bg-white/6 hover:text-white'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5 min-w-0">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{screen.label}</span>
                  </span>
                  {metaCount && (
                    <span
                      className={`font-mono text-[11px] tabular-nums shrink-0 ${
                        active
                          ? 'text-[#090A0C]'
                          : metaCount.endsWith('!')
                            ? 'text-amber-300 font-semibold'
                            : 'text-[#848B98]'
                      }`}
                    >
                      {metaCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="mt-auto pt-6 border-t border-white/10 px-2.5 space-y-1 text-[11px] text-[#8A909E]">
            <p className="truncate font-medium text-[#C5C9D3]">{brand.brandName}</p>
            <p className="truncate">{brand.tagline}</p>
            <p className="truncate font-mono">{brand.website}</p>
          </div>
        </aside>

        <div className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-7 space-y-5">
          {banner && (
            <div
              role={banner.tone === 'info' ? 'status' : 'alert'}
              data-testid="rm-status-banner"
              className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium ${
                banner.tone === 'error'
                  ? 'border-red-400/40 bg-red-500/10 text-red-200'
                  : banner.tone === 'warn'
                    ? 'border-amber-400/40 bg-amber-500/10 text-amber-100'
                    : 'border-white/15 bg-[#14171D] text-[#E5E7EB]'
              }`}
            >
              <div className="flex items-start gap-2">
                {banner.tone === 'info' ? (
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#C6FF3D]"
                    aria-hidden="true"
                  />
                ) : (
                  <AlertCircle
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      banner.tone === 'error' ? 'text-red-400' : 'text-amber-300'
                    }`}
                    aria-hidden="true"
                  />
                )}
                <span className="leading-relaxed">{banner.text}</span>
              </div>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setBanner(null)}
                className="shrink-0 rounded p-0.5 text-white/60 hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {activeScreen === 'director' && (
            <DirectorScreen
              project={activeProject}
              onApplyDirectorPlan={handleApplyDirectorPlan}
              onLoadCreatorPack={handleLoadCreatorPack}
              onGoToLibrary={() => setActiveScreen('library')}
              onEmojiRejected={handleEmojiRejected}
              onStatusMessage={(msg, tone) => showBanner(msg, tone === 'error' ? 'error' : 'info')}
            />
          )}

          {activeScreen === 'projects' && (
            <ProjectsScreen
              projects={projects}
              activeProjectId={activeProject.id}
              brand={brand}
              onSelectProject={(id) => {
                setActiveProjectId(id);
                setActiveScreen('script');
              }}
              onOpenTimeline={(id) => {
                setActiveProjectId(id);
                setActiveScreen('timeline');
              }}
              onCreateProject={handleCreateProject}
              onDuplicateProject={handleDuplicateProject}
              onDeleteProject={handleDeleteProject}
              onExportJson={(proj) => {
                downloadProjectJson(proj, brand);
                showBanner(`Exported "${proj.name}" as JSON.`, 'info');
              }}
              onImportJsonFile={(file) => void handleImportJsonFile(file)}
              onEmojiRejected={handleEmojiRejected}
            />
          )}

          {activeScreen === 'library' && (
            <LibraryScreen
              assets={activeProject.assets}
              imageMap={imageMap}
              bundledReferences={referenceVideos}
              onUploadFiles={handleUploadFiles}
              onImportBundledReference={handleImportBundledReference}
              onLoadCreatorPack={handleLoadCreatorPack}
              onApplyStylePreset={handleApplyStylePreset}
              onUpdateAsset={handleUpdateAsset}
              onReplaceAssetImage={handleReplaceAssetImage}
              onDeleteAsset={handleDeleteAsset}
              onEmojiRejected={handleEmojiRejected}
              onStatusMessage={(msg, tone) => showBanner(msg, tone === 'error' ? 'error' : 'info')}
            />
          )}

          {activeScreen === 'script' && (
            <ScriptScreen
              project={activeProject}
              onUpdateProject={patchActiveProject}
              onRegenerateScript={handleRegenerateScript}
              onSelectHookOption={handleSelectHookOption}
              onUpdateLine={handleUpdateLine}
              onAddLine={handleAddLine}
              onDeleteLine={handleDeleteLine}
              onToggleFactVerified={handleToggleFactVerified}
              onApplySixLineScript={handleApplySixLineScript}
              onGoToVoice={() => setActiveScreen('voice')}
              onGoToTimeline={() => setActiveScreen('timeline')}
              onGoToLibrary={() => setActiveScreen('library')}
              onEmojiRejected={handleEmojiRejected}
            />
          )}

          {activeScreen === 'voice' && (
            <VoiceScreen
              project={activeProject}
              brand={brand}
              imageMap={imageMap}
              videoMap={videoMap}
              brandAvatarImage={activeBrandAvatarImage}
              voiceBuffer={voiceBuffer}
              voiceAudioUrl={voiceAudioUrl}
              onIngestVoiceBlob={handleIngestVoiceBlob}
              onReanalyzeVoiceThreshold={handleReanalyzeVoiceThreshold}
              onUpdateVoiceMappings={handleUpdateVoiceMappings}
              onToggleNormalize={(voiceNormalized) => handleUpdateAudio({ voiceNormalized })}
              onRemoveVoice={handleRemoveVoice}
              onConsumeTtsCredits={(chars) =>
                setBrand((prev) => ({ ...prev, ttsUsedChars: prev.ttsUsedChars + chars }))
              }
              onGoToTimeline={() => setActiveScreen('timeline')}
              onGoToSettings={() => setActiveScreen('settings')}
              onStatusMessage={(msg, tone) => showBanner(msg, tone === 'error' ? 'error' : 'info')}
            />
          )}

          {activeScreen === 'timeline' && (
            <TimelineScreen
              project={activeProject}
              brand={brand}
              imageMap={imageMap}
              videoMap={videoMap}
              brandAvatarImage={activeBrandAvatarImage}
              voiceBuffer={voiceBuffer}
              uploadedMusicBuffer={uploadedMusicBuffer}
              onUpdateProject={patchActiveProject}
              onUpdateLine={handleUpdateLine}
              onReplaceLines={handleReplaceLines}
              onUpdateAsset={handleUpdateAsset}
              onAutoPairCutouts={handleAutoPairCutouts}
              onUpdateAudio={handleUpdateAudio}
              onUploadMusicFile={handleUploadMusicFile}
              onEmojiRejected={handleEmojiRejected}
              onStatusMessage={(msg, tone) => showBanner(msg, tone === 'error' ? 'error' : 'info')}
            />
          )}

          {activeScreen === 'caption' && (
            <CaptionCoverScreen
              project={activeProject}
              brand={brand}
              imageMap={imageMap}
              onUpdateCaptionCover={handleUpdateCaptionCover}
              onEmojiRejected={handleEmojiRejected}
              onStatusMessage={(msg, tone) => showBanner(msg, tone === 'error' ? 'error' : 'info')}
            />
          )}

          {activeScreen === 'export' && (
            <ExportScreen
              project={activeProject}
              brand={brand}
              imageMap={imageMap}
              videoMap={videoMap}
              brandAvatarImage={activeBrandAvatarImage}
              voiceBuffer={voiceBuffer}
              uploadedMusicBuffer={uploadedMusicBuffer}
              onGoToScript={() => setActiveScreen('script')}
              onGoToLibrary={() => setActiveScreen('library')}
              onStatusMessage={(msg, tone) => showBanner(msg, tone === 'error' ? 'error' : 'info')}
            />
          )}

          {activeScreen === 'settings' && (
            <SettingsScreen
              activeProject={activeProject}
              brand={brand}
              projectCount={projects.length}
              assetCount={activeProject.assets.length}
              brandPhotoUrl={brandPhoto?.url ?? null}
              brandAvatarUrl={brandAvatar?.url ?? null}
              onUploadBrandImage={handleUploadBrandImage}
              onRemoveBrandImage={handleRemoveBrandImage}
              onSaveBrand={(next) => {
                setBrand(next);
                showBanner('Saved Brand Kit, defaults, and credit budget.', 'info');
              }}
              onApplyDefaultsToActiveProject={(next) => {
                setBrand(next);
                patchActiveProject({
                  language: next.defaultLanguage,
                  stylePreset: next.defaultStyle,
                });
                showBanner('Applied default language and style preset to active project.', 'info');
              }}
              onExportActiveJson={() => {
                downloadProjectJson(activeProject, brand);
                showBanner(`Exported "${activeProject.name}" as JSON.`, 'info');
              }}
              onImportProjectJsonText={handleImportProjectJsonText}
              onGithubConnectionChange={setGithubLogin}
              onStatusMessage={(msg, tone) => showBanner(msg, tone === 'error' ? 'error' : 'info')}
              onResetAllData={() => void handleResetAllData()}
              onEmojiRejected={handleEmojiRejected}
            />
          )}
        </div>
      </div>
    </div>
  );
}
