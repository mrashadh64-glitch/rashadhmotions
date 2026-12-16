import {
  CAPTION_Y_RATIO,
  FPS,
  SAFE_BOTTOM_RATIO,
  SAFE_TOP_RATIO,
  STYLE_PRESETS,
  compileTimelineScenes,
  computePunchZoom,
  computeSlowPushIn,
  easeOutBack,
  easeOutCubic,
  getEffectiveTotalDuration,
  isAssetSelectableForScene,
  sanitizePlainText,
} from './rules';
import {
  SIGNATURE_MOTION_PRESET_IDS,
  applySmartCutoutKeyToCanvas,
  getDefaultCutoutMotionForPreset,
} from './creatorPack';
import type {
  AnimationType,
  BrandSettings,
  CutoutMotionType,
  MediaAssetMeta,
  ReelProject,
  SafeZoneStyle,
  SceneElement,
  StylePresetConfig,
  StylePresetId,
  TimelineScene,
  WordRevealCue,
} from './types';

const keyedCanvasCache = new Map<string, HTMLCanvasElement>();

function getKeyedImageSource(asset: MediaAssetMeta, img: HTMLImageElement): HTMLCanvasElement | HTMLImageElement {
  const mode = asset.bgKeyMode ?? 'none';
  if (mode === 'none' || typeof document === 'undefined') return img;
  const cacheKey = `${asset.id}|${mode}|${img.currentSrc || img.src}`;
  const hit = keyedCanvasCache.get(cacheKey);
  if (hit) return hit;
  const keyed = applySmartCutoutKeyToCanvas(img, mode, 880);
  if (keyedCanvasCache.size >= 48) {
    const oldest = keyedCanvasCache.keys().next().value;
    if (oldest) keyedCanvasCache.delete(oldest);
  }
  keyedCanvasCache.set(cacheKey, keyed);
  return keyed;
}

