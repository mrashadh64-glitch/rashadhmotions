import type { GraphicDocument, GraphicLayer } from './types';

function loadImageElement(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!url) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapTextLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const paragraphs = text.split('\n');
  const result: string[] = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      result.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        result.push(current);
        current = words[i];
      }
    }
    result.push(current);
  }
  return result;
}

function buildFilterString(layer: GraphicLayer): string {
  const f = layer.filters;
  if (!f) return 'none';
  const parts: string[] = [];
  if (f.brightness !== 100) parts.push(`brightness(${f.brightness}%)`);
  if (f.contrast !== 100) parts.push(`contrast(${f.contrast}%)`);
  if (f.saturate !== 100) parts.push(`saturate(${f.saturate}%)`);
  if (f.blur > 0) parts.push(`blur(${f.blur}px)`);
  if (f.grayscale > 0) parts.push(`grayscale(${f.grayscale}%)`);
  if (f.hueRotate !== 0) parts.push(`hue-rotate(${f.hueRotate}deg)`);
  return parts.length > 0 ? parts.join(' ') : 'none';
}

function applyBackgroundRemovalToCanvas(
  img: HTMLImageElement,
  bgRemoval: NonNullable<GraphicLayer['bgRemoval']>
): HTMLCanvasElement | HTMLImageElement {
  if (!bgRemoval.enabled || img.width <= 0 || img.height <= 0) return img;
  try {
    const maxDim = 900;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const octx = off.getContext('2d', { willReadFrequently: true });
    if (!octx) return img;
    octx.drawImage(img, 0, 0, w, h);
    const imgData = octx.getImageData(0, 0, w, h);
    const data = imgData.data;

    let keyR = 255;
    let keyG = 255;
    let keyB = 255;
    if (bgRemoval.targetColor === 'black') {
      keyR = 0;
      keyG = 0;
      keyB = 0;
    } else if (bgRemoval.targetColor === 'auto') {
      // Sample top-left & top-right corner average
      const trIdx = (w - 1) * 4;
      keyR = Math.round((data[0] + data[trIdx]) / 2);
      keyG = Math.round((data[1] + data[trIdx + 1]) / 2);
      keyB = Math.round((data[2] + data[trIdx + 2]) / 2);
    }

    const threshold = Math.max(10, Math.min(180, bgRemoval.tolerance * 2.4));
    const feather = threshold * 0.25;

    for (let i = 0; i < data.length; i += 4) {
      const dr = data[i] - keyR;
      const dg = data[i + 1] - keyG;
      const db = data[i + 2] - keyB;
      const dist = Math.sqrt(dr * dr + dg * dg + db * db);
      if (dist <= threshold) {
        if (dist > threshold - feather) {
          const alphaFactor = (dist - (threshold - feather)) / Math.max(1, feather);
          data[i + 3] = Math.round(data[i + 3] * alphaFactor);
        } else {
          data[i + 3] = 0;
        }
      }
    }

    octx.putImageData(imgData, 0, 0);
    return off;
  } catch {
    return img;
  }
}

