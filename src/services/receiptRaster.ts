import {
  normalizeReceiptFont,
  normalizeReceiptFontSize,
  normalizeReceiptTemplate,
  translations,
  type Language,
  type ReceiptFontSize,
  type ReceiptFontStyle,
  type ReceiptTemplateId,
  type WarehouseSale,
  type WarehouseSettings,
} from '../types/warehouse';
import {
  buildReceiptViewData,
  getReceiptFontSizeScale,
} from './receiptTemplates';
import {ensureReceiptFontLoaded, getReceiptFontConfig} from './receiptFonts';

// Standard 58mm thermal printable width at 203 DPI (48mm = 384 dots = 48 bytes/row)
const PRINT_WIDTH_PX = 384;
const PADDING_X = 8;
const CONTENT_WIDTH_PX = PRINT_WIDTH_PX - PADDING_X * 2;
const PAPER_CLEAR_FEED_LINES = 3;
const MAX_RASTER_BAND_ROWS = 64;

const ESC = 0x1b;
const GS = 0x1d;

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const clean = text.trim();
  if (!clean) return [''];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  const splitLongWord = (word: string): string[] => {
    const parts: string[] = [];
    let chunk = '';
    for (const ch of word) {
      const candidate = chunk + ch;
      if (chunk && ctx.measureText(candidate).width > maxWidth) {
        parts.push(chunk);
        chunk = ch;
      } else {
        chunk = candidate;
      }
    }
    if (chunk) parts.push(chunk);
    return parts;
  };

  for (const word of words) {
    if (ctx.measureText(word).width > maxWidth) {
      if (current) {
        lines.push(current);
        current = '';
      }
      const chunks = splitLongWord(word);
      for (let i = 0; i < chunks.length; i++) {
        if (i === chunks.length - 1) {
          current = chunks[i];
        } else {
          lines.push(chunks[i]);
        }
      }
      continue;
    }

    const candidate = current ? `${current} ${word}` : word;
    if (!current || ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }

  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

interface DrawOp {
  height: number;
  draw: (ctx: CanvasRenderingContext2D, topY: number) => void;
}

function buildReceiptOps(
  measureCtx: CanvasRenderingContext2D,
  sale: WarehouseSale,
  settings: WarehouseSettings,
  lang: Language,
  isReprint: boolean,
  templateId: ReceiptTemplateId,
  fontSize: ReceiptFontSize,
  fontStyle: ReceiptFontStyle,
): DrawOp[] {
  const t = translations[lang] || translations.pt;
  const fontCfg = getReceiptFontConfig(fontStyle);
  const meta = {
    canvasFamily: fontCfg.canvasFamily,
    boldWeight: fontCfg.brandWeight,
    mediumWeight: fontCfg.bodyWeight,
    regularWeight: fontCfg.subWeight,
  };
  const scale = getReceiptFontSizeScale(fontSize) * fontCfg.baseScale;
  const data = buildReceiptViewData(sale, settings, lang, isReprint);

  const fontStr = (weight: number, px: number) =>
    `${weight} ${Math.max(11, Math.round(px))}px ${meta.canvasFamily}`;
  const sz = (base: number) => Math.max(11, Math.round(base * scale));

  const ops: DrawOp[] = [];
  const leftX = PADDING_X;
  const rightX = PRINT_WIDTH_PX - PADDING_X;
  const centerX = PRINT_WIDTH_PX / 2;

  const pushGap = (px: number) => {
    ops.push({height: Math.max(1, Math.round(px)), draw: () => {}});
  };

  const pushLine = (
    text: string,
    opts: {
      px: number;
      weight?: number;
      align?: 'left' | 'center' | 'right';
      lineH?: number;
      maxWidth?: number;
      x?: number;
    },
  ) => {
    const weight = opts.weight ?? meta.regularWeight;
    const f = fontStr(weight, opts.px);
    measureCtx.font = f;
    const lines = wrapCanvasText(measureCtx, text, opts.maxWidth ?? CONTENT_WIDTH_PX);
    const lh = opts.lineH ?? Math.round(opts.px * 1.28);
    const align = opts.align ?? 'left';
    const anchorX = opts.x ?? (align === 'center' ? centerX : align === 'right' ? rightX : leftX);
    ops.push({
      height: lines.length * lh,
      draw: (ctx, topY) => {
        ctx.fillStyle = '#000000';
        ctx.font = f;
        ctx.textAlign = align;
        ctx.textBaseline = 'top';
        lines.forEach((ln, idx) => {
          ctx.fillText(ln, anchorX, topY + idx * lh);
        });
      },
    });
  };

  const pushPair = (
    leftText: string,
    rightText: string,
    opts: {
      px: number;
      leftWeight?: number;
      rightWeight?: number;
      lineH?: number;
    },
  ) => {
    const lWeight = opts.leftWeight ?? meta.regularWeight;
    const rWeight = opts.rightWeight ?? lWeight;
    const lf = fontStr(lWeight, opts.px);
    const rf = fontStr(rWeight, opts.px);
    const lh = opts.lineH ?? Math.round(opts.px * 1.28);
    measureCtx.font = rf;
    const rw = Math.ceil(measureCtx.measureText(rightText).width);
    const leftMaxW = Math.max(80, CONTENT_WIDTH_PX - rw - 10);
    measureCtx.font = lf;
    const leftLines = wrapCanvasText(measureCtx, leftText, leftMaxW);

    ops.push({
      height: leftLines.length * lh,
      draw: (ctx, topY) => {
        ctx.fillStyle = '#000000';
        ctx.textBaseline = 'top';
        ctx.font = lf;
        ctx.textAlign = 'left';
        leftLines.forEach((ln, idx) => {
          ctx.fillText(ln, leftX, topY + idx * lh);
        });
        ctx.font = rf;
        ctx.textAlign = 'right';
        ctx.fillText(rightText, rightX, topY);
      },
    });
  };

  const pushDivider = (kind: 'dashed' | 'solid' | 'double' | 'dotted', padY = 6) => {
    const totalH = padY * 2 + (kind === 'double' ? 6 : 2);
    ops.push({
      height: totalH,
      draw: (ctx, topY) => {
        const y = topY + padY + 1;
        ctx.save();
        ctx.strokeStyle = '#000000';
        if (kind === 'dashed') {
          ctx.lineWidth = 2;
          ctx.setLineDash([7, 5]);
          ctx.beginPath();
          ctx.moveTo(leftX, y);
          ctx.lineTo(rightX, y);
          ctx.stroke();
        } else if (kind === 'dotted') {
          ctx.lineWidth = 2;
          ctx.setLineDash([3, 4]);
          ctx.beginPath();
          ctx.moveTo(leftX, y);
          ctx.lineTo(rightX, y);
          ctx.stroke();
        } else if (kind === 'double') {
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(leftX, y);
          ctx.lineTo(rightX, y);
          ctx.moveTo(leftX, y + 5);
          ctx.lineTo(rightX, y + 5);
          ctx.stroke();
        } else {
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(leftX, y);
          ctx.lineTo(rightX, y);
          ctx.stroke();
        }
        ctx.restore();
      },
    });
  };

  const pushLabeledDash = (label: string, px: number) => {
    const f = fontStr(meta.regularWeight, px);
    const totalH = Math.round(px * 1.4) + 6;
    ops.push({
      height: totalH,
      draw: (ctx, topY) => {
        ctx.save();
        ctx.font = f;
        ctx.fillStyle = '#000000';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const midY = topY + totalH / 2;
        const textW = Math.ceil(ctx.measureText(label).width);
        const gapHalf = textW / 2 + 8;

        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        if (centerX - gapHalf > leftX) {
          ctx.beginPath();
          ctx.moveTo(leftX, midY);
          ctx.lineTo(centerX - gapHalf, midY);
          ctx.stroke();
        }
        if (centerX + gapHalf < rightX) {
          ctx.beginPath();
          ctx.moveTo(centerX + gapHalf, midY);
          ctx.lineTo(rightX, midY);
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.fillText(label, centerX, midY);
        ctx.restore();
      },
    });
  };

  const pushStatusIfNeeded = (px: number) => {
    if (data.isVoided) {
      pushGap(4);
      pushLine(`*** ${t.voidedReceiptBanner} ***`, {
        px,
        weight: meta.boldWeight,
        align: 'center',
      });
      if (data.voidReason) {
        pushLine(`${t.reasonLabel}: ${data.voidReason}`, {
          px: Math.max(12, px - 2),
          weight: meta.regularWeight,
          align: 'center',
        });
      }
      pushGap(4);
    } else if (data.isReprint) {
      pushGap(3);
      pushLine(t.reprintNotice, {
        px: Math.max(12, px - 1),
        weight: meta.boldWeight,
        align: 'center',
      });
      pushGap(3);
    }
  };

  const pushColumnItemRow = (
    col1: string,
    col1Width: number,
    col2: string,
    col3: string,
    col3Width: number,
    px: number,
    weights: {c1: number; c2: number; c3: number},
  ) => {
    const f1 = fontStr(weights.c1, px);
    const f2 = fontStr(weights.c2, px);
    const f3 = fontStr(weights.c3, px);
    const lh = Math.round(px * 1.28);
    const col2X = leftX + col1Width + 6;
    const col2MaxW = Math.max(80, CONTENT_WIDTH_PX - col1Width - col3Width - 12);
    measureCtx.font = f2;
    const nameLines = wrapCanvasText(measureCtx, col2, col2MaxW);

    ops.push({
      height: nameLines.length * lh,
      draw: (ctx, topY) => {
        ctx.fillStyle = '#000000';
        ctx.textBaseline = 'top';
        ctx.font = f1;
        ctx.textAlign = 'left';
        ctx.fillText(col1, leftX, topY);
        ctx.font = f2;
        ctx.textAlign = 'left';
        nameLines.forEach((ln, idx) => {
          ctx.fillText(ln, col2X, topY + idx * lh);
        });
        ctx.font = f3;
        ctx.textAlign = 'right';
        ctx.fillText(col3, rightX, topY);
      },
    });
  };

  pushGap(4);

  // =========================================================================
  // 1. CAFÉ
  // =========================================================================
  if (templateId === 'cafe') {
    pushLine(data.warehouseName, {px: sz(22), weight: meta.boldWeight, align: 'center'});
    if (data.address) {
      pushLine(data.address, {px: sz(16), align: 'center'});
    }
    if (data.phone) {
      pushLine(`${t.phoneLabel}: ${data.phone}`, {px: sz(16), align: 'center'});
    }
    pushGap(6);
    pushPair(data.operator, data.register, {px: sz(15)});
    pushDivider('dashed', 5);
    pushLine(`${t.receiptNoShort} ${data.receiptNum}`, {
      px: sz(17),
      weight: meta.boldWeight,
      align: 'center',
    });
    pushLine(data.dateTimeStr, {px: sz(16), align: 'center'});
    pushStatusIfNeeded(sz(15));
    pushDivider('dashed', 5);

    const qtyW = Math.ceil(sz(38));
    for (const item of sale.items) {
      pushColumnItemRow(
        String(item.quantity),
        qtyW,
        item.name,
        '',
        0,
        sz(19),
        {c1: meta.boldWeight, c2: meta.regularWeight, c3: meta.regularWeight},
      );
      pushGap(3);
    }

    pushDivider('dotted', 4);
    pushPair(t.totalUnitsLabel, String(data.totalUnits), {
      px: sz(19),
      leftWeight: meta.boldWeight,
      rightWeight: meta.boldWeight,
    });
    pushGap(3);
    pushLabeledDash(t.cafeClosedDivider, sz(16));
    pushGap(3);
    pushLine(data.footerText, {px: sz(17), align: 'center'});
    pushGap(4);
    return ops;
  }

  // =========================================================================
  // 2. LOJA
  // =========================================================================
  if (templateId === 'loja') {
    pushLine(data.warehouseName, {px: sz(22), weight: meta.boldWeight, align: 'center'});
    if (data.address) {
      pushLine(data.address, {px: sz(16), align: 'center'});
    }
    if (data.phone) {
      pushLine(data.phone, {px: sz(16), align: 'center'});
    }
    pushGap(6);
    pushLine(t.lojaReceiptTitle, {px: sz(21), weight: meta.boldWeight, align: 'center'});
    pushLine(data.dateTimeStr, {px: sz(16), align: 'center'});
    pushStatusIfNeeded(sz(16));
    pushGap(7);
    pushLine(`${t.receiptNoShort}: ${data.receiptNum}`, {px: sz(17)});
    pushLine(`${t.registerLabel}: ${data.register}`, {px: sz(17)});
    pushLine(`${t.operatorLabel}: ${data.operator}`, {px: sz(17)});
    pushGap(7);
    pushPair(t.lojaItemsCol, t.lojaQtyCol, {
      px: sz(17),
      leftWeight: meta.boldWeight,
      rightWeight: meta.boldWeight,
    });
    pushDivider('solid', 4);
    for (const item of sale.items) {
      pushPair(item.name, String(item.quantity), {
        px: sz(17),
        leftWeight: meta.mediumWeight,
        rightWeight: meta.boldWeight,
      });
      pushGap(4);
    }
    pushDivider('solid', 4);
    pushPair(t.totalUnitsLabel, String(data.totalUnits), {
      px: sz(18),
      leftWeight: meta.boldWeight,
      rightWeight: meta.boldWeight,
    });
    pushDivider('solid', 6);
    pushLine(data.footerText, {px: sz(16), align: 'center'});
    pushGap(4);
    return ops;
  }

  // =========================================================================
  // 3. RESTAURANTE
  // =========================================================================
  if (templateId === 'restaurante') {
    pushLine(data.warehouseName, {px: sz(20), weight: meta.boldWeight, align: 'center'});
    if (data.address) {
      pushLine(data.address, {px: sz(15), align: 'center'});
    }
    if (data.phone) {
      pushLine(`${t.phoneLabel}: ${data.phone}`, {px: sz(15), align: 'center'});
    }
    pushGap(6);
    pushLine(`${t.orderLabel} ${data.receiptNum}`, {
      px: sz(21),
      weight: meta.boldWeight,
      align: 'center',
    });
    pushStatusIfNeeded(sz(15));
    pushGap(6);
    pushLine(`${t.dateAndTime}: ${data.dateStr} ${data.timeStr}`, {px: sz(15)});
    pushPair(`${t.operatorLabel}: ${data.operator}`, data.register, {px: sz(15)});
    pushDivider('double', 5);
    for (const item of sale.items) {
      pushPair(item.name, `${item.quantity}x`, {
        px: sz(17),
        leftWeight: meta.regularWeight,
        rightWeight: meta.boldWeight,
      });
      pushGap(3);
    }
    pushDivider('dashed', 5);
    pushLine(t.totalItemsLabel(data.itemCount), {px: sz(16)});
    pushDivider('double', 5);
    pushPair(t.totalUnitsLabel, String(data.totalUnits), {
      px: sz(20),
      leftWeight: meta.boldWeight,
      rightWeight: meta.boldWeight,
    });
    pushGap(6);
    pushLine(data.footerText, {px: sz(15), align: 'center'});
    pushGap(4);
    return ops;
  }

  // =========================================================================
  // 4. PAGAMENTO
  // =========================================================================
  const statusText = data.isVoided ? t.statusVoidedText : t.statusValidText;
  pushLine(data.warehouseName.toUpperCase(), {
    px: sz(18),
    weight: meta.boldWeight,
    align: 'center',
  });
  pushLine(`*** ${t.pagamentoTitle} ***`, {
    px: sz(15),
    weight: meta.boldWeight,
    align: 'center',
  });
  pushStatusIfNeeded(sz(15));
  pushGap(6);
  pushPair(`${t.operShortLabel}: ${data.operator}`, data.register, {px: sz(15)});
  pushPair(`${t.dateLabel}: ${data.dateStr}`, `Nº: ${data.receiptNum}`, {
    px: sz(15),
    rightWeight: meta.boldWeight,
  });
  pushGap(6);

  const idxColW = Math.ceil(sz(30));
  const qtyColW = Math.ceil(sz(44));
  pushColumnItemRow(
    '#',
    idxColW,
    t.productCol,
    t.lojaQtyCol,
    qtyColW,
    sz(16),
    {c1: meta.boldWeight, c2: meta.boldWeight, c3: meta.boldWeight},
  );
  pushDivider('dotted', 3);

  sale.items.forEach((item, idx) => {
    pushColumnItemRow(
      String(idx + 1).padStart(2, '0'),
      idxColW,
      item.name,
      String(item.quantity),
      qtyColW,
      sz(16),
      {c1: meta.regularWeight, c2: meta.regularWeight, c3: meta.boldWeight},
    );
    pushGap(3);
  });

  pushDivider('dotted', 4);
  pushLine(t.pagamentoSummaryTitle, {px: sz(16), weight: meta.boldWeight});
  pushPair(t.distinctItemsLabel, String(data.itemCount), {px: sz(15)});
  pushPair(t.totalUnitsLabel, String(data.totalUnits), {
    px: sz(16),
    leftWeight: meta.boldWeight,
    rightWeight: meta.boldWeight,
  });
  pushPair(t.statusLabel, statusText, {px: sz(15)});
  pushGap(6);
  pushPair(`${t.dateLabel}: ${data.dateStr}`, `${t.timeLabel}: ${data.timeStr}`, {px: sz(15)});
  pushGap(6);
  pushLine(data.footerText, {px: sz(15), align: 'center'});
  pushGap(4);
  return ops;
}

export interface RenderReceiptCanvasOptions {
  scale?: number;
  trimBottom?: boolean;
  bottomPadPx?: number;
}

export function trimCanvasBottom(
  canvas: HTMLCanvasElement,
  bottomPadPx = 4,
): HTMLCanvasElement {
  const width = canvas.width;
  const height = canvas.height;
  const ctx = canvas.getContext('2d', {willReadFrequently: true});
  if (!ctx) return canvas;

  const imageData = ctx.getImageData(0, 0, width, height);
  const pixels = imageData.data;

  let lastInkRow = -1;
  for (let y = height - 1; y >= 0; y--) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const lum = pixels[idx] * 0.299 + pixels[idx + 1] * 0.587 + pixels[idx + 2] * 0.114;
      if (lum < 245) {
        lastInkRow = y;
        break;
      }
    }
    if (lastInkRow >= 0) break;
  }

  if (lastInkRow < 0) return canvas;
  const targetHeight = Math.min(height, Math.max(1, lastInkRow + 1 + Math.max(0, Math.round(bottomPadPx))));
  if (targetHeight >= height) return canvas;

  const trimmed = document.createElement('canvas');
  trimmed.width = width;
  trimmed.height = targetHeight;
  const tCtx = trimmed.getContext('2d');
  if (!tCtx) return canvas;
  tCtx.fillStyle = '#ffffff';
  tCtx.fillRect(0, 0, width, targetHeight);
  tCtx.drawImage(canvas, 0, 0, width, targetHeight, 0, 0, width, targetHeight);
  return trimmed;
}