function drawPresetBackdrop(
  ctx: CanvasRenderingContext2D,
  presetId: StylePresetId,
  palette: ReturnType<typeof getPaletteForScene>,
  width: number,
  height: number,
  sceneIndex: number,
  localT: number,
  unit: number,
  invertSurface: boolean
) {
  if (presetId === 'paper-grid') {
    const minor = Math.max(16, 40 * unit);
    const major = minor * 4;
    ctx.save();
    ctx.strokeStyle = invertSurface ? 'rgba(99, 140, 255, 0.14)' : 'rgba(130, 149, 173, 0.24)';
    ctx.lineWidth = Math.max(1, 1 * unit);
    ctx.beginPath();
    for (let x = -width * 0.08; x <= width * 1.08; x += minor) {
      ctx.moveTo(x, -height * 0.08);
      ctx.lineTo(x, height * 1.08);
    }
    for (let y = -height * 0.08; y <= height * 1.08; y += minor) {
      ctx.moveTo(-width * 0.08, y);
      ctx.lineTo(width * 1.08, y);
    }
    ctx.stroke();

    ctx.strokeStyle = invertSurface ? 'rgba(99, 140, 255, 0.26)' : 'rgba(96, 117, 144, 0.34)';
    ctx.lineWidth = Math.max(1.2, 1.5 * unit);
    ctx.beginPath();
    for (let x = 0; x <= width; x += major) {
      ctx.moveTo(x, -height * 0.08);
      ctx.lineTo(x, height * 1.08);
    }
    for (let y = 0; y <= height; y += major) {
      ctx.moveTo(-width * 0.08, y);
      ctx.lineTo(width * 1.08, y);
    }
    ctx.stroke();

    // Subtle paper-desk corner shade
    const vig = ctx.createRadialGradient(
      width * 0.5,
      height * 0.48,
      width * 0.28,
      width * 0.5,
      height * 0.5,
      height * 0.72
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, invertSurface ? 'rgba(0,0,0,0.38)' : 'rgba(18,24,38,0.10)');
    ctx.fillStyle = vig;
    ctx.fillRect(-width * 0.1, -height * 0.1, width * 1.2, height * 1.2);
    ctx.restore();
    return;
  }

  if (presetId === 'film-green') {
    ctx.save();
    const stripX = 28 * unit;
    ctx.strokeStyle = invertSurface ? 'rgba(18, 154, 62, 0.35)' : 'rgba(17, 24, 19, 0.16)';
    ctx.lineWidth = Math.max(1, 1.5 * unit);
    ctx.beginPath();
    ctx.moveTo(stripX + 26 * unit, 0);
    ctx.lineTo(stripX + 26 * unit, height);
    ctx.moveTo(width - stripX, 0);
    ctx.lineTo(width - stripX, height);
    ctx.stroke();

    // Left vertical sprocket index dashes
    ctx.fillStyle = invertSurface ? 'rgba(18, 154, 62, 0.55)' : 'rgba(17, 24, 19, 0.22)';
    const step = 66 * unit;
    for (let y = 40 * unit; y < height - 40 * unit; y += step) {
      ctx.fillRect(stripX - 10 * unit, y, 22 * unit, 10 * unit);
    }
    ctx.save();
    ctx.translate(stripX + 16 * unit, height * 0.52);
    ctx.rotate(-Math.PI / 2);
    ctx.font = `700 ${Math.round(16 * unit)}px "JetBrains Mono", monospace`;
    ctx.fillStyle = invertSurface ? 'rgba(134, 239, 172, 0.55)' : 'rgba(17, 24, 19, 0.38)';
    ctx.textAlign = 'center';
    ctx.fillText(`FRAME ${String(sceneIndex + 1).padStart(2, '0')}A   ·   9:16   ·   25FPS`, 0, 0);
    ctx.restore();
    ctx.restore();
    return;
  }

  if (presetId === 'cream-void') {
    ctx.save();
    // Radial halftone dots behind lower focal half
    const dotStep = 34 * unit;
    const centerX = width * 0.5;
    const centerY = height * 0.54;
    const maxDist = width * 0.56;
    ctx.fillStyle = invertSurface ? 'rgba(229, 25, 36, 0.16)' : 'rgba(17, 16, 14, 0.08)';
    for (let y = height * 0.24; y < height * 0.84; y += dotStep) {
      for (let x = width * 0.06; x < width * 0.94; x += dotStep) {
        const d = Math.hypot(x - centerX, y - centerY);
        if (d > maxDist) continue;
        const r = Math.max(0.8, (1 - d / maxDist) * 4.4 * unit);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Crisp registration L-brackets
    const insetX = width * 0.055;
    const insetY = height * 0.065;
    const arm = 36 * unit;
    ctx.strokeStyle = palette.accent;
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = Math.max(1.5, 2.5 * unit);
    ctx.beginPath();
    ctx.moveTo(insetX, insetY + arm);
    ctx.lineTo(insetX, insetY);
    ctx.lineTo(insetX + arm, insetY);
    ctx.moveTo(width - insetX - arm, insetY);
    ctx.lineTo(width - insetX, insetY);
    ctx.lineTo(width - insetX, insetY + arm);
    ctx.moveTo(insetX, height - insetY - arm);
    ctx.lineTo(insetX, height - insetY);
    ctx.lineTo(insetX + arm, height - insetY);
    ctx.moveTo(width - insetX - arm, height - insetY);
    ctx.lineTo(width - insetX, height - insetY);
    ctx.lineTo(width - insetX, height - insetY - arm);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (presetId === 'teal-vsl') {
    ctx.save();
    const glow = ctx.createRadialGradient(
      width * 0.5,
      height * 0.52,
      width * 0.04,
      width * 0.5,
      height * 0.52,
      width * 0.62
    );
    glow.addColorStop(0, 'rgba(43, 227, 198, 0.24)');
    glow.addColorStop(0.55, 'rgba(13, 86, 82, 0.14)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    // Subtle crisp dot matrix
    const spacing = 48 * unit;
    ctx.fillStyle = 'rgba(120, 245, 224, 0.14)';
    for (let y = spacing; y < height; y += spacing) {
      for (let x = spacing; x < width; x += spacing) {
        ctx.fillRect(x, y, Math.max(1.5, 2.2 * unit), Math.max(1.5, 2.2 * unit));
      }
    }

    // Smooth curved accent arc sweep across mid-frame
    const drawU = easeOutCubic(Math.min(1, (localT + 0.25) / 0.9));
    ctx.strokeStyle = 'rgba(43, 227, 198, 0.34)';
    ctx.lineWidth = Math.max(1.5, 2.4 * unit);
    ctx.beginPath();
    ctx.moveTo(-40 * unit, height * 0.64);
    ctx.quadraticCurveTo(
      width * (0.28 + 0.22 * drawU),
      height * 0.42,
      width * (0.35 + 0.72 * drawU),
      height * 0.54
    );
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (presetId === 'collage-sun') {
    const horizonY = height * 0.615;
    const tile = Math.max(24, 68 * unit);
    ctx.save();
    // Crisp architectural tile sky grid
    ctx.fillStyle = invertSurface ? '#102428' : '#F6F7F5';
    ctx.fillRect(-width * 0.1, -height * 0.1, width * 1.2, horizonY + height * 0.1);
    ctx.strokeStyle = invertSurface ? 'rgba(209, 250, 229, 0.14)' : 'rgba(20, 32, 36, 0.17)';
    ctx.lineWidth = Math.max(1, 1.3 * unit);
    ctx.beginPath();
    for (let x = 0; x <= width; x += tile) {
      ctx.moveTo(x, -height * 0.1);
      ctx.lineTo(x, horizonY);
    }
    for (let y = horizonY; y >= -height * 0.1; y -= tile) {
      ctx.moveTo(-width * 0.1, y);
      ctx.lineTo(width * 1.1, y);
    }
    ctx.stroke();

    // Rising golden ochre sun disc peeking above the horizon
    const sunRise = easeOutCubic(Math.min(1, localT <= 0.001 ? 0.92 : (localT + 0.15) / 0.85));
    const sunR = 238 * unit;
    const sunY = horizonY + sunR * (0.36 - 0.58 * sunRise);
    ctx.save();
    ctx.beginPath();
    ctx.rect(-width * 0.1, -height * 0.1, width * 1.2, horizonY + height * 0.1);
    ctx.clip();
    const sunGrad = ctx.createLinearGradient(width * 0.5, sunY - sunR, width * 0.5, horizonY);
    sunGrad.addColorStop(0, '#F5BE32');
    sunGrad.addColorStop(1, '#E39D1B');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(width * 0.5, sunY, sunR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Rich teal-emerald textured meadow horizon band
    const grassGrad = ctx.createLinearGradient(0, horizonY, 0, height * 1.1);
    grassGrad.addColorStop(0, invertSurface ? '#0A5E56' : '#169682');
    grassGrad.addColorStop(0.32, invertSurface ? '#084746' : '#0E756B');
    grassGrad.addColorStop(1, invertSurface ? '#042529' : '#073F47');
    ctx.fillStyle = grassGrad;
    ctx.fillRect(-width * 0.1, horizonY, width * 1.2, height * 0.52);

    // Subtle graphic grass contour waves & fine stipple grain
    ctx.strokeStyle = 'rgba(3, 28, 34, 0.24)';
    ctx.lineWidth = Math.max(2, 5 * unit);
    for (let row = 0; row < 12; row += 1) {
      const ry = horizonY + (row * 34 + 14) * unit;
      ctx.beginPath();
      for (let x = -40 * unit; x <= width + 40 * unit; x += 28 * unit) {
        const wave = Math.sin(x * 0.008 + row * 1.15) * (6 + row * 0.7) * unit;
        if (x <= -40 * unit) ctx.moveTo(x, ry + wave);
        else ctx.lineTo(x, ry + wave);
      }
      ctx.stroke();
    }
    // Crisp horizon seam hairline
    ctx.fillStyle = 'rgba(7, 36, 40, 0.45)';
    ctx.fillRect(-width * 0.1, horizonY - 1 * unit, width * 1.2, Math.max(1.5, 2.5 * unit));
    ctx.restore();
  }
}

function drawCoverVideoFrame(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  radius: number
) {
  const vw = video.videoWidth || 720;
  const vh = video.videoHeight || 1280;
  const srcAspect = vw / vh;
  const dstAspect = dw / Math.max(1, dh);
  let sx = 0;
  let sy = 0;
  let sw = vw;
  let sh = vh;
  if (srcAspect > dstAspect) {
    sw = vh * dstAspect;
    sx = (vw - sw) / 2;
  } else {
    sh = vw / dstAspect;
    sy = (vh - sh) / 2;
  }
  ctx.save();
  drawRoundedRect(ctx, dx, dy, dw, dh, radius);
  ctx.clip();
  ctx.drawImage(video, sx, sy, sw, sh, dx, dy, dw, dh);
  ctx.restore();
}

function drawStyledCutoutSprite(params: {
  ctx: CanvasRenderingContext2D;
  source: HTMLCanvasElement | HTMLImageElement;
  bx: number;
  by: number;
  bw: number;
  bh: number;
  localTimeSec: number;
  elapsed: number;
  unit: number;
  preset: StylePresetConfig;
  palette: ReturnType<typeof getPaletteForScene>;
  motionMode: CutoutMotionType;
  isFirstSceneFrameZero: boolean;
}) {
  const { ctx, source, bx, by, bw, bh, localTimeSec, elapsed, unit, preset, palette, motionMode, isFirstSceneFrameZero } = params;
  const sw = source instanceof HTMLCanvasElement ? source.width : source.naturalWidth || source.width || 1;
  const sh = source instanceof HTMLCanvasElement ? source.height : source.naturalHeight || source.height || 1;
  const cx = bx + bw / 2;
  const cy = by + bh / 2;

  const scale = Math.min((bw * 0.94) / sw, (bh * 0.98) / sh);
  const drawW = sw * scale;
  const drawH = sh * scale;
  const discR = Math.min(bw, bh) * 0.43;

  // Signature graphic backdrop accent behind transparent cutouts
  if (motionMode === 'orbit') {
    const enterU = easeOutBack(Math.min(1, isFirstSceneFrameZero ? 1 : (elapsed + 0.08) / 0.55));
    const r = discR * Math.max(0.2, enterU);
    ctx.save();
    ctx.fillStyle = palette.accent;
    ctx.globalAlpha = preset.id === 'paper-grid' ? 0.92 : 0.24;
    ctx.beginPath();
    ctx.arc(cx, cy + bh * 0.03, r * 0.88, 0, Math.PI * 2);
    ctx.fill();

    // Rotating dashed orbit ring
    ctx.translate(cx, cy + bh * 0.03);
    ctx.rotate(localTimeSec * 0.45);
    ctx.strokeStyle = preset.id === 'paper-grid' ? '#161920' : palette.accent;
    ctx.globalAlpha = 0.58;
    ctx.lineWidth = Math.max(2, 3.2 * unit);
    ctx.setLineDash([14 * unit, 11 * unit]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.07, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  } else if (preset.id === 'film-green') {
    const r = discR * 0.9;
    ctx.save();
    ctx.fillStyle = palette.accent;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(cx, cy + bh * 0.02, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.42)';
    ctx.lineWidth = Math.max(1.2, 2 * unit);
    ctx.beginPath();
    ctx.moveTo(cx - r * 1.24, cy + bh * 0.02);
    ctx.lineTo(cx + r * 1.24, cy + bh * 0.02);
    ctx.moveTo(cx, cy + bh * 0.02 - r * 1.15);
    ctx.lineTo(cx, cy + bh * 0.02 + r * 1.15);
    ctx.stroke();
    ctx.restore();
  } else if (preset.id === 'teal-vsl') {
    ctx.save();
    const padX = Math.max(20 * unit, (bw - drawW) * 0.35);
    drawRoundedRect(ctx, bx + padX * 0.4, by + 6 * unit, bw - padX * 0.8, bh - 12 * unit, 28 * unit);
    ctx.fillStyle = 'rgba(10, 44, 44, 0.42)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(43, 227, 198, 0.46)';
    ctx.lineWidth = Math.max(1.5, 2.4 * unit);
    ctx.stroke();
    ctx.restore();
  } else if (motionMode === 'pop' && preset.id !== 'collage-sun') {
    ctx.save();
    ctx.fillStyle = palette.accent;
    ctx.globalAlpha = 0.2;
    ctx.beginPath();
    ctx.arc(cx, cy + bh * 0.04, discR * 0.84, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.32)';
  ctx.shadowBlur = 28 * unit;
  ctx.shadowOffsetY = 14 * unit;

  if (motionMode === 'slice-assemble') {
    const slices = 7;
    const rawU = isFirstSceneFrameZero ? 1 : Math.max(0, Math.min(1, elapsed / 0.68));
    const dx = cx - drawW / 2;
    const dy = cy - drawH / 2;
    const sliceSrcH = sh / slices;
    const sliceDstH = drawH / slices;
    for (let i = 0; i < slices; i += 1) {
      const stagger = i * 0.055;
      const bandU = easeOutCubic(Math.max(0, Math.min(1, (rawU - stagger) / Math.max(0.25, 1 - stagger))));
      const dir = i % 2 === 0 ? -1 : 1;
      const offsetX = dir * (1 - bandU) * 260 * unit;
      ctx.save();
      ctx.globalAlpha = Math.max(0.08, bandU);
      ctx.drawImage(
        source,
        0,
        i * sliceSrcH,
        sw,
        sliceSrcH + 0.5,
        dx + offsetX,
        dy + i * sliceDstH,
        drawW,
        sliceDstH + 0.8
      );
      ctx.restore();
    }
  } else {
    const floatY =
      motionMode === 'float'
        ? Math.sin(localTimeSec * 2.4) * 12 * unit
        : motionMode === 'orbit'
          ? Math.sin(localTimeSec * 1.9) * 8 * unit
          : 0;
    const tilt = motionMode === 'float' ? Math.sin(localTimeSec * 1.5) * 0.025 : 0;
    const popScale =
      motionMode === 'pop' || motionMode === 'orbit'
        ? isFirstSceneFrameZero
          ? 1
          : 0.84 + 0.16 * easeOutBack(Math.min(1, Math.max(0, elapsed / 0.48)))
        : 1;
    ctx.translate(cx, cy + floatY);
    if (tilt) ctx.rotate(tilt);
    if (popScale !== 1) ctx.scale(popScale, popScale);
    ctx.drawImage(source, -drawW / 2, -drawH / 2, drawW, drawH);
  }
  ctx.restore();
}

let cachedTransitionCanvas: HTMLCanvasElement | null = null;

function getTransitionCanvas(width: number, height: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (!cachedTransitionCanvas) {
    cachedTransitionCanvas = document.createElement('canvas');
  }
  if (cachedTransitionCanvas.width !== width || cachedTransitionCanvas.height !== height) {
    cachedTransitionCanvas.width = width;
    cachedTransitionCanvas.height = height;
  }
  return cachedTransitionCanvas;
}

export interface RenderFrameResult {
  activeSceneIndex: number;
  activeSceneId: string | null;
  totalDurationSec: number;
  overflowWarnings: string[];
}

interface TextFitResult {
  fontSize: number;
  lines: string[];
  lineHeight: number;
  overflowed: boolean;
}

function splitGraphemes(text: string): string[] {
  const SegmenterCtor = (
    Intl as unknown as {
      Segmenter?: new (
        locales?: string,
        opts?: { granularity: 'grapheme' }
      ) => { segment: (input: string) => Iterable<{ segment: string }> };
    }
  ).Segmenter;
  if (SegmenterCtor) {
    const seg = new SegmenterCtor(undefined, { granularity: 'grapheme' });
    return Array.from(seg.segment(text), (part) => part.segment);
  }
  return Array.from(text);
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = sanitizePlainText(text).split(/\n/);
  const result: string[] = [];

  for (const paragraph of paragraphs) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      result.push('');
      continue;
    }
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
        continue;
      }
      if (current) {
        result.push(current);
        current = '';
      }
      if (ctx.measureText(word).width <= maxWidth) {
        current = word;
      } else {
        // Wrap overly long Tamil or technical words along grapheme clusters so ligatures stay intact
        const graphemes = splitGraphemes(word);
        let chunk = '';
        for (const g of graphemes) {
          const next = chunk + g;
          if (ctx.measureText(next).width <= maxWidth || chunk.length === 0) {
            chunk = next;
          } else {
            result.push(chunk);
            chunk = g;
          }
        }
        current = chunk;
      }
    }
    if (current) result.push(current);
  }

  return result.filter((l, i, arr) => l.length > 0 || i < arr.length - 1);
}

function fitTextToBox(
  ctx: CanvasRenderingContext2D,
  text: string,
  opts: {
    fontFamily: string;
    fontWeight: number;
    italic?: boolean;
    maxWidth: number;
    maxHeight: number;
    maxFontPx: number;
    minFontPx: number;
    lineHeightRatio?: number;
    preserveExplicitLines?: boolean;
  }
): TextFitResult {
  const ratio = opts.lineHeightRatio ?? 1.24;
  const stylePrefix = opts.italic ? 'italic ' : '';
  const explicitLines = opts.preserveExplicitLines
    ? text
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
    : null;

  let size = Math.max(4, Math.round(opts.maxFontPx));
  const floor = Math.max(4, Math.min(size, Math.round(opts.minFontPx)));
  let bestLines: string[] = explicitLines && explicitLines.length > 0 ? explicitLines : [text];

  while (size >= floor) {
    ctx.font = `${stylePrefix}${opts.fontWeight} ${size}px ${opts.fontFamily}`;
    const lines =
      explicitLines && explicitLines.length > 0
        ? explicitLines
        : wrapTextLines(ctx, text, opts.maxWidth);
    const lineHeight = size * ratio;
    const totalHeight = lines.length * lineHeight;
    const widest = lines.reduce((max, line) => Math.max(max, ctx.measureText(line).width), 0);
    bestLines = lines;
    if (totalHeight <= opts.maxHeight && widest <= opts.maxWidth + 1) {
      return { fontSize: size, lines, lineHeight, overflowed: false };
    }
    size -= Math.max(1, Math.round(size * 0.055));
  }

  ctx.font = `${stylePrefix}${opts.fontWeight} ${floor}px ${opts.fontFamily}`;
  if (explicitLines && explicitLines.length > 0) {
    const lineHeight = floor * ratio;
    const widest = explicitLines.reduce((max, line) => Math.max(max, ctx.measureText(line).width), 0);
    if (widest <= opts.maxWidth + 1 && explicitLines.length * lineHeight <= opts.maxHeight) {
      return { fontSize: floor, lines: explicitLines, lineHeight, overflowed: false };
    }
  }
  bestLines = wrapTextLines(ctx, text, opts.maxWidth);
  const lineHeight = floor * ratio;
  const maxLines = Math.max(1, Math.floor(opts.maxHeight / lineHeight));
  const overflowed =
    bestLines.length > maxLines ||
    bestLines.some((line) => ctx.measureText(line).width > opts.maxWidth + 1);

  return {
    fontSize: floor,
    lines: bestLines.slice(0, maxLines),
    lineHeight,
    overflowed,
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawMaskedUserAsset(
  ctx: CanvasRenderingContext2D,
  asset: MediaAssetMeta,
  image: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  opts: { radius: number; maskFill: string; fit?: 'cover' | 'contain'; frameBg?: string }
) {
  const iw = image.naturalWidth || asset.width || 1;
  const ih = image.naturalHeight || asset.height || 1;
  const crop = asset.crop ?? { id: 'crop', x: 0, y: 0, w: 1, h: 1 };
  const sx = Math.max(0, Math.min(iw - 1, crop.x * iw));
  const sy = Math.max(0, Math.min(ih - 1, crop.y * ih));
  const sw = Math.max(1, Math.min(iw - sx, crop.w * iw));
  const sh = Math.max(1, Math.min(ih - sy, crop.h * ih));

  ctx.save();
  drawRoundedRect(ctx, dx, dy, dw, dh, opts.radius);
  ctx.clip();

  if (opts.frameBg && !asset.isCutoutPng) {
    ctx.fillStyle = opts.frameBg;
    ctx.fillRect(dx, dy, dw, dh);
  }

  const srcAspect = sw / sh;
  const dstAspect = dw / dh;
  const fit = asset.isCutoutPng || asset.tag === 'logo' || asset.tag === 'poster'
    ? opts.fit ?? 'contain'
    : opts.fit ?? 'cover';

  let drawX = dx;
  let drawY = dy;
  let drawW = dw;
  let drawH = dh;

  if (fit === 'contain') {
    if (srcAspect > dstAspect) {
      drawH = dw / srcAspect;
      drawY = dy + (dh - drawH) / 2;
    } else {
      drawW = dh * srcAspect;
      drawX = dx + (dw - drawW) / 2;
    }
  } else {
    if (srcAspect > dstAspect) {
      drawW = dh * srcAspect;
      drawX = dx + (dw - drawW) / 2;
    } else {
      drawH = dw / srcAspect;
      drawY = dy + (dh - drawH) / 2;
    }
  }

  ctx.drawImage(image, sx, sy, sw, sh, drawX, drawY, drawW, drawH);

  // Project mask rectangles defined in normalized original image space into the drawn frame
  for (const mask of asset.masks) {
    const mx = ((mask.x * iw - sx) / sw) * drawW + drawX;
    const my = ((mask.y * ih - sy) / sh) * drawH + drawY;
    const mw = ((mask.w * iw) / sw) * drawW;
    const mh = ((mask.h * ih) / sh) * drawH;
    if (mw > 0.5 && mh > 0.5) {
      ctx.fillStyle = opts.maskFill;
      ctx.fillRect(mx, my, mw, mh);
    }
  }

  ctx.restore();
}

function drawHighlightedLines(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  opts: {
    x: number;
    y: number;
    w: number;
    lineHeight: number;
    fontSize: number;
    align: 'left' | 'center';
    textColor: string;
    highlightWord?: string;
    lineHighlights?: string[];
    highlightBg: string;
    highlightText: string;
  }
) {
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  lines.forEach((line, lineIdx) => {
    const rawNeedle = opts.lineHighlights?.[lineIdx] ?? opts.highlightWord ?? '';
    const needle = rawNeedle.trim().toLowerCase();
    const lineW = ctx.measureText(line).width;
    let cursorX = opts.align === 'center' ? opts.x + (opts.w - lineW) / 2 : opts.x;
    const cy = opts.y + lineIdx * opts.lineHeight + opts.lineHeight / 2;

    if (!needle) {
      ctx.fillStyle = opts.textColor;
      ctx.fillText(line, cursorX, cy);
      return;
    }

    const lower = line.toLowerCase();
    const isAsciiWordChar = (ch: string | undefined) => !!ch && /[a-z0-9_]/i.test(ch);
    const enforceLeftBoundary = isAsciiWordChar(needle[0]);
    const enforceRightBoundary = isAsciiWordChar(needle[needle.length - 1]);
    let idx = 0;
    while (idx < line.length) {
      let searchFrom = idx;
      let hit = -1;
      while (searchFrom < line.length) {
        const candidate = lower.indexOf(needle, searchFrom);
        if (candidate === -1) break;
        const leftOk = !enforceLeftBoundary || !isAsciiWordChar(line[candidate - 1]);
        const rightOk = !enforceRightBoundary || !isAsciiWordChar(line[candidate + needle.length]);
        if (leftOk && rightOk) {
          hit = candidate;
          break;
        }
        searchFrom = candidate + 1;
      }
      if (hit === -1) {
        const rest = line.slice(idx);
        ctx.fillStyle = opts.textColor;
        ctx.fillText(rest, cursorX, cy);
        break;
      }
      if (hit > idx) {
        const before = line.slice(idx, hit);
        ctx.fillStyle = opts.textColor;
        ctx.fillText(before, cursorX, cy);
        cursorX += ctx.measureText(before).width;
      }
      const matched = line.slice(hit, hit + needle.length);
      const matchW = ctx.measureText(matched).width;
      const padX = Math.max(6, opts.fontSize * 0.14);
      const boxH = opts.fontSize * 1.12;
      ctx.fillStyle = opts.highlightBg;
      drawRoundedRect(ctx, cursorX - padX * 0.45, cy - boxH / 2, matchW + padX * 0.9, boxH, 8);
      ctx.fill();
      ctx.fillStyle = opts.highlightText;
      ctx.fillText(matched, cursorX, cy);
      cursorX += matchW;
      idx = hit + needle.length;
    }
  });
}

function drawWordPopLines(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  opts: {
    x: number;
    y: number;
    w: number;
    lineHeight: number;
    fontSize: number;
    align: 'left' | 'center';
    textColor: string;
    highlightWord?: string;
    lineHighlights?: string[];
    wordTimings?: WordRevealCue[];
    localTimeSec: number;
    showAllImmediate: boolean;
    unit: number;
    highlightBg: string;
    highlightText: string;
  }
) {
  const spaceW = ctx.measureText(' ').width;
  const popDur = 0.28;
  const fallbackStep = 0.2;
  const cues = opts.wordTimings ?? [];
  let flatIdx = 0;

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  lines.forEach((line, lineIdx) => {
    const tokens = line.split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return;

    const lineHlRaw = (opts.lineHighlights?.[lineIdx] ?? opts.highlightWord ?? '').trim();
    const lineHlNorm = lineHlRaw.replace(/[.,?!:"']/g, '').toLowerCase();
    const tokenWidths = tokens.map((tok) => ctx.measureText(tok).width);
    const totalLineW =
      tokenWidths.reduce((sum, w) => sum + w, 0) + spaceW * Math.max(0, tokens.length - 1);
    let cursorX = opts.align === 'center' ? opts.x + (opts.w - totalLineW) / 2 : opts.x;
    const cy = opts.y + lineIdx * opts.lineHeight + opts.lineHeight / 2;

    let highlightedOnce = false;
    tokens.forEach((tok, tokIdx) => {
      const cue = cues[flatIdx];
      const revealSec = cue ? cue.revealSec : flatIdx * fallbackStep;
      flatIdx += 1;

      const tokW = tokenWidths[tokIdx];
      const tokNorm = tok.replace(/[.,?!:"']/g, '').toLowerCase();
      const isHighlight =
        cue?.isHighlight !== undefined
          ? cue.isHighlight
          : !highlightedOnce && lineHlNorm.length > 0 && tokNorm === lineHlNorm;
      if (isHighlight) highlightedOnce = true;

      const elapsed = opts.showAllImmediate ? popDur : opts.localTimeSec - revealSec;
      if (elapsed < 0) {
        cursorX += tokW + spaceW;
        return;
      }

      const p = Math.max(0, Math.min(1, elapsed / popDur));
      const scale = opts.showAllImmediate ? 1 : 0.78 + 0.22 * easeOutBack(p, 1.9);
      const alpha = opts.showAllImmediate ? 1 : Math.min(1, p * 2.4);
      const dy = opts.showAllImmediate ? 0 : (1 - easeOutCubic(p)) * 16 * opts.unit;
      const blurPx = opts.showAllImmediate ? 0 : (1 - easeOutCubic(p)) * 7 * opts.unit;
      const wordCx = cursorX + tokW / 2;

      ctx.save();
      ctx.globalAlpha *= alpha;
      if ('filter' in ctx && blurPx > 0.2) {
        ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
      }
      ctx.translate(wordCx, cy + dy);
      ctx.scale(scale, scale);
      ctx.translate(-wordCx, -cy);

      if (isHighlight) {
        const padX = Math.max(5, opts.fontSize * 0.16);
        const boxH = opts.fontSize * 1.14;
        const radius = Math.max(5, opts.fontSize * 0.14);
        ctx.fillStyle = opts.highlightBg;
        drawRoundedRect(ctx, cursorX - padX * 0.45, cy - boxH / 2, tokW + padX * 0.9, boxH, radius);
        ctx.fill();
        ctx.fillStyle = opts.highlightText;
      } else {
        ctx.fillStyle = opts.textColor;
      }
      ctx.fillText(tok, cursorX, cy);
      if ('filter' in ctx) {
        ctx.filter = 'none';
      }
      ctx.restore();

      cursorX += tokW + spaceW;
    });
  });
}

function drawDeterministicGrain(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  frameIndex: number
) {
  ctx.save();
  let seed = ((frameIndex + 1) * 747796405 + 2891336453) >>> 0;
  const count = Math.min(420, Math.round((width * height) / 4800));
  const dotSize = Math.max(1.2, width / 540);
  for (let i = 0; i < count; i += 1) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const rx = (seed & 0xffff) / 0xffff;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const ry = (seed & 0xffff) / 0xffff;
    const bright = (seed & 1) === 1;
    ctx.fillStyle = bright ? 'rgba(255,255,255,0.032)' : 'rgba(0,0,0,0.036)';
    ctx.fillRect(rx * width, ry * height, dotSize, dotSize);
  }
  ctx.restore();
}

function drawVignette(ctx: CanvasRenderingContext2D, width: number, height: number) {
  ctx.save();
  const grad = ctx.createRadialGradient(
    width / 2,
    height / 2,
    width * 0.28,
    width / 2,
    height / 2,
    Math.max(width, height) * 0.76
  );
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.34)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

function computeMotionTransform(
  animation: AnimationType,
  rawProgress: number,
  isFrameZeroHook: boolean,
  unit: number
): { opacity: number; dx: number; dy: number; scale: number; reveal: number } {
  // Hook stays immediately readable at frame 0 (no blank fade-in)
  if (isFrameZeroHook && rawProgress <= 0.001) {
    return { opacity: 1, dx: 0, dy: 0, scale: 1, reveal: 1 };
  }
  const p = Math.max(0, Math.min(1, rawProgress));
  const cubic = easeOutCubic(p);
  const back = easeOutBack(p, 1.55);

  switch (animation) {
    case 'word-pop':
      return { opacity: 1, dx: 0, dy: 0, scale: 1, reveal: 1 };
    case 'up':
      return { opacity: cubic, dx: 0, dy: (1 - cubic) * 54 * unit, scale: 1, reveal: 1 };
    case 'left':
      return { opacity: cubic, dx: (1 - cubic) * 72 * unit, dy: 0, scale: 1, reveal: 1 };
    case 'right':
      return { opacity: cubic, dx: -(1 - cubic) * 72 * unit, dy: 0, scale: 1, reveal: 1 };
    case 'pop':
      return { opacity: Math.min(1, p * 2.4), dx: 0, dy: 0, scale: 0.74 + 0.26 * back, reveal: 1 };
    case 'fade':
      return { opacity: cubic, dx: 0, dy: 0, scale: 1, reveal: 1 };
    case 'mask-reveal':
      return { opacity: 1, dx: 0, dy: (1 - cubic) * 18 * unit, scale: 1, reveal: Math.max(0.02, cubic) };
    case 'typewriter':
      return { opacity: 1, dx: 0, dy: 0, scale: 1, reveal: p };
    case 'counter':
      return { opacity: Math.min(1, p * 2.5), dx: 0, dy: (1 - cubic) * 18 * unit, scale: 1, reveal: cubic };
    case 'draw-on':
      return { opacity: 1, dx: 0, dy: 0, scale: 1, reveal: cubic };
  }
}

function drawSafeZoneOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  safeZoneStyle: SafeZoneStyle = 'standard'
) {
  const isTechman = safeZoneStyle === 'techman-150-400';
  const topY = isTechman ? height * (150 / 1920) : height * SAFE_TOP_RATIO;
  const bottomY = isTechman ? height * ((1920 - 400) / 1920) : height * (1 - SAFE_BOTTOM_RATIO);
  const captionY = height * CAPTION_Y_RATIO;
  const fontPx = Math.max(9, Math.round(width * 0.019));

  ctx.save();
  ctx.fillStyle = 'rgba(225, 29, 46, 0.075)';
  ctx.fillRect(0, 0, width, topY);
  ctx.fillRect(0, bottomY, width, height - bottomY);

  ctx.strokeStyle = 'rgba(198, 255, 61, 0.65)';
  ctx.lineWidth = Math.max(1, width / 540);
  ctx.setLineDash([7, 6]);
  ctx.beginPath();
  ctx.moveTo(0, topY);
  ctx.lineTo(width, topY);
  ctx.moveTo(0, bottomY);
  ctx.lineTo(width, bottomY);
  ctx.stroke();

  // Subtle side tick markers for the 72% caption anchor so no line crosses Tamil caption text
  ctx.strokeStyle = 'rgba(198, 255, 61, 0.55)';
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(0, captionY);
  ctx.lineTo(width * 0.045, captionY);
  ctx.moveTo(width * 0.955, captionY);
  ctx.lineTo(width, captionY);
  ctx.stroke();

  ctx.font = `600 ${fontPx}px "JetBrains Mono", monospace`;
  ctx.fillStyle = 'rgba(198, 255, 61, 0.88)';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillText(isTechman ? 'TOP SAFE 150px' : 'TOP SAFE 14%', width * 0.96, topY - 7);

  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillText('CAPTION 72%', width * 0.92, height * (CAPTION_Y_RATIO - 0.052));

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(
    isTechman ? 'BOTTOM SAFE 400px (IG UI)' : 'BOTTOM SAFE 20% (IG UI)',
    width * 0.04,
    bottomY + 8
  );
  ctx.restore();
}

function getPaletteForScene(preset: StylePresetConfig, invertSurface: boolean) {
  if (!invertSurface) {
    return {
      bgA: preset.bgPrimary,
      bgB: preset.bgSecondary,
      ink: preset.textPrimary,
      muted: preset.textMuted,
      surface: preset.surface,
      border: preset.surfaceBorder,
      accent: preset.accent,
      accentText: preset.accentText,
    };
  }
  const lightAlt = preset.bgAltLight === '#F2F4EF' || preset.bgAltLight.startsWith('#F');
  return {
    bgA: preset.bgAltLight,
    bgB: preset.bgAltLight,
    ink: preset.textOnAltLight,
    muted: lightAlt ? '#45484F' : '#B2B5BD',
    surface: lightAlt ? 'rgba(11, 12, 14, 0.06)' : 'rgba(255, 255, 255, 0.07)',
    border: lightAlt ? 'rgba(11, 12, 14, 0.16)' : 'rgba(255, 255, 255, 0.16)',
    accent: lightAlt && preset.accent === '#C6FF3D' ? '#0B0C0E' : lightAlt && preset.accent === '#FFFFFF' ? '#101010' : preset.accent,
    accentText: lightAlt && preset.accent === '#C6FF3D' ? '#C6FF3D' : lightAlt && preset.accent === '#FFFFFF' ? '#FFFFFF' : preset.accentText,
  };
}

function drawSceneElement(
  ctx: CanvasRenderingContext2D,
  el: SceneElement,
  scene: TimelineScene,
  localTimeSec: number,
  width: number,
  height: number,
  preset: StylePresetConfig,
  palette: ReturnType<typeof getPaletteForScene>,
  assetMap: Map<string, MediaAssetMeta>,
  imageMap: Map<string, HTMLImageElement>,
  overflowWarnings: string[],
  videoMap?: Map<string, HTMLVideoElement>
) {
  const unit = width / 1080;
  const elapsed = localTimeSec - el.start;
  const isFrameZeroHook = scene.lineIndex === 0 && el.start === 0 && (el.kind === 'headline' || el.kind === 'kicker' || el.kind === 'rule' || el.kind === 'image');
  if (elapsed < 0 && !isFrameZeroHook) return;

  const animDuration =
    el.animation === 'typewriter'
      ? Math.min(1.6, Math.max(0.55, (scene.outEndSec - scene.outStartSec) * 0.52))
      : el.animation === 'counter'
        ? 0.9
        : 0.44;
  const rawProgress = isFrameZeroHook && localTimeSec <= 0.001 ? 1 : elapsed / animDuration;
  const motion = computeMotionTransform(el.animation, rawProgress, isFrameZeroHook, unit);

  const bx = el.x * width;
  const by = el.y * height;
  const bw = el.w * width;
  const bh = el.h * height;
  const cx = bx + bw / 2;
  const cy = by + bh / 2;

  ctx.save();
  ctx.globalAlpha *= Math.max(0, Math.min(1, motion.opacity));
  ctx.translate(cx + motion.dx, cy + motion.dy);
  ctx.scale(motion.scale, motion.scale);
  ctx.translate(-cx, -cy);

  if (el.animation === 'mask-reveal') {
    ctx.beginPath();
    ctx.rect(bx - 12 * unit, by - 12 * unit, (bw + 24 * unit), (bh + 24 * unit) * motion.reveal);
    ctx.clip();
  }

  if (el.kind === 'kicker') {
    const label = sanitizePlainText(el.text || '').toUpperCase();
    const fit = fitTextToBox(ctx, label, {
      fontFamily: '"JetBrains Mono", "Noto Sans Tamil", monospace',
      fontWeight: 600,
      maxWidth: bw,
      maxHeight: bh,
      maxFontPx: 26 * unit,
      minFontPx: 14 * unit,
    });
    ctx.fillStyle = palette.muted;
    ctx.textBaseline = 'middle';
    ctx.textAlign = el.align === 'center' ? 'center' : 'left';
    ctx.fillText(fit.lines[0] || '', el.align === 'center' ? cx : bx, cy);
  } else if (el.kind === 'rule') {
    ctx.fillStyle = palette.accent;
    ctx.fillRect(bx, by, bw * motion.reveal, Math.max(3, bh));
  } else if (el.kind === 'counter') {
    const target = el.counterTarget ?? 0;
    const isInt = Number.isInteger(target);
    const currentVal = target * motion.reveal;
    const formatted = `${isInt ? Math.round(currentVal) : currentVal.toFixed(1)}${el.counterSuffix || ''}`;
    const fit = fitTextToBox(ctx, formatted, {
      fontFamily: preset.displayFont,
      fontWeight: 800,
      maxWidth: bw,
      maxHeight: bh,
      maxFontPx: 124 * unit,
      minFontPx: 44 * unit,
      lineHeightRatio: 1.05,
    });
    ctx.fillStyle = palette.accent;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(fit.lines[0] || '', bx, cy);
  } else if (el.kind === 'headline') {
    const fullText = sanitizePlainText(el.text || '');
    const graphemes = el.animation === 'typewriter' ? splitGraphemes(fullText) : null;
    const visibleText =
      graphemes
        ? graphemes.slice(0, Math.max(1, Math.round(graphemes.length * Math.min(1, motion.reveal)))).join('')
        : fullText;
    const preserveDirectorLines =
      (el.animation === 'word-pop' || Boolean(el.lineHighlights && el.lineHighlights.length > 0)) &&
      fullText.includes('\n');
    const fit = fitTextToBox(ctx, fullText, {
      fontFamily: preset.displayFont,
      fontWeight: 800,
      italic: preset.italicDisplay,
      maxWidth: preserveDirectorLines ? bw - 18 * unit : bw,
      maxHeight: bh,
      maxFontPx: scene.templateId === 'cta-card' ? 96 * unit : 82 * unit,
      minFontPx: preserveDirectorLines ? 32 * unit : 28 * unit,
      lineHeightRatio: preserveDirectorLines ? 1.38 : 1.24,
      preserveExplicitLines: preserveDirectorLines,
    });
    if (fit.overflowed) {
      overflowWarnings.push(`Scene ${scene.lineIndex + 1} (${scene.label}): headline was shortened to fit safe box.`);
    }
    const drawLines =
      el.animation === 'typewriter'
        ? wrapTextLines(ctx, visibleText, bw).slice(0, fit.lines.length)
        : fit.lines;
    const blockH = drawLines.length * fit.lineHeight;
    const startY = el.align === 'center' ? by + (bh - blockH) / 2 : by + Math.min(18 * unit, Math.max(0, (bh - blockH) * 0.25));
    if (el.animation === 'word-pop') {
      drawWordPopLines(ctx, drawLines, {
        x: bx,
        y: startY,
        w: bw,
        lineHeight: fit.lineHeight,
        fontSize: fit.fontSize,
        align: el.align ?? 'left',
        textColor: palette.ink,
        highlightWord: el.highlightWord,
        lineHighlights: el.lineHighlights,
        wordTimings: el.wordTimings,
        localTimeSec,
        showAllImmediate: isFrameZeroHook && localTimeSec <= 0.001,
        unit,
        highlightBg: palette.accent,
        highlightText: palette.accentText,
      });
    } else {
      drawHighlightedLines(ctx, drawLines, {
        x: bx,
        y: startY,
        w: bw,
        lineHeight: fit.lineHeight,
        fontSize: fit.fontSize,
        align: el.align ?? 'left',
        textColor: palette.ink,
        highlightWord: el.highlightWord,
        lineHighlights: el.lineHighlights,
        highlightBg: palette.accent,
        highlightText: palette.accentText,
      });
    }
  } else if (el.kind === 'subtext') {
    const full = sanitizePlainText(el.text || '');
    const extra = sanitizePlainText(el.subtext || '');
    const combined = extra ? `${full}\n${extra}` : full;
    const graphemes = el.animation === 'typewriter' ? splitGraphemes(combined) : null;
    const visible =
      graphemes
        ? graphemes.slice(0, Math.max(1, Math.round(graphemes.length * Math.min(1, motion.reveal)))).join('')
        : combined;
    const fit = fitTextToBox(ctx, combined, {
      fontFamily: preset.bodyFont,
      fontWeight: 500,
      maxWidth: bw,
      maxHeight: bh,
      maxFontPx: 40 * unit,
      minFontPx: 20 * unit,
      lineHeightRatio: 1.38,
    });
    if (fit.overflowed) {
      overflowWarnings.push(`Scene ${scene.lineIndex + 1} (${scene.label}): secondary text exceeds its safe area.`);
    }
    const lines = el.animation === 'typewriter' ? wrapTextLines(ctx, visible, bw).slice(0, fit.lines.length) : fit.lines;
    ctx.fillStyle = palette.muted;
    ctx.textBaseline = 'top';
    ctx.textAlign = el.align === 'center' ? 'center' : 'left';
    lines.forEach((line, i) => {
      ctx.fillText(line, el.align === 'center' ? cx : bx, by + i * fit.lineHeight);
    });
  } else if (el.kind === 'list-item') {
    drawRoundedRect(ctx, bx, by, bw, bh, 18 * unit);
    ctx.fillStyle = palette.surface;
    ctx.fill();
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = Math.max(1.5, 2 * unit);
    ctx.stroke();

    const numW = 92 * unit;
    ctx.font = `700 ${Math.round(30 * unit)}px "JetBrains Mono", monospace`;
    ctx.fillStyle = palette.accent;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(el.indexLabel || '01', bx + numW / 2, cy);

    ctx.fillStyle = palette.border;
    ctx.fillRect(bx + numW, by + bh * 0.22, Math.max(1, 1.5 * unit), bh * 0.56);

    const textX = bx + numW + 26 * unit;
    const textW = bw - numW - 44 * unit;
    const fit = fitTextToBox(ctx, sanitizePlainText(el.text || ''), {
      fontFamily: preset.bodyFont,
      fontWeight: 600,
      maxWidth: textW,
      maxHeight: bh * 0.78,
      maxFontPx: 34 * unit,
      minFontPx: 18 * unit,
      lineHeightRatio: 1.24,
    });
    if (fit.overflowed) {
      overflowWarnings.push(`Scene ${scene.lineIndex + 1} list item ${el.indexLabel}: text is tight for row height.`);
    }
    const blockH = fit.lines.length * fit.lineHeight;
    const startY = cy - blockH / 2 + fit.lineHeight / 2;
    ctx.fillStyle = palette.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    fit.lines.forEach((line, i) => {
      ctx.fillText(line, textX, startY + i * fit.lineHeight);
    });
  } else if (el.kind === 'split-col') {
    const isAccentCol = el.tone === 'accent';
    drawRoundedRect(ctx, bx, by, bw, bh, 22 * unit);
    ctx.fillStyle = isAccentCol ? palette.accent : palette.surface;
    ctx.fill();
    if (!isAccentCol) {
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = Math.max(1.5, 2 * unit);
      ctx.stroke();
    }

    const pad = 32 * unit;
    const headFit = fitTextToBox(ctx, sanitizePlainText(el.text || '').toUpperCase(), {
      fontFamily: '"JetBrains Mono", "Noto Sans Tamil", monospace',
      fontWeight: 700,
      maxWidth: bw - pad * 2,
      maxHeight: 54 * unit,
      maxFontPx: 26 * unit,
      minFontPx: 15 * unit,
    });
    ctx.fillStyle = isAccentCol ? palette.accentText : palette.muted;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(headFit.lines[0] || '', bx + pad, by + pad);

    ctx.fillStyle = isAccentCol ? 'rgba(0,0,0,0.2)' : palette.border;
    ctx.fillRect(bx + pad, by + pad + 48 * unit, bw - pad * 2, Math.max(1.5, 2 * unit));

    const bodyFit = fitTextToBox(ctx, sanitizePlainText(el.subtext || ''), {
      fontFamily: preset.bodyFont,
      fontWeight: 600,
      maxWidth: bw - pad * 2,
      maxHeight: bh - pad * 2 - 80 * unit,
      maxFontPx: 36 * unit,
      minFontPx: 18 * unit,
      lineHeightRatio: 1.32,
    });
    if (bodyFit.overflowed) {
      overflowWarnings.push(`Scene ${scene.lineIndex + 1} split column "${el.text}": text exceeds box.`);
    }
    ctx.fillStyle = isAccentCol ? palette.accentText : palette.ink;
    bodyFit.lines.forEach((line, i) => {
      ctx.fillText(line, bx + pad, by + pad + 78 * unit + i * bodyFit.lineHeight);
    });
  } else if (el.kind === 'image') {
    const asset = el.assetId ? assetMap.get(el.assetId) : undefined;
    const img = asset ? imageMap.get(asset.id) : undefined;
    const vid = asset && asset.kind === 'video' ? videoMap?.get(asset.id) : undefined;
    const isCircle = el.tone === 'contrast' && Math.abs(bw - bh) < 12 * unit && !(asset?.bgKeyMode && asset.bgKeyMode !== 'none');
    const radius = isCircle ? bw / 2 : 24 * unit;

    if (asset && asset.kind === 'video' && vid && vid.readyState >= 2) {
      drawCoverVideoFrame(ctx, vid, bx, by, bw, bh, radius);
      drawRoundedRect(ctx, bx, by, bw, bh, radius);
      ctx.strokeStyle = preset.id === 'teal-vsl' ? 'rgba(43, 227, 198, 0.58)' : palette.border;
      ctx.lineWidth = Math.max(2, (preset.id === 'teal-vsl' ? 3.2 : 2) * unit);
      ctx.stroke();
    } else if (asset && img && isAssetSelectableForScene(asset)) {
      const hasCutout = Boolean((asset.bgKeyMode && asset.bgKeyMode !== 'none') || asset.isCutoutPng);
      const motionMode =
        el.cutoutMotion ?? getDefaultCutoutMotionForPreset(preset.id, !hasCutout);

      if (hasCutout && motionMode !== 'ken-burns') {
        const keyedSource = getKeyedImageSource(asset, img);
        drawStyledCutoutSprite({
          ctx,
          source: keyedSource,
          bx,
          by,
          bw,
          bh,
          localTimeSec,
          elapsed: Math.max(0, elapsed),
          unit,
          preset,
          palette,
          motionMode,
          isFirstSceneFrameZero: scene.lineIndex === 0 && localTimeSec <= 0.001,
        });
      } else {
        const kbZoom =
          motionMode === 'ken-burns'
            ? 1 + 0.07 * Math.min(1, Math.max(0, localTimeSec / Math.max(1, scene.outEndSec - scene.outStartSec)))
            : 1;
        ctx.save();
        drawRoundedRect(ctx, bx, by, bw, bh, radius);
        ctx.clip();
        if (kbZoom !== 1) {
          ctx.translate(cx, cy);
          ctx.scale(kbZoom, kbZoom);
          ctx.translate(-cx, -cy);
        }
        drawMaskedUserAsset(ctx, asset, img, bx, by, bw, bh, {
          radius: 0,
          maskFill: '#090A0C',
          frameBg: palette.surface,
        });
        ctx.restore();
        drawRoundedRect(ctx, bx, by, bw, bh, radius);
        ctx.strokeStyle = preset.id === 'teal-vsl' ? 'rgba(43, 227, 198, 0.5)' : palette.border;
        ctx.lineWidth = Math.max(1.5, 2.2 * unit);
        ctx.stroke();
      }
    } else {
      // Strictly typographic empty proof slot (never clip-art or generated icons)
      drawRoundedRect(ctx, bx, by, bw, bh, radius);
      ctx.fillStyle = palette.surface;
      ctx.fill();
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = Math.max(1.5, 2 * unit);
      ctx.setLineDash([8 * unit, 6 * unit]);
      ctx.stroke();
      ctx.setLineDash([]);

      const labelText = sanitizePlainText(
        el.indexLabel ? `${el.indexLabel} · ${el.text || 'Real image slot'}` : el.text || 'Attach real photo in Library'
      );
      const fit = fitTextToBox(ctx, labelText, {
        fontFamily: preset.bodyFont,
        fontWeight: 500,
        maxWidth: bw - 40 * unit,
        maxHeight: bh - 32 * unit,
        maxFontPx: 26 * unit,
        minFontPx: 14 * unit,
        lineHeightRatio: 1.3,
      });
      ctx.fillStyle = palette.muted;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const totalH = fit.lines.length * fit.lineHeight;
      fit.lines.forEach((line, i) => {
        ctx.fillText(line, cx, cy - totalH / 2 + i * fit.lineHeight + fit.lineHeight / 2);
      });
    }
  } else if (el.kind === 'chip') {
    drawRoundedRect(ctx, bx, by, bw, bh, 12 * unit);
    ctx.fillStyle = palette.surface;
    ctx.fill();
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = Math.max(1, 1.5 * unit);
    ctx.stroke();

    const fit = fitTextToBox(ctx, sanitizePlainText(el.text || ''), {
      fontFamily: preset.bodyFont,
      fontWeight: 600,
      maxWidth: bw - 48 * unit,
      maxHeight: bh * 0.78,
      maxFontPx: 26 * unit,
      minFontPx: 14 * unit,
    });
    ctx.fillStyle = palette.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(fit.lines[0] || '', bx + 24 * unit, cy);
  } else if (el.kind === 'contact-card') {
    drawRoundedRect(ctx, bx, by, bw, bh, 16 * unit);
    ctx.fillStyle = palette.accent;
    ctx.fill();

    const topFit = fitTextToBox(ctx, sanitizePlainText(el.text || ''), {
      fontFamily: preset.bodyFont,
      fontWeight: 700,
      maxWidth: bw - 44 * unit,
      maxHeight: bh * 0.45,
      maxFontPx: 27 * unit,
      minFontPx: 14 * unit,
    });
    ctx.fillStyle = palette.accentText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(topFit.lines[0] || '', cx, by + bh * 0.35);

    if (el.subtext) {
      const subFit = fitTextToBox(ctx, sanitizePlainText(el.subtext), {
        fontFamily: '"JetBrains Mono", monospace',
        fontWeight: 600,
        maxWidth: bw - 44 * unit,
        maxHeight: bh * 0.36,
        maxFontPx: 22 * unit,
        minFontPx: 12 * unit,
      });
      ctx.fillText(subFit.lines[0] || '', cx, by + bh * 0.69);
    }
  }

  ctx.restore();
}

/**
 * Pure deterministic Canvas 2D frame renderer driven solely by time `t` and
 * serialized JSON project/scene data so preview and export frames match exactly.
 */
export function renderReelFrame(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  t: number;
  project: ReelProject;
  brand: BrandSettings;
  imageMap: Map<string, HTMLImageElement>;
  videoMap?: Map<string, HTMLVideoElement>;
  brandAvatarImage?: HTMLImageElement | null;
  showSafeZones?: boolean;
}): RenderFrameResult {
  const { ctx, width, height, project, brand, imageMap, videoMap, brandAvatarImage, showSafeZones = false } = params;
  const preset = STYLE_PRESETS[project.stylePreset] ?? STYLE_PRESETS['dark-lime'];
  const scenes = compileTimelineScenes(project, brand);
  const totalDurationSec = Math.max(0.1, getEffectiveTotalDuration(project.lines, project.voice));
  const clampedT = Math.max(0, Math.min(totalDurationSec, Number.isFinite(params.t) ? params.t : 0));
  const overflowWarnings: string[] = [];

  if (scenes.length === 0) {
    ctx.fillStyle = preset.bgPrimary;
    ctx.fillRect(0, 0, width, height);
    return { activeSceneIndex: -1, activeSceneId: null, totalDurationSec, overflowWarnings };
  }

  let activeIdx = scenes.length - 1;
  for (let i = 0; i < scenes.length; i += 1) {
    if (clampedT >= scenes[i].outStartSec && clampedT < scenes[i].outEndSec) {
      activeIdx = i;
      break;
    }
  }
  const scene = scenes[activeIdx];
  const localT = Math.max(0, clampedT - scene.outStartSec);
  const progress = clampedT / totalDurationSec;
  const palette = getPaletteForScene(preset, scene.invertSurface);
  const assetMap = new Map(project.assets.map((a) => [a.id, a]));
  const bgAsset = project.assets.find((a) => a.tag === 'background' && a.kind === 'image');
  const bgImage = bgAsset ? imageMap.get(bgAsset.id) : undefined;
  const unit = width / 1080;

  const drawSceneLayer = (
    targetCtx: CanvasRenderingContext2D,
    targetScene: TimelineScene,
    targetIdx: number,
    targetLocalT: number,
    collectWarnings: boolean
  ) => {
    const layerPalette = getPaletteForScene(preset, targetScene.invertSurface);
    targetCtx.save();
    targetCtx.clearRect(0, 0, width, height);

    // Camera rig: slow push-in across entire reel + ~5% punch zoom decaying over 0.5s at cuts
    const zoom =
      computeSlowPushIn(progress) *
      computePunchZoom(targetIdx === 0 && clampedT <= 0.001 ? 0.5 : targetLocalT);
    targetCtx.translate(width / 2, height / 2);
    targetCtx.scale(zoom, zoom);
    targetCtx.translate(-width / 2, -height / 2);

    const bgGrad = targetCtx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, layerPalette.bgA);
    bgGrad.addColorStop(1, layerPalette.bgB);
    targetCtx.fillStyle = bgGrad;
    targetCtx.fillRect(-width * 0.1, -height * 0.1, width * 1.2, height * 1.2);

    const isSignaturePreset = SIGNATURE_MOTION_PRESET_IDS.has(preset.id);
    if (isSignaturePreset) {
      drawPresetBackdrop(
        targetCtx,
        preset.id,
        layerPalette,
        width,
        height,
        targetIdx,
        targetLocalT,
        unit,
        targetScene.invertSurface
      );
    } else if (bgAsset && bgImage && !targetScene.invertSurface && !bgAsset.bundledPack) {
      targetCtx.save();
      targetCtx.globalAlpha = 0.24;
      drawMaskedUserAsset(targetCtx, bgAsset, bgImage, 0, 0, width, height, {
        radius: 0,
        maskFill: '#090A0C',
        fit: 'cover',
      });
      targetCtx.restore();
    }

    // Quiet top brand bar positioned cleanly inside top safe clearance
    targetCtx.save();
    targetCtx.font = `600 ${Math.round(21 * unit)}px "JetBrains Mono", monospace`;
    targetCtx.fillStyle = layerPalette.muted;
    targetCtx.globalAlpha = 0.8;
    targetCtx.textBaseline = 'bottom';
    targetCtx.textAlign = 'left';
    const topBarY =
      project.safeZoneStyle === 'techman-150-400'
        ? height * (150 / 1920 + 0.032)
        : height * (SAFE_TOP_RATIO - 0.04);

    let labelStartX = width * 0.08;
    const showAvatarBadge =
      brandAvatarImage &&
      brandAvatarImage.complete &&
      (brandAvatarImage.naturalWidth || brandAvatarImage.width) > 0 &&
      brand.avatarBadgeMode !== 'off';

    if (showAvatarBadge && brandAvatarImage) {
      const avatarRadius = 31 * unit;
      const ringRadius = avatarRadius + 7 * unit;
      const avatarCx = width * 0.08 + ringRadius;
      const avatarCy = topBarY - avatarRadius * 0.48;
      const ringColor = brand.colors?.lime || layerPalette.accent || '#C6F432';
      const innerStroke = brand.colors?.primaryBlue || '#2F50FF';

      targetCtx.save();
      targetCtx.globalAlpha = 1;
      // Subtle backing disc
      targetCtx.beginPath();
      targetCtx.arc(avatarCx, avatarCy, avatarRadius + 2 * unit, 0, Math.PI * 2);
      targetCtx.fillStyle = brand.colors?.darkNavy || '#0B0C1E';
      targetCtx.fill();

      // Rotating dotted ring around avatar
      targetCtx.save();
      targetCtx.translate(avatarCx, avatarCy);
      targetCtx.rotate(clampedT * 0.45);
      targetCtx.beginPath();
      targetCtx.arc(0, 0, ringRadius, 0, Math.PI * 2);
      targetCtx.strokeStyle = ringColor;
      targetCtx.lineWidth = Math.max(2, 3.6 * unit);
      targetCtx.lineCap = 'round';
      targetCtx.setLineDash([2 * unit, 10 * unit]);
      targetCtx.stroke();
      targetCtx.setLineDash([]);
      targetCtx.restore();

      // Circular cover-cropped photo or cartoon avatar
      targetCtx.save();
      targetCtx.beginPath();
      targetCtx.arc(avatarCx, avatarCy, avatarRadius, 0, Math.PI * 2);
      targetCtx.clip();
      const iw = brandAvatarImage.naturalWidth || brandAvatarImage.width || 1;
      const ih = brandAvatarImage.naturalHeight || brandAvatarImage.height || 1;
      const side = Math.min(iw, ih);
      const sx = (iw - side) / 2;
      const sy = (ih - side) / 2;
      targetCtx.drawImage(
        brandAvatarImage,
        sx,
        sy,
        side,
        side,
        avatarCx - avatarRadius,
        avatarCy - avatarRadius,
        avatarRadius * 2,
        avatarRadius * 2
      );
      targetCtx.restore();

      targetCtx.beginPath();
      targetCtx.arc(avatarCx, avatarCy, avatarRadius, 0, Math.PI * 2);
      targetCtx.strokeStyle = innerStroke;
      targetCtx.lineWidth = Math.max(1.5, 2.2 * unit);
      targetCtx.stroke();
      targetCtx.restore();

      labelStartX = avatarCx + ringRadius + 16 * unit;
    }

    targetCtx.fillText(
      sanitizePlainText(project.brandFooterText || brand.handle),
      labelStartX,
      topBarY
    );
    targetCtx.textAlign = 'right';
    targetCtx.fillText(
      `${String(targetIdx + 1).padStart(2, '0')}/${String(scenes.length).padStart(2, '0')}`,
      width * 0.92,
      topBarY
    );
    targetCtx.restore();

    const warningsSink = collectWarnings ? overflowWarnings : [];
    for (const el of targetScene.elements) {
      drawSceneElement(
        targetCtx,
        el,
        targetScene,
        targetLocalT,
        width,
        height,
        preset,
        layerPalette,
        assetMap,
        imageMap,
        warningsSink,
        videoMap
      );
    }
    targetCtx.restore();
  };

  const transition = project.sceneTransition ?? 'none';
  const transitionDur = transition === 'circle-wipe' ? 0.42 : transition === 'whoosh' ? 0.34 : 0;
  const offscreen =
    activeIdx > 0 && transition !== 'none' && localT < transitionDur
      ? getTransitionCanvas(width, height)
      : null;
  const offCtx = offscreen?.getContext('2d') ?? null;

  if (offscreen && offCtx && activeIdx > 0) {
    const prevScene = scenes[activeIdx - 1];
    const prevLocalT = Math.max(0.5, prevScene.outEndSec - prevScene.outStartSec);
    const u = easeOutCubic(Math.max(0, Math.min(1, localT / transitionDur)));

    drawSceneLayer(offCtx, scene, activeIdx, localT, true);

    if (transition === 'circle-wipe') {
      drawSceneLayer(ctx, prevScene, activeIdx - 1, prevLocalT, false);
      const maxRadius = Math.hypot(width / 2, height / 2) * 1.04;
      const radius = maxRadius * u;
      ctx.save();
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, Math.max(1, radius), 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(offscreen, 0, 0);
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = palette.accent;
      ctx.globalAlpha = (1 - u) * 0.85;
      ctx.lineWidth = Math.max(3, 10 * unit * (1 - u * 0.5));
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, Math.max(1, radius), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else {
      // Directional whoosh slide with fleeting leading motion streak
      ctx.save();
      ctx.translate(-width * 0.18 * u, 0);
      drawSceneLayer(ctx, prevScene, activeIdx - 1, prevLocalT, false);
      ctx.fillStyle = `rgba(0, 0, 0, ${(u * 0.35).toFixed(3)})`;
      ctx.fillRect(0, 0, width * 1.25, height);
      ctx.restore();

      const incomingX = width * (1 - u);
      ctx.save();
      ctx.drawImage(offscreen, incomingX, 0);
      const streakW = width * 0.14 * (1 - u);
      if (streakW > 2) {
        const streak = ctx.createLinearGradient(incomingX - streakW, 0, incomingX + streakW * 0.4, 0);
        streak.addColorStop(0, 'rgba(255,255,255,0)');
        streak.addColorStop(0.6, 'rgba(255,255,255,0.22)');
        streak.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = streak;
        ctx.fillRect(incomingX - streakW, 0, streakW * 1.4, height);
      }
      ctx.restore();
    }
  } else {
    drawSceneLayer(ctx, scene, activeIdx, localT, true);
  }

  // Thin progress bar: flush at very top when requested, else tucked just above caption pill
  if (project.topProgressBar) {
    const topBarH = Math.max(3, 7 * unit);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(0, 0, width, topBarH);
    ctx.fillStyle = palette.accent;
    ctx.fillRect(0, 0, width * progress, topBarH);
  } else {
    const barX = width * 0.08;
    const barW = width * 0.84;
    const barY = height * (CAPTION_Y_RATIO - 0.044);
    ctx.fillStyle = palette.border;
    ctx.fillRect(barX, barY, barW, Math.max(2, 3.5 * unit));
    ctx.fillStyle = palette.accent;
    ctx.fillRect(barX, barY, barW * progress, Math.max(2, 3.5 * unit));
  }

  // Readable Tamil caption dark pill centered at ~72% canvas height (locked from camera zoom)
  const captionText = sanitizePlainText(scene.captionTa).trim();
  if (captionText) {
    const maxPillW = width * 0.86;
    const padX = 34 * unit;
    const padY = 20 * unit;
    const fit = fitTextToBox(ctx, captionText, {
      fontFamily: '"Noto Sans Tamil", "Plus Jakarta Sans", sans-serif',
      fontWeight: 600,
      maxWidth: maxPillW - padX * 2,
      maxHeight: height * 0.105,
      maxFontPx: 32 * unit,
      minFontPx: 19 * unit,
      lineHeightRatio: 1.3,
    });
    if (fit.overflowed) {
      overflowWarnings.push(`Scene ${scene.lineIndex + 1} caption: trimmed to stay inside caption band.`);
    }
    const textW = fit.lines.reduce((max, line) => Math.max(max, ctx.measureText(line).width), 0);
    const pillW = Math.min(maxPillW, textW + padX * 2);
    const pillH = fit.lines.length * fit.lineHeight + padY * 2;
    const pillX = (width - pillW) / 2;
    const pillY = height * CAPTION_Y_RATIO - pillH / 2;

    ctx.save();
    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 20 * unit);
    ctx.fillStyle = preset.captionBg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = Math.max(1, 1.5 * unit);
    ctx.stroke();

    ctx.fillStyle = preset.captionText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const startY = pillY + padY + fit.lineHeight / 2;
    fit.lines.forEach((line, i) => {
      ctx.fillText(line, width / 2, startY + i * fit.lineHeight);
    });
    ctx.restore();
  }

  // Optional persistent brand footer tucked cleanly inside the bottom 400 px clearance line
  if (project.brandFooterText) {
    ctx.save();
    ctx.font = `700 ${Math.round(20 * unit)}px "JetBrains Mono", "Plus Jakarta Sans", monospace`;
    ctx.fillStyle = palette.muted;
    ctx.globalAlpha = 0.85;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(
      sanitizePlainText(project.brandFooterText).toUpperCase(),
      width / 2,
      height * ((1920 - 416) / 1920)
    );
    ctx.restore();
  }

  const frameIndex = Math.floor(clampedT * FPS);
  drawDeterministicGrain(ctx, width, height, frameIndex);
  drawVignette(ctx, width, height);

  if (showSafeZones) {
    drawSafeZoneOverlay(ctx, width, height, project.safeZoneStyle ?? 'standard');
  }

  return {
    activeSceneIndex: activeIdx,
    activeSceneId: scene.id,
    totalDurationSec,
    overflowWarnings,
  };
}

/**
 * Deterministic 1080x1920 cover PNG renderer sharing project palette, headline,
 * brand metadata, and masked/cropped user photo.
 */
export function renderCoverFrame(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  project: ReelProject;
  brand: BrandSettings;
  imageMap: Map<string, HTMLImageElement>;
}) {
  const { ctx, width, height, project, brand, imageMap } = params;
  const preset = STYLE_PRESETS[project.stylePreset] ?? STYLE_PRESETS['dark-lime'];
  const unit = width / 1080;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, preset.bgPrimary);
  grad.addColorStop(1, preset.bgSecondary);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  const assetMap = new Map(project.assets.map((a) => [a.id, a]));
  const coverAssetId =
    project.captionCover.coverAssetId ??
    project.assets.find((a) => a.kind === 'image' && isAssetSelectableForScene(a))?.id ??
    null;
  const coverAsset = coverAssetId ? assetMap.get(coverAssetId) : undefined;
  const coverImage = coverAsset ? imageMap.get(coverAsset.id) : undefined;

  // Keep focal square composition centered for Instagram profile grid crops (1:1 & 3:4 center)
  ctx.fillStyle = preset.accent;
  ctx.fillRect(width * 0.08, height * 0.25, width * 0.18, 8 * unit);

  ctx.font = `600 ${Math.round(24 * unit)}px "JetBrains Mono", monospace`;
  ctx.fillStyle = preset.textMuted;
  ctx.textBaseline = 'bottom';
  ctx.textAlign = 'left';
  ctx.fillText(sanitizePlainText(brand.brandName).toUpperCase(), width * 0.08, height * 0.236);

  const headline = sanitizePlainText(
    project.captionCover.coverHeadline || project.lines[0]?.onScreenText || project.name
  );
  const hasPhoto = Boolean(coverAsset && coverImage && isAssetSelectableForScene(coverAsset));
  const headFit = fitTextToBox(ctx, headline, {
    fontFamily: preset.displayFont,
    fontWeight: 800,
    italic: preset.italicDisplay,
    maxWidth: width * 0.84,
    maxHeight: hasPhoto ? height * 0.2 : height * 0.34,
    maxFontPx: 108 * unit,
    minFontPx: 36 * unit,
    lineHeightRatio: 1.15,
  });

  drawHighlightedLines(ctx, headFit.lines, {
    x: width * 0.08,
    y: height * 0.28,
    w: width * 0.84,
    lineHeight: headFit.lineHeight,
    fontSize: headFit.fontSize,
    align: 'left',
    textColor: preset.textPrimary,
    highlightWord: project.lines[0]?.highlightWord,
    highlightBg: preset.accent,
    highlightText: preset.accentText,
  });

  if (hasPhoto && coverAsset && coverImage) {
    drawMaskedUserAsset(
      ctx,
      coverAsset,
      coverImage,
      width * 0.08,
      height * 0.5,
      width * 0.84,
      height * 0.25,
      {
        radius: 24 * unit,
        maskFill: '#090A0C',
        frameBg: preset.surface,
      }
    );
  }

  const subline = sanitizePlainText(project.captionCover.coverSubline || brand.tagline);
  const subFit = fitTextToBox(ctx, subline, {
    fontFamily: preset.bodyFont,
    fontWeight: 500,
    maxWidth: width * 0.84,
    maxHeight: height * 0.08,
    maxFontPx: 38 * unit,
    minFontPx: 20 * unit,
  });
  ctx.fillStyle = preset.textMuted;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(subFit.lines[0] || '', width * 0.08, height * (hasPhoto ? 0.775 : 0.66));

  ctx.font = `600 ${Math.round(24 * unit)}px "JetBrains Mono", monospace`;
  ctx.fillStyle = preset.textPrimary;
  ctx.textBaseline = 'bottom';
  ctx.fillText(
    sanitizePlainText(`${brand.handle}  ·  ${brand.website}`),
    width * 0.08,
    height * 0.86
  );

  drawDeterministicGrain(ctx, width, height, 3);
  drawVignette(ctx, width, height);
}

/**
 * Deterministic 1080x1350 Instagram picture PNG renderer built from the same
 * project scenes, brand defaults, and verified user assets.
 */
export function renderInstagramPostFrame(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  project: ReelProject;
  brand: BrandSettings;
  imageMap: Map<string, HTMLImageElement>;
}) {
  const { ctx, width, height, project, brand, imageMap } = params;
  const preset = STYLE_PRESETS[project.stylePreset] ?? STYLE_PRESETS['dark-lime'];
  const unit = width / 1080;

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, preset.bgPrimary);
  grad.addColorStop(1, preset.bgSecondary);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.font = `600 ${Math.round(22 * unit)}px "JetBrains Mono", monospace`;
  ctx.fillStyle = preset.textMuted;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText(sanitizePlainText(brand.brandName).toUpperCase(), 76 * unit, 72 * unit);
  ctx.textAlign = 'right';
  ctx.fillText(sanitizePlainText(brand.tagline), width - 76 * unit, 72 * unit);

  ctx.fillStyle = preset.accent;
  ctx.fillRect(76 * unit, 122 * unit, 160 * unit, 7 * unit);

  const headline = sanitizePlainText(
    project.captionCover.coverHeadline || project.lines[0]?.onScreenText || project.name
  );
  const headFit = fitTextToBox(ctx, headline, {
    fontFamily: preset.displayFont,
    fontWeight: 800,
    italic: preset.italicDisplay,
    maxWidth: width - 152 * unit,
    maxHeight: 280 * unit,
    maxFontPx: 84 * unit,
    minFontPx: 32 * unit,
    lineHeightRatio: 1.18,
  });
  drawHighlightedLines(ctx, headFit.lines, {
    x: 76 * unit,
    y: 162 * unit,
    w: width - 152 * unit,
    lineHeight: headFit.lineHeight,
    fontSize: headFit.fontSize,
    align: 'left',
    textColor: preset.textPrimary,
    highlightWord: project.lines[0]?.highlightWord,
    highlightBg: preset.accent,
    highlightText: preset.accentText,
  });

  const assetMap = new Map(project.assets.map((a) => [a.id, a]));
  const usableAsset =
    (project.captionCover.coverAssetId && assetMap.get(project.captionCover.coverAssetId)) ||
    project.assets.find((a) => a.kind === 'image' && isAssetSelectableForScene(a));
  const usableImg =
    usableAsset && isAssetSelectableForScene(usableAsset) ? imageMap.get(usableAsset.id) : undefined;

  if (usableAsset && usableImg) {
    drawMaskedUserAsset(ctx, usableAsset, usableImg, 76 * unit, 476 * unit, width - 152 * unit, 410 * unit, {
      radius: 22 * unit,
      maskFill: '#090A0C',
      frameBg: preset.surface,
    });
  } else {
    const summaryPoints = project.lines
      .slice(1, 4)
      .map((l) => sanitizePlainText(l.onScreenText))
      .filter(Boolean);
    const startY = 492 * unit;
    const rowH = 128 * unit;
    const gap = 22 * unit;
    summaryPoints.forEach((pt, idx) => {
      const y = startY + idx * (rowH + gap);
      drawRoundedRect(ctx, 76 * unit, y, width - 152 * unit, rowH, 18 * unit);
      ctx.fillStyle = preset.surface;
      ctx.fill();
      ctx.strokeStyle = preset.surfaceBorder;
      ctx.lineWidth = 2 * unit;
      ctx.stroke();

      ctx.font = `700 ${Math.round(28 * unit)}px "JetBrains Mono", monospace`;
      ctx.fillStyle = preset.accent;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(`0${idx + 1}`, 108 * unit, y + rowH / 2);

      const ptFit = fitTextToBox(ctx, pt, {
        fontFamily: preset.bodyFont,
        fontWeight: 600,
        maxWidth: width - 292 * unit,
        maxHeight: rowH - 28 * unit,
        maxFontPx: 32 * unit,
        minFontPx: 18 * unit,
      });
      ctx.fillStyle = preset.textPrimary;
      ctx.fillText(ptFit.lines[0] || '', 186 * unit, y + rowH / 2);
    });
  }

  // Footer strip with CTA keyword + brand handle/website
  const footY = height - 210 * unit;
  ctx.fillStyle = preset.surfaceBorder;
  ctx.fillRect(76 * unit, footY, width - 152 * unit, 2 * unit);

  ctx.font = `700 ${Math.round(30 * unit)}px ${preset.bodyFont}`;
  ctx.fillStyle = preset.accent;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText(
    sanitizePlainText(`Comment "${project.ctaKeyword}"`),
    76 * unit,
    footY + 38 * unit
  );

  ctx.font = `500 ${Math.round(24 * unit)}px "JetBrains Mono", monospace`;
  ctx.fillStyle = preset.textMuted;
  ctx.fillText(
    sanitizePlainText([brand.handle, brand.website, brand.contactNumber].filter(Boolean).join('  ·  ')),
    76 * unit,
    footY + 96 * unit
  );

  drawDeterministicGrain(ctx, width, height, 7);
  drawVignette(ctx, width, height);
}