export async function renderGraphicDocumentToCanvas(
  doc: GraphicDocument,
  targetCanvas?: HTMLCanvasElement,
  selectedLayerId?: string | null,
  showGrid = false,
  options?: { showSnapGuides?: boolean; addWatermark?: boolean }
): Promise<HTMLCanvasElement> {
  const canvas = targetCanvas ?? document.createElement('canvas');
  canvas.width = Math.max(100, Math.round(doc.width));
  canvas.height = Math.max(100, Math.round(doc.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Background fill
  if (doc.backgroundType === 'gradient') {
    const rad = ((doc.gradientAngle || 135) * Math.PI) / 180;
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const len = Math.max(canvas.width, canvas.height) * 0.7;
    const grad = ctx.createLinearGradient(
      cx - Math.cos(rad) * len,
      cy - Math.sin(rad) * len,
      cx + Math.cos(rad) * len,
      cy + Math.sin(rad) * len
    );
    grad.addColorStop(0, doc.backgroundColor || '#0A0B12');
    grad.addColorStop(1, doc.gradientEndColor || '#1E112A');
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = doc.backgroundColor || '#0A0B12';
  }
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Preload image layers & optionally run chroma/corner background removal
  const imageCache = new Map<string, HTMLCanvasElement | HTMLImageElement | null>();
  await Promise.all(
    doc.layers
      .filter((l) => !l.hidden && l.type === 'image' && l.imageUrl)
      .map(async (l) => {
        if (!imageCache.has(l.id)) {
          const loaded = await loadImageElement(l.imageUrl || '');
          if (loaded && l.bgRemoval?.enabled) {
            imageCache.set(l.id, applyBackgroundRemovalToCanvas(loaded, l.bgRemoval));
          } else {
            imageCache.set(l.id, loaded);
          }
        }
      })
  );

  // Draw layers back-to-front
  for (const layer of doc.layers) {
    if (layer.hidden) continue;
    drawLayer(ctx, layer, imageCache.get(layer.id) ?? null);
  }

  // Optional editor grid
  if (showGrid) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.09)';
    ctx.lineWidth = Math.max(1, canvas.width / 800);
    const cols = 6;
    const rows = 6;
    for (let i = 1; i < cols; i += 1) {
      const gx = (canvas.width / cols) * i;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, canvas.height);
      ctx.stroke();
    }
    for (let j = 1; j < rows; j += 1) {
      const gy = (canvas.height / rows) * j;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(canvas.width, gy);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Optional center snapping guides
  if (options?.showSnapGuides) {
    ctx.save();
    ctx.strokeStyle = 'rgba(239, 35, 60, 0.45)';
    ctx.lineWidth = Math.max(1, canvas.width / 700);
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(canvas.width / 2, 0);
    ctx.lineTo(canvas.width / 2, canvas.height);
    ctx.moveTo(0, canvas.height / 2);
    ctx.lineTo(canvas.width, canvas.height / 2);
    ctx.stroke();
    ctx.restore();
  }

  // Optional Free-tier subtle corner watermark on export
  if (options?.addWatermark) {
    ctx.save();
    const pad = Math.max(16, Math.round(canvas.width * 0.025));
    const fontSize = Math.max(14, Math.round(canvas.width * 0.02));
    ctx.font = `700 ${fontSize}px Poppins, sans-serif`;
    ctx.fillStyle = 'rgba(7, 7, 10, 0.55)';
    const label = 'TECHMAN PRO STUDIO · FREE';
    const textW = ctx.measureText(label).width;
    drawRoundedRectPath(
      ctx,
      canvas.width - textW - pad * 2,
      canvas.height - fontSize - pad * 1.7,
      textW + pad * 1.2,
      fontSize + pad * 0.9,
      8
    );
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(label, canvas.width - pad * 1.3, canvas.height - pad * 1.1);
    ctx.restore();
  }

  // Selection outline (editor preview only; omitted during export)
  if (selectedLayerId) {
    const sel = doc.layers.find((l) => l.id === selectedLayerId && !l.hidden);
    if (sel) {
      ctx.save();
      const cx = sel.x + sel.width / 2;
      const cy = sel.y + sel.height / 2;
      ctx.translate(cx, cy);
      ctx.rotate(((sel.rotation || 0) * Math.PI) / 180);
      ctx.strokeStyle = sel.locked ? '#F59E0B' : '#38BDF8';
      ctx.lineWidth = Math.max(2, canvas.width / 420);
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(-sel.width / 2, -sel.height / 2, sel.width, sel.height);
      ctx.restore();
    }
  }

  return canvas;
}

function applyMaskPath(
  ctx: CanvasRenderingContext2D,
  layer: GraphicLayer,
  hw: number,
  hh: number
) {
  if (layer.maskShape === 'circle') {
    ctx.beginPath();
    ctx.ellipse(0, 0, Math.abs(hw), Math.abs(hh), 0, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
  } else if (layer.maskShape === 'inset') {
    const inset = Math.min(layer.width, layer.height) * 0.08;
    drawRoundedRectPath(ctx, -hw + inset, -hh + inset, layer.width - inset * 2, layer.height - inset * 2, 18);
    ctx.clip();
  } else {
    const radius = layer.maskShape === 'rounded' ? Math.max(28, layer.borderRadius ?? 28) : (layer.borderRadius ?? 0);
    drawRoundedRectPath(ctx, -hw, -hh, layer.width, layer.height, radius);
    ctx.clip();
  }
}

function drawLayer(
  ctx: CanvasRenderingContext2D,
  layer: GraphicLayer,
  loadedImage: HTMLCanvasElement | HTMLImageElement | null
) {
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity ?? 1));
  if (layer.blendMode && layer.blendMode !== 'source-over') {
    ctx.globalCompositeOperation = layer.blendMode;
  }
  const filterStr = buildFilterString(layer);
  if (filterStr !== 'none' && 'filter' in ctx) {
    ctx.filter = filterStr;
  }

  const cx = layer.x + layer.width / 2;
  const cy = layer.y + layer.height / 2;
  ctx.translate(cx, cy);
  ctx.rotate(((layer.rotation || 0) * Math.PI) / 180);

  const hw = layer.width / 2;
  const hh = layer.height / 2;

  if (layer.type === 'shape') {
    const radius =
      layer.shapeType === 'pill'
        ? Math.min(layer.width, layer.height) / 2
        : layer.shapeType === 'rectangle' || layer.shapeType === 'line'
          ? 0
          : layer.borderRadius ?? 16;

    if (layer.shapeType === 'circle' || layer.maskShape === 'circle') {
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.abs(hw), Math.abs(hh), 0, 0, Math.PI * 2);
      ctx.closePath();
    } else {
      drawRoundedRectPath(ctx, -hw, -hh, layer.width, layer.height, radius);
    }

    if (layer.backgroundColor && layer.backgroundColor !== 'transparent') {
      ctx.fillStyle = layer.backgroundColor;
      ctx.fill();
    }
    if (layer.borderWidth && layer.borderWidth > 0 && layer.borderColor) {
      ctx.strokeStyle = layer.borderColor;
      ctx.lineWidth = layer.borderWidth;
      ctx.stroke();
    }
  } else if (layer.type === 'image') {
    applyMaskPath(ctx, layer, hw, hh);
    if (loadedImage && loadedImage.width > 0 && loadedImage.height > 0) {
      const imgAspect = loadedImage.width / loadedImage.height;
      const boxAspect = layer.width / Math.max(1, layer.height);
      const cropZoom = Math.max(0.8, Math.min(2.5, layer.crop?.zoom ?? 1));
      const cropOffX = ((layer.crop?.offsetX ?? 0) / 100) * layer.width * 0.5;
      const cropOffY = ((layer.crop?.offsetY ?? 0) / 100) * layer.height * 0.5;
      let drawW = layer.width;
      let drawH = layer.height;
      if (imgAspect > boxAspect) {
        drawW = layer.height * imgAspect;
      } else {
        drawH = layer.width / imgAspect;
      }
      drawW *= cropZoom;
      drawH *= cropZoom;
      ctx.drawImage(loadedImage, -drawW / 2 + cropOffX, -drawH / 2 + cropOffY, drawW, drawH);
    } else {
      ctx.fillStyle = '#1B1D2B';
      ctx.fillRect(-hw, -hh, layer.width, layer.height);
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 2;
      ctx.strokeRect(-hw + 2, -hh + 2, layer.width - 4, layer.height - 4);
      ctx.fillStyle = '#94A3B8';
      ctx.font = `600 ${Math.max(16, Math.round(layer.height * 0.09))}px Poppins, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(layer.name || 'Image Slot', 0, 0);
    }
  } else if (layer.type === 'text') {
    if (layer.backgroundColor && layer.backgroundColor !== 'transparent') {
      drawRoundedRectPath(
        ctx,
        -hw,
        -hh,
        layer.width,
        layer.height,
        layer.borderRadius ?? 10
      );
      ctx.fillStyle = layer.backgroundColor;
      ctx.fill();
    }
    const fontSize = Math.max(10, layer.fontSize || 36);
    const weight = layer.fontWeight === '800' ? '800' : layer.fontWeight === 'bold' ? '700' : '400';
    const family = layer.fontFamily || 'Poppins';
    ctx.font = `${weight} ${fontSize}px "${family}", "Hind Madurai", "Noto Sans Tamil", sans-serif`;
    ctx.fillStyle = layer.color || '#FFFFFF';
    ctx.textBaseline = 'top';
    const align = layer.textAlign || 'left';
    ctx.textAlign = align;

    const lines = wrapTextLines(ctx, layer.text || '', Math.max(40, layer.width - 12));
    const lineHeight = fontSize * 1.18;
    const anchorX = align === 'center' ? 0 : align === 'right' ? hw - 6 : -hw + 6;
    let cursorY = -hh + 6;
    for (const line of lines) {
      if (cursorY > hh) break;
      ctx.fillText(line, anchorX, cursorY);
      cursorY += lineHeight;
    }
  }

  ctx.restore();
}

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildGraphicSvgXml(doc: GraphicDocument, addWatermark = false): string {
  const w = Math.max(100, Math.round(doc.width));
  const h = Math.max(100, Math.round(doc.height));
  const defs: string[] = [];
  const body: string[] = [];

  if (doc.backgroundType === 'gradient') {
    const angle = ((doc.gradientAngle || 135) * Math.PI) / 180;
    const x1 = (50 - Math.cos(angle) * 50).toFixed(1);
    const y1 = (50 - Math.sin(angle) * 50).toFixed(1);
    const x2 = (50 + Math.cos(angle) * 50).toFixed(1);
    const y2 = (50 + Math.sin(angle) * 50).toFixed(1);
    defs.push(
      `<linearGradient id="bg-grad" x1="${x1}%" y1="${y1}%" x2="${x2}%" y2="${y2}%">` +
        `<stop offset="0%" stop-color="${escapeXml(doc.backgroundColor || '#0A0B12')}" />` +
        `<stop offset="100%" stop-color="${escapeXml(doc.gradientEndColor || '#1E112A')}" />` +
        `</linearGradient>`
    );
    body.push(`<rect x="0" y="0" width="${w}" height="${h}" fill="url(#bg-grad)" />`);
  } else {
    body.push(
      `<rect x="0" y="0" width="${w}" height="${h}" fill="${escapeXml(doc.backgroundColor || '#0A0B12')}" />`
    );
  }

  for (const layer of doc.layers) {
    if (layer.hidden) continue;
    const cx = layer.x + layer.width / 2;
    const cy = layer.y + layer.height / 2;
    const transform = layer.rotation
      ? ` transform="rotate(${layer.rotation} ${cx.toFixed(1)} ${cy.toFixed(1)})"`
      : '';
    const opacity = ` opacity="${Math.max(0, Math.min(1, layer.opacity ?? 1))}"`;

    if (layer.type === 'shape') {
      const fill = layer.backgroundColor && layer.backgroundColor !== 'transparent' ? layer.backgroundColor : 'none';
      const stroke = layer.borderWidth && layer.borderWidth > 0 && layer.borderColor
        ? ` stroke="${escapeXml(layer.borderColor)}" stroke-width="${layer.borderWidth}"`
        : '';
      if (layer.shapeType === 'circle' || layer.maskShape === 'circle') {
        body.push(
          `<ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${(layer.width / 2).toFixed(1)}" ry="${(layer.height / 2).toFixed(1)}" fill="${escapeXml(fill)}"${stroke}${opacity}${transform} />`
        );
      } else {
        const rx =
          layer.shapeType === 'pill'
            ? Math.min(layer.width, layer.height) / 2
            : layer.shapeType === 'rectangle' || layer.shapeType === 'line'
              ? 0
              : layer.borderRadius ?? 16;
        body.push(
          `<rect x="${layer.x}" y="${layer.y}" width="${layer.width}" height="${layer.height}" rx="${rx}" fill="${escapeXml(fill)}"${stroke}${opacity}${transform} />`
        );
      }
    } else if (layer.type === 'image' && layer.imageUrl) {
      body.push(
        `<image href="${escapeXml(layer.imageUrl)}" x="${layer.x}" y="${layer.y}" width="${layer.width}" height="${layer.height}" preserveAspectRatio="xMidYMid slice"${opacity}${transform} />`
      );
    } else if (layer.type === 'text') {
      const fontSize = Math.max(10, layer.fontSize || 36);
      const weight = layer.fontWeight === '800' ? '800' : layer.fontWeight === 'bold' ? '700' : '400';
      const family = layer.fontFamily || 'Poppins';
      const align = layer.textAlign || 'left';
      const anchorAttr = align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start';
      const textX =
        align === 'center'
          ? layer.x + layer.width / 2
          : align === 'right'
            ? layer.x + layer.width - 6
            : layer.x + 6;
      const lines = (layer.text || '').split('\n');
      const lineHeight = fontSize * 1.18;
      const tspans = lines
        .map(
          (line, idx) =>
            `<tspan x="${textX}" y="${Math.round(layer.y + fontSize + idx * lineHeight)}">${escapeXml(line)}</tspan>`
        )
        .join('');
      body.push(
        `<text font-family="${escapeXml(family)}, sans-serif" font-size="${fontSize}" font-weight="${weight}" text-anchor="${anchorAttr}" fill="${escapeXml(layer.color || '#FFFFFF')}"${opacity}${transform}>${tspans}</text>`
      );
    }
  }

  if (addWatermark) {
    body.push(
      `<text x="${w - 24}" y="${h - 24}" text-anchor="end" font-family="Poppins, sans-serif" font-size="${Math.max(14, Math.round(w * 0.02))}" font-weight="700" fill="rgba(255,255,255,0.75)">TECHMAN PRO STUDIO · FREE</text>`
    );
  }

  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n  <defs>${defs.join('')}</defs>\n  ${body.join('\n  ')}\n</svg>`;
}

export async function exportGraphicDocument(
  doc: GraphicDocument,
  format: 'png' | 'jpg' | 'pdf' | 'svg',
  options?: { addWatermark?: boolean }
): Promise<{ blob: Blob; filename: string; mimeType: string }> {
  const safeBase =
    doc.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'techman-design';

  if (format === 'svg') {
    const svgText = buildGraphicSvgXml(doc, Boolean(options?.addWatermark));
    const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
    return { blob, filename: `${safeBase}.svg`, mimeType: 'image/svg+xml' };
  }

  const canvas = await renderGraphicDocumentToCanvas(doc, undefined, null, false, {
    addWatermark: options?.addWatermark,
  });

  if (format === 'png') {
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png')
    );
    return { blob, filename: `${safeBase}.png`, mimeType: 'image/png' };
  }

  if (format === 'jpg') {
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('JPG export failed'))),
        'image/jpeg',
        0.94
      )
    );
    return { blob, filename: `${safeBase}.jpg`, mimeType: 'image/jpeg' };
  }

  // Real PDF 1.4 wrapping rendered JPEG stream at exact design dimensions (1px = 0.75pt @ 96dpi)
  const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.94);
  const base64Part = jpegDataUrl.split(',')[1] || '';
  const binaryString = atob(base64Part);
  const jpegBytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i += 1) {
    jpegBytes[i] = binaryString.charCodeAt(i);
  }

  const pageWidthPt = Math.max(100, Math.round(canvas.width * 0.75));
  const pageHeightPt = Math.max(100, Math.round(canvas.height * 0.75));
  const contentStream = `q\n${pageWidthPt} 0 0 ${pageHeightPt} 0 0 cm\n/Im0 Do\nQ\n`;

  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let cursor = 0;

  const pushStr = (s: string) => {
    const b = enc.encode(s);
    chunks.push(b);
    cursor += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    cursor += b.length;
  };

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  offsets.push(cursor);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  offsets.push(cursor);
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  offsets.push(cursor);
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidthPt} ${pageHeightPt}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  offsets.push(cursor);
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  offsets.push(cursor);
  pushStr(
    `5 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`
  );

  const xrefOffset = cursor;
  pushStr(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`);
  for (const off of offsets) {
    pushStr(`${String(off).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(
    `trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
  );

  const pdfBlob = new Blob(chunks as BlobPart[], { type: 'application/pdf' });
  return { blob: pdfBlob, filename: `${safeBase}.pdf`, mimeType: 'application/pdf' };
}
