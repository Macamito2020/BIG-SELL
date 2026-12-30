import {
  formatReceiptNumberPadded,
  resolveReceiptFooterText,
  resolveWarehouseDisplayName,
  translations,
  type Language,
  type ReceiptFontStyle,
  type WarehouseSale,
  type WarehouseSettings,
} from '../types/warehouse';
import {formatDateShort, formatTimeShort} from '../utils/format';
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

function measureReceiptLayout(
  ctx: CanvasRenderingContext2D,
  sale: WarehouseSale,
  settings: WarehouseSettings,
  lang: Language,
  isReprint: boolean,
  fontStyle: ReceiptFontStyle,
): {
  totalHeight: number;
  draw: (targetCtx: CanvasRenderingContext2D) => void;
} {
  const t = translations[lang] || translations.pt;
  const cfg = getReceiptFontConfig(fontStyle);
  const s = cfg.baseScale;

  const warehouseName = resolveWarehouseDisplayName(settings, lang);
  const receiptNum = formatReceiptNumberPadded(sale.receiptNumber, sale.sequenceNumber);
  const footerText = resolveReceiptFooterText(settings, lang);
  const dateTimeText = `${formatDateShort(sale.createdAt)} · ${formatTimeShort(sale.createdAt)}`;

  const storeFontSize = Math.round(21 * s);
  const bannerFontSize = Math.round(16 * s);
  const dateFontSize = Math.round(15 * s);
  const itemFontSize = Math.round(17 * s);
  const footerFontSize = Math.round(15 * s);

  const fontStr = (weight: number, px: number) => `${weight} ${px}px ${cfg.canvasFamily}`;

  // Pre-calculate wrapped lines using ctx
  ctx.font = fontStr(cfg.brandWeight, storeFontSize);
  const storeLines = wrapCanvasText(ctx, warehouseName, CONTENT_WIDTH_PX);

  let statusLines: string[] = [];
  if (sale.status === 'voided') {
    ctx.font = fontStr(cfg.brandWeight, Math.round(16 * s));
    statusLines = [`*** ${t.voidedReceiptBanner} ***`];
    if (sale.voidReason) {
      ctx.font = fontStr(cfg.bodyWeight, Math.round(14 * s));
      statusLines.push(...wrapCanvasText(ctx, `${t.reasonLabel}: ${sale.voidReason}`, CONTENT_WIDTH_PX));
    }
  } else if (isReprint) {
    statusLines = [t.reprintNotice];
  }

  // Fit receipt number dynamically inside CONTENT_WIDTH_PX
  let numFontSize = Math.round(64 * (fontStyle === 'condensed' ? 1.06 : 1));
  while (numFontSize > 26) {
    ctx.font = fontStr(cfg.numberWeight, numFontSize);
    if (ctx.measureText(receiptNum).width <= CONTENT_WIDTH_PX - 4) break;
    numFontSize -= 2;
  }

  // Items layout
  ctx.font = fontStr(cfg.qtyWeight, itemFontSize);
  let maxQtyWidth = 0;
  for (const item of sale.items) {
    const w = ctx.measureText(`${item.quantity}×`).width;
    if (w > maxQtyWidth) maxQtyWidth = w;
  }
  const qtyColWidth = Math.ceil(maxQtyWidth) + 10;
  const nameMaxWidth = Math.max(120, CONTENT_WIDTH_PX - qtyColWidth);

  ctx.font = fontStr(cfg.bodyWeight, itemFontSize);
  const itemBlocks = sale.items.map((item) => ({
    qtyText: `${item.quantity}×`,
    nameLines: wrapCanvasText(ctx, item.name, nameMaxWidth),
  }));

  ctx.font = fontStr(cfg.subWeight, footerFontSize);
  const footerLines = wrapCanvasText(ctx, footerText, CONTENT_WIDTH_PX);

  const subLineH = Math.round(storeFontSize * 1.2);
  const itemLineH = Math.round(itemFontSize * 1.28);
  const footerLineH = Math.round(footerFontSize * 1.28);
  const bannerHeight = 32;

  // Compute tight height top-to-bottom
  let cursorY = 6;
  const storeStartY = cursorY + storeFontSize;
  cursorY = storeStartY + (storeLines.length - 1) * subLineH + 6;

  let statusStartY = 0;
  if (statusLines.length > 0) {
    statusStartY = cursorY + 15;
    cursorY = statusStartY + (statusLines.length - 1) * 18 + 6;
  }

  const bannerTop = cursorY + 4;
  cursorY = bannerTop + bannerHeight;

  const numY = cursorY + Math.round(numFontSize * 0.88) + 8;
  cursorY = numY + 10;

  const dateY = cursorY + dateFontSize;
  cursorY = dateY + 10;

  const topDashY = cursorY;
  cursorY = topDashY + 10;

  const itemOffsets: {y: number; qtyText: string; nameLines: string[]}[] = [];
  for (let i = 0; i < itemBlocks.length; i++) {
    const startY = cursorY + itemFontSize;
    itemOffsets.push({
      y: startY,
      qtyText: itemBlocks[i].qtyText,
      nameLines: itemBlocks[i].nameLines,
    });
    cursorY = startY + (itemBlocks[i].nameLines.length - 1) * itemLineH + 8;
  }

  const bottomDashY = cursorY + 4;
  cursorY = bottomDashY + 10;

  const footerStartY = cursorY + footerFontSize;
  cursorY = footerStartY + (footerLines.length - 1) * footerLineH + 6;

  const totalHeight = Math.ceil(cursorY);

  const draw = (targetCtx: CanvasRenderingContext2D) => {
    const center = PRINT_WIDTH_PX / 2;

    targetCtx.fillStyle = '#ffffff';
    targetCtx.fillRect(0, 0, PRINT_WIDTH_PX, totalHeight);
    targetCtx.textBaseline = 'alphabetic';

    // 1. Warehouse name
    targetCtx.fillStyle = '#000000';
    targetCtx.textAlign = 'center';
    targetCtx.font = fontStr(cfg.brandWeight, storeFontSize);
    storeLines.forEach((line, idx) => {
      targetCtx.fillText(line, center, storeStartY + idx * subLineH);
    });

    // Optional void/reprint tag
    if (statusLines.length > 0) {
      statusLines.forEach((line, idx) => {
        targetCtx.font = fontStr(idx === 0 ? cfg.brandWeight : cfg.bodyWeight, idx === 0 ? 15 : 13);
        targetCtx.fillText(line, center, statusStartY + idx * 18);
      });
    }

    // 3. Solid black banner: RECIBO Nº / RECEIPT NO.
    targetCtx.fillStyle = '#000000';
    targetCtx.fillRect(PADDING_X, bannerTop, CONTENT_WIDTH_PX, bannerHeight);
    targetCtx.fillStyle = '#ffffff';
    targetCtx.font = fontStr(cfg.bannerWeight, bannerFontSize);
    targetCtx.textBaseline = 'middle';
    targetCtx.fillText(t.receiptBannerText, center, bannerTop + bannerHeight / 2 + 1);
    targetCtx.textBaseline = 'alphabetic';

    // 4. Huge receipt number
    targetCtx.fillStyle = '#000000';
    targetCtx.font = fontStr(cfg.numberWeight, numFontSize);
    targetCtx.fillText(receiptNum, center, numY);

    // 5. Date & time
    targetCtx.font = fontStr(cfg.subWeight, dateFontSize);
    targetCtx.fillText(dateTimeText, center, dateY);

    // 6. Top dashed line
    targetCtx.save();
    targetCtx.strokeStyle = '#000000';
    targetCtx.lineWidth = 2;
    targetCtx.setLineDash([6, 4]);
    targetCtx.beginPath();
    targetCtx.moveTo(PADDING_X, topDashY);
    targetCtx.lineTo(PRINT_WIDTH_PX - PADDING_X, topDashY);
    targetCtx.stroke();
    targetCtx.restore();

    // 7. Products (qty + wrapped name)
    targetCtx.textAlign = 'left';
    for (const block of itemOffsets) {
      targetCtx.font = fontStr(cfg.qtyWeight, itemFontSize);
      targetCtx.fillText(block.qtyText, PADDING_X, block.y);
      targetCtx.font = fontStr(cfg.bodyWeight, itemFontSize);
      block.nameLines.forEach((line, idx) => {
        targetCtx.fillText(line, PADDING_X + qtyColWidth, block.y + idx * itemLineH);
      });
    }

    // 8. Bottom dashed line
    targetCtx.save();
    targetCtx.strokeStyle = '#000000';
    targetCtx.lineWidth = 2;
    targetCtx.setLineDash([6, 4]);
    targetCtx.beginPath();
    targetCtx.moveTo(PADDING_X, bottomDashY);
    targetCtx.lineTo(PRINT_WIDTH_PX - PADDING_X, bottomDashY);
    targetCtx.stroke();
    targetCtx.restore();

    // 9. Footer
    targetCtx.textAlign = 'center';
    targetCtx.font = fontStr(cfg.subWeight, footerFontSize);
    footerLines.forEach((line, idx) => {
      targetCtx.fillText(line, center, footerStartY + idx * footerLineH);
    });
  };

  return {totalHeight, draw};
}

export async function renderReceiptToCanvas(
  sale: WarehouseSale,
  settings: WarehouseSettings,
  lang?: Language,
  isReprint = false,
  fontOverride?: ReceiptFontStyle,
): Promise<HTMLCanvasElement> {
  const activeLang: Language = lang ?? settings.language ?? 'pt';
  const fontStyle = fontOverride ?? settings.receiptFont ?? 'default';
  await ensureReceiptFontLoaded(fontStyle);

  const canvas = document.createElement('canvas');
  canvas.width = PRINT_WIDTH_PX;
  canvas.height = 100;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D indisponível para renderizar o recibo.');
  }

  const layout = measureReceiptLayout(ctx, sale, settings, activeLang, isReprint, fontStyle);
  canvas.height = layout.totalHeight;
  const drawCtx = canvas.getContext('2d');
  if (!drawCtx) {
    throw new Error('Canvas 2D indisponível para renderizar o recibo.');
  }

  layout.draw(drawCtx);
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

  // Determine the last row containing any dark pixel to guarantee zero trailing whitespace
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
  fontOverride?: ReceiptFontStyle,
): Promise<Uint8Array> {
  const canvas = await renderReceiptToCanvas(sale, settings, lang, isReprint, fontOverride);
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