export async function renderReceiptToCanvas(
  sale: WarehouseSale,
  settings: WarehouseSettings,
  lang?: Language,
  isReprint = false,
  templateOverride?: ReceiptTemplateId,
  fontSizeOverride?: ReceiptFontSize,
  fontStyleOverride?: ReceiptFontStyle,
  options?: RenderReceiptCanvasOptions,
): Promise<HTMLCanvasElement> {
  const activeLang: Language = lang ?? settings.language ?? 'pt';
  const activeTemplate = normalizeReceiptTemplate(
    templateOverride ?? settings.receiptTemplate,
  );
  const activeFontSize = normalizeReceiptFontSize(
    fontSizeOverride ?? settings.receiptFontSize,
  );
  const activeFont = normalizeReceiptFont(
    fontStyleOverride ?? settings.receiptFont,
  );
  const renderScale = Math.max(1, options?.scale ?? 1);

  await ensureReceiptFontLoaded(activeFont);

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(PRINT_WIDTH_PX * renderScale);
  canvas.height = 100;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D indisponível para renderizar o recibo.');
  }

  const ops = buildReceiptOps(
    ctx,
    sale,
    settings,
    activeLang,
    isReprint,
    activeTemplate,
    activeFontSize,
    activeFont,
  );
  const totalHeight = Math.max(24, ops.reduce((sum, op) => sum + op.height, 0));

  canvas.height = Math.round(totalHeight * renderScale);
  const drawCtx = canvas.getContext('2d');
  if (!drawCtx) {
    throw new Error('Canvas 2D indisponível para renderizar o recibo.');
  }

  drawCtx.fillStyle = '#ffffff';
  drawCtx.fillRect(0, 0, canvas.width, canvas.height);

  drawCtx.save();
  drawCtx.scale(renderScale, renderScale);
  let y = 0;
  for (const op of ops) {
    op.draw(drawCtx, y);
    y += op.height;
  }
  drawCtx.restore();

  if (options?.trimBottom) {
    return trimCanvasBottom(canvas, options.bottomPadPx ?? Math.round(8 * renderScale));
  }

  return canvas;
}

