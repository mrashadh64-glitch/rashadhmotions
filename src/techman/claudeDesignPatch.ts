import type { GraphicDocument, GraphicLayer, StudioProject, StudioSectionId } from './types';

const DEFAULT_DRAFT_BACKDROP =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0A0B12"/><stop offset="60%" stop-color="#1E112A"/><stop offset="100%" stop-color="#EF233C"/></linearGradient></defs><rect width="1280" height="720" fill="url(#g)"/></svg>'
  );

export interface ClaudeDesignPatchPayload {
  summary?: string;
  backgroundColor?: string;
  gradientEndColor?: string;
  palette?: string[];
  layerUpdates?: Array<{
    id?: string;
    text?: string;
    fontFamily?: string;
    fontSize?: number;
    color?: string;
    backgroundColor?: string;
    x?: number;
    y?: number;
  }>;
  newLayers?: Array<{
    type?: 'text' | 'shape';
    name?: string;
    text?: string;
    fontFamily?: string;
    fontSize?: number;
    color?: string;
    backgroundColor?: string;
    x?: number;
    y?: number;
    width?: number;
    height?: number;
  }>;
}

function safeHexColor(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const clean = val.trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(clean) ? clean : fallback;
}

export function applyClaudeDesignPatchToDocument(
  doc: GraphicDocument,
  patch: ClaudeDesignPatchPayload
): GraphicDocument {
  const nextLayers: GraphicLayer[] = doc.layers.map((layer) => {
    const upd = patch.layerUpdates?.find((u) => u.id && u.id === layer.id);
    if (!upd) return layer;
    return {
      ...layer,
      ...(typeof upd.text === 'string' && upd.text.trim() ? { text: upd.text.slice(0, 500) } : {}),
      ...(typeof upd.fontFamily === 'string' && upd.fontFamily.trim()
        ? { fontFamily: upd.fontFamily.slice(0, 60) }
        : {}),
      ...(typeof upd.fontSize === 'number' && Number.isFinite(upd.fontSize)
        ? { fontSize: Math.max(12, Math.min(220, Math.round(upd.fontSize))) }
        : {}),
      ...(upd.color ? { color: safeHexColor(upd.color, layer.color || '#FFFFFF') } : {}),
      ...(upd.backgroundColor
        ? { backgroundColor: safeHexColor(upd.backgroundColor, layer.backgroundColor || '#EF233C') }
        : {}),
      ...(typeof upd.x === 'number' && Number.isFinite(upd.x)
        ? { x: Math.max(0, Math.min(doc.width - 40, Math.round(upd.x))) }
        : {}),
      ...(typeof upd.y === 'number' && Number.isFinite(upd.y)
        ? { y: Math.max(0, Math.min(doc.height - 30, Math.round(upd.y))) }
        : {}),
    };
  });

  if (Array.isArray(patch.newLayers)) {
    patch.newLayers.slice(0, 5).forEach((nl, idx) => {
      const isText = nl.type !== 'shape';
      const w = Math.max(80, Math.min(doc.width - 40, Math.round(Number(nl.width) || (isText ? 680 : 280))));
      const h = Math.max(40, Math.min(doc.height - 40, Math.round(Number(nl.height) || (isText ? 110 : 64))));
      nextLayers.push({
        id: `claude-layer-${Date.now()}-${idx}`,
        type: isText ? 'text' : 'shape',
        name: String(nl.name || `Claude Layer ${idx + 1}`).slice(0, 60),
        x: Math.max(20, Math.min(doc.width - w, Math.round(Number(nl.x) || 80))),
        y: Math.max(20, Math.min(doc.height - h, Math.round(Number(nl.y) || 80 + idx * 90))),
        width: w,
        height: h,
        rotation: 0,
        opacity: 1,
        locked: false,
        hidden: false,
        ...(isText
          ? {
              text: String(nl.text || 'TECHMAN STUDIO').slice(0, 400),
              fontFamily: String(nl.fontFamily || 'Poppins').slice(0, 60),
              fontSize: Math.max(16, Math.min(180, Math.round(Number(nl.fontSize) || 44))),
              fontWeight: 'bold' as const,
              textAlign: 'left' as const,
              color: safeHexColor(nl.color, '#FFFFFF'),
            }
          : {
              shapeType: 'rounded' as const,
              backgroundColor: safeHexColor(nl.backgroundColor, '#EF233C'),
              borderRadius: 14,
            }),
      });
    });
  }

  const nextPalette =
    Array.isArray(patch.palette) && patch.palette.length > 0
      ? patch.palette.map((c) => safeHexColor(c, '#EF233C')).slice(0, 6)
      : doc.palette;

  return {
    ...doc,
    backgroundColor: patch.backgroundColor
      ? safeHexColor(patch.backgroundColor, doc.backgroundColor)
      : doc.backgroundColor,
    gradientEndColor: patch.gradientEndColor
      ? safeHexColor(patch.gradientEndColor, doc.gradientEndColor)
      : doc.gradientEndColor,
    palette: nextPalette,
    layers: nextLayers,
    updatedAt: new Date().toISOString(),
  };
}

