import {
  normalizeReceiptTemplate,
  translations,
  type Language,
  type ReceiptFontSize,
  type ReceiptFontStyle,
  type ReceiptTemplateId,
  type WarehouseSale,
  type WarehouseSettings,
} from '../types/warehouse';
import {buildReceiptViewData} from './receiptTemplates';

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

function formatPairLine(left: string, right: string, width = LINE_WIDTH): string {
  const l = foldAscii(left).trim();
  const r = foldAscii(right).trim();
  const gap = width - l.length - r.length;
  if (gap >= 1) {
    return `${l}${' '.repeat(gap)}${r}`;
  }
  const maxLeft = Math.max(4, width - r.length - 1);
  return `${l.slice(0, maxLeft)} ${r}`;
}

function formatLabeledDivider(label: string, char = '-', width = LINE_WIDTH): string {
  const text = ` ${foldAscii(label).trim()} `;
  if (text.length >= width) return text.slice(0, width);
  const remaining = width - text.length;
  const leftLen = Math.floor(remaining / 2);
  const rightLen = remaining - leftLen;
  return `${char.repeat(leftLen)}${text}${char.repeat(rightLen)}`;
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

  lineSpacing(dots: number) {
    const clamped = Math.max(0, Math.min(255, Math.round(dots)));
    this.buf.push(ESC, 0x33, clamped);
    return this;
  }

  line(text = '') {
    this.buf.push(...encodeText(text), 0x0a);
    return this;
  }

  pair(left: string, right: string) {
    return this.line(formatPairLine(left, right));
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
  templateOverride?: ReceiptTemplateId,
): Uint8Array {
  const activeLang: Language = lang ?? settings.language ?? 'pt';
  const activeTemplate = normalizeReceiptTemplate(
    templateOverride ?? settings.receiptTemplate,
  );
  const t = translations[activeLang] || translations.pt;
  const data = buildReceiptViewData(sale, settings, activeLang, isReprint);
  const b = new EscPosBuilder().init().lineSpacing(26);

  const printStatusIfNeeded = () => {
    if (data.isVoided) {
      b.align('center').bold(true).line(`*** ${t.voidedReceiptBanner} ***`).bold(false);
      if (data.voidReason) {
        for (const l of wrapLines(`${t.reasonLabel}: ${data.voidReason}`)) {
          b.line(l);
        }
      }
    } else if (data.isReprint) {
      b.align('center').bold(true).line(t.reprintNotice).bold(false);
    }
  };

  if (activeTemplate === 'cafe') {
    b.align('center').bold(true);
    for (const l of wrapLines(data.warehouseName)) b.line(l);
    b.bold(false);
    if (data.address) for (const l of wrapLines(data.address)) b.line(l);
    if (data.phone) b.line(`${t.phoneLabel}: ${data.phone}`);
    b.align('left').pair(data.operator, data.register);
    b.divider('-');
    b.align('center').bold(true).line(`${t.receiptNoShort} ${data.receiptNum}`).bold(false);
    b.line(`${data.dateStr} - ${data.timeStr}`);
    printStatusIfNeeded();
    b.align('left').divider('-');
    for (const item of sale.items) {
      const qtyStr = String(item.quantity).padStart(3, ' ');
      const lines = wrapLines(item.name, LINE_WIDTH - 5);
      b.line(`${qtyStr}  ${lines[0]}`);
      for (let i = 1; i < lines.length; i++) b.line(`     ${lines[i]}`);
    }
    b.divider('.');
    b.bold(true).pair(t.totalUnitsLabel, String(data.totalUnits)).bold(false);
    b.align('center').line(formatLabeledDivider(t.cafeClosedDivider));
    for (const l of wrapLines(data.footerText)) b.line(l);
  } else if (activeTemplate === 'loja') {
    b.align('center').bold(true);
    for (const l of wrapLines(data.warehouseName)) b.line(l);
    b.bold(false);
    if (data.address) for (const l of wrapLines(data.address)) b.line(l);
    if (data.phone) b.line(data.phone);
    b.bold(true).line(t.lojaReceiptTitle).bold(false);
    b.line(`${data.dateStr} - ${data.timeStr}`);
    printStatusIfNeeded();
    b.align('left');
    b.line(`${t.receiptNoShort}: ${data.receiptNum}`);
    b.line(`${t.registerLabel}: ${data.register}`);
    b.line(`${t.operatorLabel}: ${data.operator}`);
    b.bold(true).pair(t.lojaItemsCol, t.lojaQtyCol).bold(false);
    b.divider('_');
    for (const item of sale.items) {
      const qtyText = String(item.quantity);
      const nameW = Math.max(12, LINE_WIDTH - qtyText.length - 1);
      const lines = wrapLines(item.name, nameW);
      b.pair(lines[0], qtyText);
      for (let i = 1; i < lines.length; i++) b.line(lines[i]);
    }
    b.divider('_');
    b.bold(true).pair(t.totalUnitsLabel, String(data.totalUnits)).bold(false);
    b.divider('_');
    b.align('center');
    for (const l of wrapLines(data.footerText)) b.line(l);
  } else if (activeTemplate === 'restaurante') {
    b.align('center').bold(true);
    for (const l of wrapLines(data.warehouseName)) b.line(l);
    b.bold(false);
    if (data.address) for (const l of wrapLines(data.address)) b.line(l);
    if (data.phone) b.line(`${t.phoneLabel}: ${data.phone}`);
    b.bold(true).line(`${t.orderLabel} ${data.receiptNum}`).bold(false);
    printStatusIfNeeded();
    b.align('left');
    b.line(`${t.dateAndTime}: ${data.dateStr} ${data.timeStr}`);
    b.pair(`${t.operatorLabel}: ${data.operator}`, data.register);
    b.divider('=');
    for (const item of sale.items) {
      const qtyText = `${item.quantity}x`;
      const nameW = Math.max(12, LINE_WIDTH - qtyText.length - 1);
      const lines = wrapLines(item.name, nameW);
      b.pair(lines[0], qtyText);
      for (let i = 1; i < lines.length; i++) b.line(lines[i]);
    }
    b.divider('-');
    b.line(t.totalItemsLabel(data.itemCount));
    b.divider('=');
    b.bold(true).pair(t.totalUnitsLabel, String(data.totalUnits)).bold(false);
    b.align('center');
    for (const l of wrapLines(data.footerText)) b.line(l);
  } else {
    const statusText = data.isVoided ? t.statusVoidedText : t.statusValidText;
    b.align('center').bold(true);
    for (const l of wrapLines(data.warehouseName.toUpperCase())) b.line(l);
    b.line(`*** ${t.pagamentoTitle} ***`).bold(false);
    printStatusIfNeeded();
    b.align('left');
    b.pair(`${t.operShortLabel}: ${data.operator}`, data.register);
    b.pair(`${t.dateLabel}: ${data.dateStr}`, `No.: ${data.receiptNum}`);
    b.bold(true).line(formatPairLine(`#  ${t.productCol}`, t.lojaQtyCol)).bold(false);
    b.divider('.');
    sale.items.forEach((item, idx) => {
      const idxText = String(idx + 1).padStart(2, '0');
      const qtyText = String(item.quantity);
      const nameW = Math.max(10, LINE_WIDTH - 4 - qtyText.length);
      const lines = wrapLines(item.name, nameW);
      b.pair(`${idxText} ${lines[0]}`, qtyText);
      for (let i = 1; i < lines.length; i++) b.line(`   ${lines[i]}`);
    });
    b.divider('.');
    b.bold(true).line(t.pagamentoSummaryTitle).bold(false);
    b.pair(t.distinctItemsLabel, String(data.itemCount));
    b.bold(true).pair(t.totalUnitsLabel, String(data.totalUnits)).bold(false);
    b.pair(t.statusLabel, statusText);
    b.pair(`${t.dateLabel}: ${data.dateStr}`, `${t.timeLabel}: ${data.timeStr}`);
    b.align('center');
    for (const l of wrapLines(data.footerText)) b.line(l);
  }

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
  templateOverride?: ReceiptTemplateId,
  fontSizeOverride?: ReceiptFontSize,
  fontStyleOverride?: ReceiptFontStyle,
): Promise<Uint8Array> {
  const {buildWarehouseReceiptRasterEscPos: buildRaster} = await import('./receiptRaster');
  return buildRaster(
    sale,
    settings,
    lang,
    isReprint,
    templateOverride,
    fontSizeOverride,
    fontStyleOverride,
  );
}

export async function buildWarehouseTestPrintRasterEscPos(
  settings: WarehouseSettings,
  lang?: Language,
  templateOverride?: ReceiptTemplateId,
  fontSizeOverride?: ReceiptFontSize,
  fontStyleOverride?: ReceiptFontStyle,
): Promise<Uint8Array> {
  const activeLang: Language = lang ?? settings.language ?? 'pt';
  const {buildWarehouseReceiptRasterEscPos: buildRaster, createSampleReceiptSale} = await import(
    './receiptRaster'
  );
  return buildRaster(
    createSampleReceiptSale(activeLang),
    settings,
    activeLang,
    false,
    templateOverride,
    fontSizeOverride,
    fontStyleOverride,
  );
}

export async function buildWarehouseTestPrintEscPos(
  settings: WarehouseSettings,
  lang?: Language,
  templateOverride?: ReceiptTemplateId,
): Promise<Uint8Array> {
  const activeLang: Language = lang ?? settings.language ?? 'pt';
  const {createSampleReceiptSale} = await import('./receiptRaster');
  return buildWarehouseReceiptEscPos(
    createSampleReceiptSale(activeLang),
    settings,
    activeLang,
    false,
    templateOverride,
  );
}
