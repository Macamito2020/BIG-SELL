import type {Sale, StoreSettings} from '../types/pos';
import {formatDateTime, formatMT, paymentMethodLabel} from '../utils/format';
import type {ReportSummary} from './reports';

const LINE_WIDTH = 32; // Standard 58mm thermal printer column width (Font A)

const ESC = 0x1b;
const GS = 0x1d;

function foldAscii(text: string): string {
  return text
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

function padPair(left: string, right: string, width = LINE_WIDTH): string {
  const l = foldAscii(left);
  const r = foldAscii(right);
  if (l.length + r.length + 1 >= width) {
    const maxLeft = Math.max(4, width - r.length - 1);
    return `${l.slice(0, maxLeft)} ${r}`;
  }
  const spaces = width - l.length - r.length;
  return `${l}${' '.repeat(spaces)}${r}`;
}

function wrapLines(text: string, width = LINE_WIDTH): string[] {
  const words = foldAscii(text).trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= width) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

class EscPosBuilder {
  private buf: number[] = [];

  init() {
    this.buf.push(ESC, 0x40); // Initialize printer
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

  doubleHeight(on: boolean) {
    this.buf.push(GS, 0x21, on ? 0x01 : 0x00);
    return this;
  }

  line(text = '') {
    this.buf.push(...encodeText(text), 0x0a);
    return this;
  }

  divider(char = '-') {
    return this.line(char.repeat(LINE_WIDTH));
  }

  pair(left: string, right: string) {
    return this.line(padPair(left, right));
  }

  feed(lines = 3) {
    this.buf.push(ESC, 0x64, lines);
    return this;
  }

  cut() {
    this.buf.push(GS, 0x56, 0x42, 0x00); // Partial cut (ignored safely on tear-bar printers)
    return this;
  }

  build(): Uint8Array {
    return new Uint8Array(this.buf);
  }
}

export function buildSaleReceiptEscPos(sale: Sale, settings: StoreSettings): Uint8Array {
  const b = new EscPosBuilder().init();

  b.align('center').bold(true).doubleHeight(true).line(settings.storeName || 'CAIXA VERDE');
  b.doubleHeight(false).bold(false);
  if (settings.address) {
    for (const l of wrapLines(settings.address)) b.line(l);
  }
  if (settings.phone) b.line(`Tel: ${settings.phone}`);
  if (settings.nuit) b.line(`NUIT: ${settings.nuit}`);

  b.align('left').divider('=');
  if (sale.status === 'voided') {
    b.align('center').bold(true).line('*** RECIBO ANULADO ***').bold(false).align('left');
    if (sale.voidReason) {
      for (const l of wrapLines(`Motivo: ${sale.voidReason}`)) b.line(l);
    }
    b.divider('-');
  }

  b.pair('Recibo:', sale.receiptNumber);
  b.pair('Data:', formatDateTime(sale.createdAt));
  b.divider('-');

  b.bold(true).pair('Produto', 'Total').bold(false);
  for (const item of sale.items) {
    for (const l of wrapLines(item.name)) {
      b.line(l);
    }
    b.pair(`  ${item.quantity} x ${formatMT(item.unitPrice)}`, formatMT(item.lineTotal));
  }

  b.divider('-');
  b.pair('Subtotal:', formatMT(sale.subtotal));
  if (sale.discountAmount > 0) {
    const discLabel =
      sale.discountType === 'percent' ? `Desconto (${sale.discountValue}%):` : 'Desconto:';
    b.pair(discLabel, `-${formatMT(sale.discountAmount)}`);
  }

  b.bold(true).doubleHeight(true).pair('TOTAL:', formatMT(sale.total));
  b.doubleHeight(false).bold(false);
  b.divider('-');

  b.pair('Pagamento:', paymentMethodLabel(sale.paymentMethod));
  if (sale.paymentMethod === 'cash') {
    b.pair('Recebido:', formatMT(sale.amountReceived));
    b.pair('Troco:', formatMT(sale.change));
  } else if (sale.paymentReference) {
    b.pair('Ref:', sale.paymentReference);
  }

  b.divider('=');
  b.align('center');
  for (const l of wrapLines(settings.receiptFooter || 'Obrigado pela preferencia!')) {
    b.line(l);
  }
  b.feed(4).cut();

  return b.build();
}

export function buildCashClosingEscPos(
  summary: ReportSummary,
  settings: StoreSettings,
): Uint8Array {
  const b = new EscPosBuilder().init();

  b.align('center')
    .bold(true)
    .doubleHeight(true)
    .line('FECHO DE CAIXA')
    .doubleHeight(false)
    .line(settings.storeName || 'CAIXA VERDE')
    .bold(false);

  b.line(`Emitido: ${formatDateTime(new Date().toISOString())}`);
  b.align('left').divider('=');
  b.pair('Periodo:', summary.periodLabel);
  b.pair('Vendas validas:', String(summary.salesCount));
  b.pair('Vendas anuladas:', String(summary.voidedCount));
  b.pair('Artigos vendidos:', String(summary.itemsSold));
  b.divider('-');

  b.pair('Subtotal:', formatMT(summary.subtotal));
  b.pair('Descontos:', `-${formatMT(summary.discounts)}`);
  b.bold(true).pair('TOTAL VENDAS:', formatMT(summary.revenue)).bold(false);
  b.pair('Custo estimado:', formatMT(summary.cost));
  b.bold(true).pair('LUCRO BRUTO:', formatMT(summary.profit)).bold(false);
  b.divider('-');

  b.bold(true).line('METODOS DE PAGAMENTO').bold(false);
  for (const row of summary.paymentBreakdown) {
    b.pair(`${paymentMethodLabel(row.method)} (${row.count})`, formatMT(row.total));
  }

  if (summary.topProducts.length > 0) {
    b.divider('-');
    b.bold(true).line('MAIS VENDIDOS (TOP 5)').bold(false);
    for (const item of summary.topProducts.slice(0, 5)) {
      b.line(`${item.quantity}x ${item.name.slice(0, 26)}`);
      b.pair('  Receita:', formatMT(item.revenue));
    }
  }

  b.divider('=');
  b.align('center').line('Caixa Verde PDV - 58mm');
  b.feed(4).cut();

  return b.build();
}

export function buildTestPrintEscPos(settings: StoreSettings): Uint8Array {
  const b = new EscPosBuilder().init();
  b.align('center')
    .bold(true)
    .doubleHeight(true)
    .line('TESTE DE IMPRESSAO')
    .doubleHeight(false)
    .line(settings.storeName || 'Caixa Verde PDV')
    .bold(false)
    .divider('=')
    .align('left')
    .line('Largura: 58 mm (32 colunas)')
    .line('12345678901234567890123456789012')
    .divider('-')
    .pair('Alinhamento Esq.', 'Dir. OK')
    .pair('Moeda:', '1 250,00 MT')
    .pair('Data:', formatDateTime(new Date().toISOString()))
    .divider('=')
    .align('center')
    .bold(true)
    .line('Impressora pronta a usar!')
    .bold(false)
    .feed(4)
    .cut();
  return b.build();
}