export function buildStudioProjectFromClaudeDraft(input: {
  name?: string;
  studioTool?: string;
  aspectRatio?: string;
  category?: string;
  headline?: string;
  narrationOrCopy?: string;
  accentColor?: string;
  thumbnailUrl?: string;
}): { project: StudioProject; graphicDoc?: GraphicDocument; targetSection: StudioSectionId } {
  const now = new Date().toISOString();
  const validTool: StudioSectionId =
    input.studioTool === 'graphic-design' ||
    input.studioTool === 'motion-graphics' ||
    input.studioTool === 'video-editor' ||
    input.studioTool === 'reels-shorts' ||
    input.studioTool === 'audio-studio'
      ? input.studioTool
      : 'graphic-design';
  const aspectRatio: '16:9' | '9:16' | '1:1' =
    input.aspectRatio === '9:16' || input.aspectRatio === '1:1' ? input.aspectRatio : '16:9';
  const accent = safeHexColor(input.accentColor, '#EF233C');
  const title = String(input.name || 'Claude Studio Draft').slice(0, 120);
  const headline = String(input.headline || title).slice(0, 160);
  const narration = String(
    input.narrationOrCopy || 'Created with TECHMAN AI Assistant for editing in Studio.'
  ).slice(0, 500);

  if (validTool === 'graphic-design') {
    const w = aspectRatio === '9:16' ? 1080 : aspectRatio === '1:1' ? 1080 : 1280;
    const h = aspectRatio === '9:16' ? 1920 : aspectRatio === '1:1' ? 1080 : 720;
    const graphicDoc: GraphicDocument = {
      id: `gd-claude-${Date.now()}`,
      title,
      presetId: aspectRatio === '9:16' ? 'poster' : 'social-post',
      category: String(input.category || 'Poster Design'),
      width: w,
      height: h,
      backgroundType: 'gradient',
      backgroundColor: '#0A0B12',
      gradientEndColor: '#1E112A',
      gradientAngle: 135,
      palette: ['#0A0B12', accent, '#7C3AED', '#FFFFFF'],
      updatedAt: now,
      layers: [
        {
          id: `cl-badge-${Date.now()}`,
          type: 'shape',
          name: 'Accent Badge',
          x: 72,
          y: 72,
          width: 240,
          height: 52,
          rotation: 0,
          opacity: 1,
          locked: false,
          hidden: false,
          shapeType: 'pill',
          backgroundColor: accent,
          borderRadius: 999,
        },
        {
          id: `cl-head-${Date.now() + 1}`,
          type: 'text',
          name: 'Headline',
          x: 72,
          y: 168,
          width: w - 144,
          height: 220,
          rotation: 0,
          opacity: 1,
          locked: false,
          hidden: false,
          text: headline,
          fontFamily: 'Poppins',
          fontSize: aspectRatio === '9:16' ? 76 : 64,
          fontWeight: '800',
          textAlign: 'left',
          color: '#FFFFFF',
        },
        {
          id: `cl-sub-${Date.now() + 2}`,
          type: 'text',
          name: 'Subcopy',
          x: 72,
          y: Math.round(h * 0.62),
          width: w - 144,
          height: 150,
          rotation: 0,
          opacity: 0.9,
          locked: false,
          hidden: false,
          text: narration,
          fontFamily: 'Poppins',
          fontSize: 32,
          fontWeight: 'normal',
          textAlign: 'left',
          color: '#E2E8F0',
        },
      ],
    };

    const project: StudioProject = {
      id: `proj-claude-${Date.now()}`,
      name: title,
      category: graphicDoc.category,
      aspectRatio,
      durationSec: 0,
      thumbnailUrl: input.thumbnailUrl || DEFAULT_DRAFT_BACKDROP,
      mood: 'Dark Dramatic',
      scenes: [],
      subtitles: [],
      overlays: [],
      musicTrack: 'None',
      musicVolumePct: 0,
      voiceLanguage: 'english',
      voiceGender: 'male',
      voiceSpeed: 1,
      studioTool: 'graphic-design',
      toolPayload: { graphicDoc },
      createdAt: now,
      updatedAt: now,
    };

    return { project, graphicDoc, targetSection: 'graphic-design' };
  }

  const project: StudioProject = {
    id: `proj-claude-${Date.now()}`,
    name: title,
    category: String(input.category || 'AI Workflow Project'),
      aspectRatio,
      durationSec: 12,
      thumbnailUrl: input.thumbnailUrl || DEFAULT_DRAFT_BACKDROP,
      mood: 'Dark Dramatic',
      musicTrack: 'Cinematic Pulse',
      musicVolumePct: 24,
      voiceLanguage: 'tamil',
      voiceGender: 'male',
      voiceSpeed: 1,
      studioTool: validTool,
      scenes: [
        {
          id: `sc-claude-${Date.now()}`,
          index: 1,
          title: headline.slice(0, 48),
          narration,
          visualPrompt: headline,
          imagePrompt: headline,
          videoPrompt: 'Slow push in',
          durationSec: 6,
          trimStartSec: 0,
          trimEndSec: 6,
          transition: 'Crossfade',
          effect: 'Vignette',
          mediaUrl: input.thumbnailUrl || DEFAULT_DRAFT_BACKDROP,
          overlayText: headline,
        },
      ],
    subtitles: [{ id: `sub-claude-${Date.now()}`, startSec: 0, endSec: 6, text: narration }],
    overlays: [],
    createdAt: now,
    updatedAt: now,
  };

  return { project, targetSection: validTool };
}
