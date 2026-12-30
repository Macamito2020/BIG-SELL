import {
  formatReceiptNumberPadded,
  resolveReceiptFooterText,
  resolveWarehouseDisplayName,
  translations,
  type Language,
  type WarehouseSale,
  type WarehouseSettings,
} from '../types/warehouse';
import {formatDateShort, formatTimeShort} from '../utils/format';

const LINE_WIDTH = 32;
// Minimal feed to advance the last printed line past the blade / serrated tear bar
const PAPER_CLEAR_FEED_LINES = 3;

const ESC = 0x1b;
const GS = 0x1d;

function foldAscii(text: string): string {
  return text
    .replace(/×/g, 'x')
    .replace(/·/g, '-')
    .replace(/º/g, 'o')
    .replace(/ª/g, 'a')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7e]/g, ' ');
}

function encodeText(text: string): number[] {
  const clean = foldAscii(text);
  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    bytes.push(clean.charCodeAt(i) & 0x7f);
  }
  return bytes;
}

function wrapLines(text: string, width = LINE_WIDTH): string[] {
  const safeWidth = Math.max(4, width);
  const clean = foldAscii(text).trim();
  if (!clean) return [''];

  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (word.length > safeWidth) {
      if (current) {
        lines.push(current);
        current = '';
      }
      for (let i = 0; i < word.length; i += safeWidth) {
        const chunk = word.slice(i, i + safeWidth);
        if (chunk.length === safeWidth && i + safeWidth < word.length) {
          lines.push(chunk);
        } else {
          current = chunk;
        }
      }
      continue;
    }

    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= safeWidth) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }

  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

function centerInWidth(text: string, width = LINE_WIDTH): string {
  const clean = foldAscii(text).trim();
  if (clean.length >= width) return clean.slice(0, width);
  const totalPad = width - clean.length;
  const leftPad = Math.floor(totalPad / 2);
  const rightPad = totalPad - leftPad;
  return `${' '.repeat(leftPad)}${clean}${' '.repeat(rightPad)}`;
}

class EscPosBuilder {
  private buf: number[] = [];

  init() {
    this.buf.push(ESC, 0x40);
    return this;
  }

  align(mode: 'left' | 'center' | 'right') {
    const code = mode === 'center' ? 1 : mode === 'right' ? 2 : 0;
    this.buf.push(ESC, 0x61, code);
    return this;
  }

  bold(on: boolean) {
    this.buf.push(ESC, 0x45, on ? 1 : 0);
    return this;
  }

  inverse(on: boolean) {
    this.buf.push(GS, 0x42, on ? 1 : 0);
    return this;
  }

  /**
   * ESC 3 n: line spacing in dots (0..255). Standard default is ~30.
   */
  lineSpacing(dots: number) {
    const clamped = Math.max(0, Math.min(255, Math.round(dots)));
    this.buf.push(ESC, 0x33, clamped);
    return this;
  }

  resetLineSpacing() {
    this.buf.push(ESC, 0x32);
    return this;
  }

  /**
   * ESC/POS GS ! n
   * widthMul / heightMul in 1..8
   */
  size(widthMul: number, heightMul: number) {
    const w = Math.max(0, Math.min(7, widthMul - 1));
    const h = Math.max(0, Math.min(7, heightMul - 1));
    this.buf.push(GS, 0x21, (w << 4) | h);
    return this;
  }

  resetSize() {
    this.buf.push(GS, 0x21, 0x00);
    return this;
  }

  line(text = '') {
    this.buf.push(...encodeText(text), 0x0a);
    return this;
  }

  divider(char = '-') {
    return this.line(char.repeat(LINE_WIDTH));
  }

  feed(lines = PAPER_CLEAR_FEED_LINES) {
    this.buf.push(ESC, 0x64, Math.max(0, Math.min(255, lines)));
    return this;
  }

  /**
   * Partial cut command (GS V 66 0). Only called when printerHasAutoCut is enabled.
   */
  cut() {
    this.buf.push(GS, 0x56, 0x42, 0x00);
    return this;
  }

  build(): Uint8Array {
    return new Uint8Array(this.buf);
  }
}