/**
 * Converts a rendered 384px wide canvas into ESC/POS raster bit-image commands (GS v 0),
 * stripping trailing completely white pixel rows so paper stops immediately after the footer,
 * advancing only PAPER_CLEAR_FEED_LINES past the blade/tear bar, and appending cut ONLY if enabled.
 */
export function canvasToEscPosRasterBytes(
  canvas: HTMLCanvasElement,
  hasAutoCut: boolean,
): Uint8Array {
  const width = canvas.width;
  const height = canvas.height;
  const ctx = canvas.getContext('2d', {willReadFrequently: true});
  if (!ctx) {
    throw new Error('Canvas 2D indisponível.');
  }

  const imageData = ctx.getImageData(0, 0, width, height);
  const pixels = imageData.data;
  const bytesPerRow = Math.ceil(width / 8);

  // Strip trailing completely white rows so the cut happens right after the last line
  let lastInkRow = -1;
  for (let y = height - 1; y >= 0; y--) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const lum = pixels[idx] * 0.299 + pixels[idx + 1] * 0.587 + pixels[idx + 2] * 0.114;
      if (lum < 175) {
        lastInkRow = y;
        break;
      }
    }
    if (lastInkRow >= 0) break;
  }

  const effectiveHeight = Math.max(1, lastInkRow + 2);
  const out: number[] = [ESC, 0x40]; // ESC @ initialize printer

  const xL = bytesPerRow & 0xff;
  const xH = (bytesPerRow >> 8) & 0xff;

  for (let startY = 0; startY < effectiveHeight; startY += MAX_RASTER_BAND_ROWS) {
    const bandRows = Math.min(MAX_RASTER_BAND_ROWS, effectiveHeight - startY);
    const yL = bandRows & 0xff;
    const yH = (bandRows >> 8) & 0xff;

    // GS v 0 m xL xH yL yH
    out.push(GS, 0x76, 0x30, 0x00, xL, xH, yL, yH);

    for (let rowOffset = 0; rowOffset < bandRows; rowOffset++) {
      const y = startY + rowOffset;
      for (let byteIdx = 0; byteIdx < bytesPerRow; byteIdx++) {
        let byteVal = 0;
        for (let bit = 0; bit < 8; bit++) {
          const x = byteIdx * 8 + bit;
          if (x < width) {
            const pIdx = (y * width + x) * 4;
            const lum =
              pixels[pIdx] * 0.299 + pixels[pIdx + 1] * 0.587 + pixels[pIdx + 2] * 0.114;
            if (lum < 175) {
              byteVal |= 0x80 >> bit;
            }
          }
        }
        out.push(byteVal);
      }
    }
  }

  // Advance only enough for the last line to clear the blade / tear bar
  out.push(ESC, 0x64, PAPER_CLEAR_FEED_LINES);

  // Send cut command ONLY if printer has auto-cutter
  if (hasAutoCut) {
    out.push(GS, 0x56, 0x42, 0x00);
  }

  return new Uint8Array(out);
}