export function buildWarehouseReceiptEscPos(
  sale: WarehouseSale,
  settings: WarehouseSettings,
  lang?: Language,
  isReprint = false,
): Uint8Array {
  const activeLang: Language = lang ?? settings.language ?? 'pt';
  const t = translations[activeLang] || translations.pt;
  const b = new EscPosBuilder().init();

  const warehouseName = resolveWarehouseDisplayName(settings, activeLang);
  const receiptNum = formatReceiptNumberPadded(sale.receiptNumber, sale.sequenceNumber);
  const footerText = resolveReceiptFooterText(settings, activeLang);
  const dateTimeText = `${formatDateShort(sale.createdAt)} - ${formatTimeShort(sale.createdAt)}`;

  // 1. Header: Warehouse name (tight spacing)
  b.align('center').lineSpacing(26).bold(true);
  for (const l of wrapLines(warehouseName)) {
    b.line(l);
  }
  b.bold(false);

  if (sale.status === 'voided') {
    b.bold(true).line(`*** ${t.voidedReceiptBanner} ***`).bold(false);
    if (sale.voidReason) {
      for (const l of wrapLines(`${t.reasonLabel}: ${sale.voidReason}`)) {
        b.line(l);
      }
    }
  } else if (isReprint) {
    b.bold(true).line(t.reprintNotice).bold(false);
  }

  // 2. Solid black banner: RECIBO No. / RECEIPT NO.
  b.align('left').lineSpacing(30);
  b.inverse(true).bold(true).line(centerInWidth(t.receiptBannerEscPos)).bold(false).inverse(false);

  // 3. Very large receipt number (sized dynamically to fit 58mm / 32 cols cleanly)
  const numMul =
    receiptNum.length <= 6 ? 4 : receiptNum.length <= 8 ? 3 : receiptNum.length <= 12 ? 2 : 1;
  b.resetLineSpacing().align('center').bold(true).size(numMul, numMul).line(receiptNum);
  b.resetSize().bold(false);

  // 4. Date & time (tight spacing)
  b.lineSpacing(24).line(dateTimeText);

  // 5. Dashed divider
  b.align('left').divider('-');

  // 6. Products: qty first, then wrapped name aligned in a clean column
  const maxQtyLen = sale.items.reduce(
    (max, item) => Math.max(max, `${item.quantity}x`.length),
    2,
  );
  const qtyColWidth = Math.min(8, maxQtyLen + 1);
  const nameColWidth = Math.max(12, LINE_WIDTH - qtyColWidth);

  for (const item of sale.items) {
    const qtyLabel = `${item.quantity}x`;
    const prefix = `${qtyLabel}${' '.repeat(Math.max(1, qtyColWidth - qtyLabel.length))}`;
    const indent = ' '.repeat(qtyColWidth);
    const nameLines = wrapLines(item.name, nameColWidth);

    b.line(`${prefix}${nameLines[0]}`);
    for (let i = 1; i < nameLines.length; i++) {
      b.line(`${indent}${nameLines[i]}`);
    }
  }

  // 7. Dashed divider
  b.divider('-');

  // 8. Footer (no trailing blank lines)
  b.align('center');
  for (const l of wrapLines(footerText)) {
    b.line(l);
  }

  // 9. Minimal advance to clear blade / tear bar; cut ONLY if printer supports auto-cutter
  b.feed(PAPER_CLEAR_FEED_LINES);
  if (settings.printerHasAutoCut) {
    b.cut();
  }

  return b.build();
}

export async function buildWarehouseReceiptRasterEscPos(
  sale: WarehouseSale,
  settings: WarehouseSettings,
  lang?: Language,
  isReprint = false,
  fontOverride?: import('../types/warehouse').ReceiptFontStyle,
): Promise<Uint8Array> {
  const {buildWarehouseReceiptRasterEscPos: buildRaster} = await import('./receiptRaster');
  return buildRaster(sale, settings, lang, isReprint, fontOverride);
}

export async function buildWarehouseTestPrintRasterEscPos(
  settings: WarehouseSettings,
  lang?: Language,
  fontOverride?: import('../types/warehouse').ReceiptFontStyle,
): Promise<Uint8Array> {
  const activeLang: Language = lang ?? settings.language ?? 'pt';
  const {buildWarehouseReceiptRasterEscPos: buildRaster, createSampleReceiptSale} = await import(
    './receiptRaster'
  );
  return buildRaster(createSampleReceiptSale(activeLang), settings, activeLang, false, fontOverride);
}

export function buildWarehouseTestPrintEscPos(
  settings: WarehouseSettings,
  lang?: Language,
): Uint8Array {
  const activeLang: Language = lang ?? settings.language ?? 'pt';
  const t = translations[activeLang] || translations.pt;
  const warehouseName = resolveWarehouseDisplayName(settings, activeLang);
  const b = new EscPosBuilder().init();

  b.align('center').lineSpacing(26).bold(true).line(warehouseName).bold(false);
  b.align('left').lineSpacing(30);
  b.inverse(true).bold(true).line(centerInWidth(t.printTestTitle)).bold(false).inverse(false);
  b.resetLineSpacing().align('center').bold(true).size(4, 4).line('000128');
  b.resetSize().bold(false).lineSpacing(24);
  const nowIso = new Date().toISOString();
  b.line(`${formatDateShort(nowIso)} - ${formatTimeShort(nowIso)}`);
  b.align('left').divider('-');
  b.line(t.printTestWidth);
  b.line('10x Cimento 50 kg');
  b.line('4x  Tubo PVC 110 mm (6 m)');
  b.divider('-');
  b.align('center').bold(true).line(t.printTestReady).bold(false);

  b.feed(PAPER_CLEAR_FEED_LINES);
  if (settings.printerHasAutoCut) {
    b.cut();
  }

  return b.build();
}