export async function buildWarehouseReceiptRasterEscPos(
  sale: WarehouseSale,
  settings: WarehouseSettings,
  lang?: Language,
  isReprint = false,
  templateOverride?: ReceiptTemplateId,
  fontSizeOverride?: ReceiptFontSize,
  fontStyleOverride?: ReceiptFontStyle,
): Promise<Uint8Array> {
  const canvas = await renderReceiptToCanvas(
    sale,
    settings,
    lang,
    isReprint,
    templateOverride,
    fontSizeOverride,
    fontStyleOverride,
  );
  return canvasToEscPosRasterBytes(canvas, Boolean(settings.printerHasAutoCut));
}

export function createSampleReceiptSale(lang: Language): WarehouseSale {
  const now = new Date().toISOString();
  return {
    id: 0,
    receiptNumber: 'REC-000128',
    sequenceNumber: 128,
    createdAt: now,
    status: 'completed',
    items:
      lang === 'en'
        ? [
            {productId: 1, name: 'Cement 50 kg', category: 'Construction', quantity: 10},
            {productId: 2, name: 'PVC Pipe 110 mm (6 m)', category: 'Plumbing', quantity: 4},
            {productId: 3, name: 'Galvanized Tee 1"', category: 'Plumbing', quantity: 12},
          ]
        : [
            {productId: 1, name: 'Cimento 50 kg', category: 'Construção', quantity: 10},
            {productId: 2, name: 'Tubo PVC 110 mm (6 m)', category: 'Canalização', quantity: 4},
            {productId: 3, name: 'Tê galvanizado 1"', category: 'Canalização', quantity: 12},
          ],
  };
}
