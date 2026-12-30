import {jsPDF} from 'jspdf';
import type {Sale, StoreSettings} from '../types/pos';
import {
  formatReceiptNumberPadded,
  resolveWarehouseDisplayName,
  translations,
  type BackupPayload,
  type Language,
  type WarehouseSale,
  type WarehouseSettings,
} from '../types/warehouse';
import {
  formatDateTime,
  formatMT,
  formatTimeShort,
  paymentMethodLabel,
  toLocalDateInputValue,
} from '../utils/format';
import type {ReportSummary} from './reports';

function isCapacitorNativePlatform(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as Window & {Capacitor?: {isNativePlatform?: () => boolean}}).Capacitor;
  return Boolean(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
}

function safeDownloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    if (a.parentNode) {
      document.body.removeChild(a);
    }
    URL.revokeObjectURL(url);
  }, 5000);
}

export async function shareOrDownloadPdf(
  doc: jsPDF,
  filename: string,
  title: string,
  preferShare = true,
): Promise<'shared' | 'downloaded'> {
  const blob = doc.output('blob');

  // Inside native Capacitor APK/iOS wrapper, trigger <a download href="blob:"> so native setup
  // saves the PDF via Filesystem.writeFile and opens Share.share immediately.
  if (isCapacitorNativePlatform()) {
    safeDownloadBlob(blob, filename);
    return 'shared';
  }

  if (preferShare && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([blob], filename, {type: 'application/pdf'});
      const canShareFile =
        typeof navigator.canShare !== 'function' || navigator.canShare({files: [file]});
      if (canShareFile) {
        await navigator.share({
          title,
          text: title,
          files: [file],
        });
        return 'shared';
      }
    } catch (err) {
      // If user explicitly cancelled the share sheet, do not force a download
      if (err instanceof Error && err.name === 'AbortError') {
        return 'shared';
      }
    }
  }

  safeDownloadBlob(blob, filename);
  return 'downloaded';
}

export function createSaleReceiptPdf(sale: Sale, settings: StoreSettings): jsPDF {
  // Estimate height dynamically for 58mm thermal roll format
  const baseHeight = 95;
  const itemsHeight = sale.items.length * 11;
  const extraHeight = sale.status === 'voided' ? 18 : 0;
  const docHeight = Math.max(115, baseHeight + itemsHeight + extraHeight);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [58, docHeight],
  });

  const left = 3.5;
  const right = 54.5;
  const center = 29;
  let y = 7;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(settings.storeName || 'Caixa Verde PDV', center, y, {align: 'center'});
  y += 4.2;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  if (settings.address) {
    const addrLines = doc.splitTextToSize(settings.address, 50);
    doc.text(addrLines, center, y, {align: 'center'});
    y += addrLines.length * 3.4;
  }
  if (settings.phone) {
    doc.text(`Tel: ${settings.phone}`, center, y, {align: 'center'});
    y += 3.5;
  }
  if (settings.nuit) {
    doc.text(`NUIT: ${settings.nuit}`, center, y, {align: 'center'});
    y += 3.8;
  }

  doc.setDrawColor(180);
  doc.line(left, y, right, y);
  y += 4;

  if (sale.status === 'voided') {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(185, 28, 28);
    doc.setFontSize(9);
    doc.text('*** RECIBO ANULADO ***', center, y, {align: 'center'});
    y += 4;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    if (sale.voidReason) {
      const reasonLines = doc.splitTextToSize(`Motivo: ${sale.voidReason}`, 50);
      doc.text(reasonLines, left, y);
      y += reasonLines.length * 3.5;
    }
    doc.setTextColor(15, 23, 42);
    doc.line(left, y, right, y);
    y += 3.8;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text('Recibo:', left, y);
  doc.text(sale.receiptNumber, right, y, {align: 'right'});
  y += 3.6;
  doc.text('Data:', left, y);
  doc.text(formatDateTime(sale.createdAt), right, y, {align: 'right'});
  y += 3.2;

  doc.line(left, y, right, y);
  y += 4;

  doc.setFont('helvetica', 'bold');
  doc.text('Artigo', left, y);
  doc.text('Total', right, y, {align: 'right'});
  y += 3.8;

  doc.setFont('helvetica', 'normal');
  for (const item of sale.items) {
    const nameLines = doc.splitTextToSize(item.name, 50);
    doc.text(nameLines, left, y);
    y += nameLines.length * 3.3;
    doc.text(`${item.quantity} x ${formatMT(item.unitPrice)}`, left + 1.5, y);
    doc.text(formatMT(item.lineTotal), right, y, {align: 'right'});
    y += 4.2;
  }

  doc.line(left, y, right, y);
  y += 4;

  doc.text('Subtotal:', left, y);
  doc.text(formatMT(sale.subtotal), right, y, {align: 'right'});
  y += 3.6;

  if (sale.discountAmount > 0) {
    const discLabel =
      sale.discountType === 'percent' ? `Desconto (${sale.discountValue}%):` : 'Desconto:';
    doc.text(discLabel, left, y);
    doc.text(`-${formatMT(sale.discountAmount)}`, right, y, {align: 'right'});
    y += 3.6;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('TOTAL:', left, y + 0.8);
  doc.text(formatMT(sale.total), right, y + 0.8, {align: 'right'});
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.line(left, y, right, y);
  y += 4;

  doc.text('Pagamento:', left, y);
  doc.text(paymentMethodLabel(sale.paymentMethod), right, y, {align: 'right'});
  y += 3.6;

  if (sale.paymentMethod === 'cash') {
    doc.text('Recebido:', left, y);
    doc.text(formatMT(sale.amountReceived), right, y, {align: 'right'});
    y += 3.6;
    doc.text('Troco:', left, y);
    doc.text(formatMT(sale.change), right, y, {align: 'right'});
    y += 4;
  } else if (sale.paymentReference) {
    doc.text('Referência:', left, y);
    doc.text(sale.paymentReference, right, y, {align: 'right'});
    y += 4;
  }

  doc.line(left, y, right, y);
  y += 4.5;

  doc.setFontSize(7.5);
  const footerLines = doc.splitTextToSize(
    settings.receiptFooter || 'Obrigado pela sua preferência!',
    50,
  );
  doc.text(footerLines, center, y, {align: 'center'});

  return doc;
}

export function createCashClosingPdf(summary: ReportSummary, settings: StoreSettings): jsPDF {
  const topCount = Math.min(8, summary.topProducts.length);
  const docHeight = Math.max(125, 108 + topCount * 7);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [58, docHeight],
  });

  const left = 3.5;
  const right = 54.5;
  const center = 29;
  let y = 7;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('FECHO DE CAIXA', center, y, {align: 'center'});
  y += 4.2;
  doc.setFontSize(8.5);
  doc.text(settings.storeName || 'Caixa Verde PDV', center, y, {align: 'center'});
  y += 3.8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text(`Emitido: ${formatDateTime(new Date().toISOString())}`, center, y, {align: 'center'});
  y += 3.5;

  doc.setDrawColor(180);
  doc.line(left, y, right, y);
  y += 4;

  doc.text('Período:', left, y);
  doc.text(summary.periodLabel, right, y, {align: 'right'});
  y += 3.6;
  doc.text('Vendas válidas:', left, y);
  doc.text(String(summary.salesCount), right, y, {align: 'right'});
  y += 3.6;
  doc.text('Vendas anuladas:', left, y);
  doc.text(String(summary.voidedCount), right, y, {align: 'right'});
  y += 3.6;
  doc.text('Artigos vendidos:', left, y);
  doc.text(String(summary.itemsSold), right, y, {align: 'right'});
  y += 3.4;

  doc.line(left, y, right, y);
  y += 4;

  doc.text('Subtotal:', left, y);
  doc.text(formatMT(summary.subtotal), right, y, {align: 'right'});
  y += 3.6;
  doc.text('Descontos:', left, y);
  doc.text(`-${formatMT(summary.discounts)}`, right, y, {align: 'right'});
  y += 3.8;

  doc.setFont('helvetica', 'bold');
  doc.text('TOTAL VENDAS:', left, y);
  doc.text(formatMT(summary.revenue), right, y, {align: 'right'});
  y += 3.8;
  doc.setFont('helvetica', 'normal');
  doc.text('Custo estimado:', left, y);
  doc.text(formatMT(summary.cost), right, y, {align: 'right'});
  y += 3.8;
  doc.setFont('helvetica', 'bold');
  doc.text('LUCRO BRUTO:', left, y);
  doc.text(formatMT(summary.profit), right, y, {align: 'right'});
  y += 3.8;

  doc.setFont('helvetica', 'normal');
  doc.line(left, y, right, y);
  y += 4;

  doc.setFont('helvetica', 'bold');
  doc.text('MÉTODOS DE PAGAMENTO', left, y);
  y += 3.8;
  doc.setFont('helvetica', 'normal');
  for (const row of summary.paymentBreakdown) {
    doc.text(`${paymentMethodLabel(row.method)} (${row.count})`, left, y);
    doc.text(formatMT(row.total), right, y, {align: 'right'});
    y += 3.6;
  }

  if (summary.topProducts.length > 0) {
    y += 1;
    doc.line(left, y, right, y);
    y += 4;
    doc.setFont('helvetica', 'bold');
    doc.text('MAIS VENDIDOS', left, y);
    y += 3.8;
    doc.setFont('helvetica', 'normal');
    for (const item of summary.topProducts.slice(0, 8)) {
      doc.text(`${item.quantity}x ${item.name.slice(0, 26)}`, left, y);
      y += 3.2;
      doc.text(formatMT(item.revenue), right, y, {align: 'right'});
      y += 3.6;
    }
  }

  return doc;
}

export function createReportA4Pdf(summary: ReportSummary, settings: StoreSettings): jsPDF {
  const doc = new jsPDF({orientation: 'portrait', unit: 'mm', format: 'a4'});
  const margin = 16;
  const pageWidth = 210;
  const right = pageWidth - margin;
  let y = 18;

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 122, 82);
  doc.text(settings.storeName || 'Caixa Verde PDV', margin, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Emitido em ${formatDateTime(new Date().toISOString())}`, right, y, {align: 'right'});
  y += 7;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(`Relatório de Vendas — ${summary.periodLabel}`, margin, y);
  y += 4;

  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, right, y);
  y += 9;

  // KPIs block
  const kpis = [
    ['Total de Vendas', formatMT(summary.revenue), `${summary.salesCount} vendas concluídas`],
    ['Lucro Bruto', formatMT(summary.profit), `Margem: ${summary.marginPercent.toFixed(1)}%`],
    ['Custo das Vendas', formatMT(summary.cost), `Ticket médio: ${formatMT(summary.averageTicket)}`],
    ['Descontos / Anuladas', formatMT(summary.discounts), `${summary.voidedCount} anuladas (excluídas)`],
  ];

  const colW = (pageWidth - margin * 2 - 9) / 2;
  for (let i = 0; i < kpis.length; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = margin + col * (colW + 9);
    const boxY = y + row * 22;

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, boxY, colW, 18, 2.5, 2.5, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(kpis[i][0], x + 4, boxY + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(kpis[i][1], x + 4, boxY + 11.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(kpis[i][2], x + 4, boxY + 15.8);
  }
  y += 50;

  // Payment Methods
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Métodos de Pagamento', margin, y);
  y += 6;

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(71, 85, 105);
  doc.text('Método', margin, y);
  doc.text('Vendas', margin + 65, y, {align: 'right'});
  doc.text('Percentagem', margin + 105, y, {align: 'right'});
  doc.text('Total (MT)', right, y, {align: 'right'});
  y += 2.5;
  doc.line(margin, y, right, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  for (const row of summary.paymentBreakdown) {
    doc.text(paymentMethodLabel(row.method), margin, y);
    doc.text(String(row.count), margin + 65, y, {align: 'right'});
    doc.text(`${row.percentage.toFixed(1)}%`, margin + 105, y, {align: 'right'});
    doc.text(formatMT(row.total), right, y, {align: 'right'});
    y += 6;
  }

  y += 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Produtos Mais Vendidos', margin, y);
  y += 6;

  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Produto', margin, y);
  doc.text('Qtd', margin + 95, y, {align: 'right'});
  doc.text('Receita', margin + 130, y, {align: 'right'});
  doc.text('Custo', margin + 156, y, {align: 'right'});
  doc.text('Lucro', right, y, {align: 'right'});
  y += 2.5;
  doc.line(margin, y, right, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  if (summary.topProducts.length === 0) {
    doc.text('Sem vendas concluídas neste período.', margin, y);
  } else {
    for (const prod of summary.topProducts) {
      if (y > 275) {
        doc.addPage();
        y = 20;
      }
      doc.text(prod.name.slice(0, 42), margin, y);
      doc.text(String(prod.quantity), margin + 95, y, {align: 'right'});
      doc.text(formatMT(prod.revenue), margin + 130, y, {align: 'right'});
      doc.text(formatMT(prod.cost), margin + 156, y, {align: 'right'});
      doc.text(formatMT(prod.profit), right, y, {align: 'right'});
      y += 5.8;
    }
  }

  return doc;
}

function escapeCsvCell(val: string | number): string {
  const str = String(val ?? '');
  if (str.includes(';') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportReportCsv(summary: ReportSummary, salesInPeriod: Sale[]) {
  const rows: string[][] = [
    ['Relatório de Vendas', summary.periodLabel],
    ['Vendas Concluídas', String(summary.salesCount)],
    ['Vendas Anuladas (excluídas dos totais)', String(summary.voidedCount)],
    ['Total Vendas (MT)', summary.revenue.toFixed(2)],
    ['Custo Total (MT)', summary.cost.toFixed(2)],
    ['Lucro Bruto (MT)', summary.profit.toFixed(2)],
    ['Descontos (MT)', summary.discounts.toFixed(2)],
    [],
    ['MÉTODOS DE PAGAMENTO'],
    ['Método', 'Qtd Vendas', 'Total (MT)', 'Percentagem (%)'],
    ...summary.paymentBreakdown.map((p) => [
      paymentMethodLabel(p.method),
      String(p.count),
      p.total.toFixed(2),
      p.percentage.toFixed(1),
    ]),
    [],
    ['PRODUTOS MAIS VENDIDOS'],
    ['Produto', 'Categoria', 'Quantidade', 'Receita (MT)', 'Custo (MT)', 'Lucro (MT)'],
    ...summary.topProducts.map((p) => [
      p.name,
      p.category,
      String(p.quantity),
      p.revenue.toFixed(2),
      p.cost.toFixed(2),
      p.profit.toFixed(2),
    ]),
    [],
    ['LISTA DE VENDAS NO PERÍODO'],
    [
      'Recibo',
      'Data',
      'Estado',
      'Método',
      'Referência',
      'Subtotal (MT)',
      'Desconto (MT)',
      'Total (MT)',
      'Custo (MT)',
      'Lucro (MT)',
      'Motivo Anulação',
    ],
    ...salesInPeriod.map((s) => [
      s.receiptNumber,
      formatDateTime(s.createdAt),
      s.status === 'completed' ? 'Concluída' : 'Anulada',
      paymentMethodLabel(s.paymentMethod),
      s.paymentReference || '',
      s.subtotal.toFixed(2),
      s.discountAmount.toFixed(2),
      s.total.toFixed(2),
      s.totalCost.toFixed(2),
      s.profit.toFixed(2),
      s.voidReason || '',
    ]),
  ];

  const csvContent =
    '\uFEFF' + rows.map((row) => row.map(escapeCsvCell).join(';')).join('\r\n');
  const blob = new Blob([csvContent], {type: 'text/csv;charset=utf-8;'});
  const stamp = toLocalDateInputValue(new Date());
  safeDownloadBlob(blob, `relatorio-caixa-verde-${stamp}.csv`);
}

interface SaleWithOptionalDelivery extends WarehouseSale {
  deliveryStatus?: string;
  estadoEntrega?: string;
  deliveryState?: string;
}

function getOptionalDeliveryStatus(sale: WarehouseSale): string | null {
  const ext = sale as SaleWithOptionalDelivery;
  const raw = ext.deliveryStatus ?? ext.estadoEntrega ?? ext.deliveryState;
  if (typeof raw === 'string' && raw.trim()) {
    return raw.trim();
  }
  return null;
}

export function createDailyWarehouseReportPdf(options: {
  displayDate: string;
  sales: WarehouseSale[];
  settings: WarehouseSettings;
  lang: Language;
}): jsPDF {
  const {displayDate, sales, settings, lang} = options;
  const t = translations[lang] || translations.pt;
  const warehouseName = resolveWarehouseDisplayName(settings, lang);

  const sortedSales = [...sales].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );

  const validSales = sortedSales.filter((s) => s.status !== 'voided');
  const voidedSales = sortedSales.filter((s) => s.status === 'voided');
  const totalValidUnits = validSales.reduce(
    (sum, s) => sum + s.items.reduce((acc, item) => acc + item.quantity, 0),
    0,
  );

  const doc = new jsPDF({orientation: 'portrait', unit: 'mm', format: 'a4'});
  const margin = 15;
  const pageWidth = 210;
  const pageHeight = 297;
  const right = pageWidth - margin;
  const contentWidth = pageWidth - margin * 2;
  let y = 16;

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > pageHeight - 16) {
      doc.addPage();
      y = 16;
    }
  };

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(15, 122, 82);
  doc.text(`CAIXA VERDE · ${warehouseName}`, margin, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `${t.dailyReportIssuedAt} ${formatDateTime(new Date().toISOString())}`,
    right,
    y,
    {align: 'right'},
  );
  y += 6.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(`${t.dailyReportTitle} — ${displayDate}`, margin, y);
  y += 4;

  doc.setDrawColor(203, 213, 225);
  doc.line(margin, y, right, y);
  y += 7;

  // Summary KPI boxes (units & receipts only — NO prices)
  const boxGap = 4;
  const boxW = (contentWidth - boxGap * 2) / 3;
  const summaryBoxes = [
    {label: t.dailyReportValidReceipts, value: String(validSales.length)},
    {label: t.dailyReportTotalUnits, value: `${totalValidUnits} ${t.unitShort}`},
    {label: t.dailyReportVoidedReceipts, value: String(voidedSales.length)},
  ];

  summaryBoxes.forEach((box, idx) => {
    const x = margin + idx * (boxW + boxGap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, y, boxW, 16, 2, 2, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(box.label, x + 3.5, y + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(box.value, x + 3.5, y + 12.2);
  });

  y += 22;

  if (sortedSales.length === 0) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, y, contentWidth, 24, 2.5, 2.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(71, 85, 105);
    doc.text(t.dailyReportNoSales, pageWidth / 2, y + 13.5, {align: 'center'});
    y += 30;
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`${t.sectionReceipts} (${sortedSales.length})`, margin, y);
    y += 5;

    for (const sale of sortedSales) {
      const receiptBig = formatReceiptNumberPadded(sale.receiptNumber, sale.sequenceNumber);
      const timeText = formatTimeShort(sale.createdAt);
      const isVoided = sale.status === 'voided';
      const deliveryStatus = getOptionalDeliveryStatus(sale);
      const receiptUnits = sale.items.reduce((sum, i) => sum + i.quantity, 0);

      // Estimate card height so it avoids awkward splits
      const estimatedItemLines = sale.items.reduce((sum, item) => {
        const lines = doc.splitTextToSize(item.name, contentWidth - 36) as string[];
        return sum + Math.max(1, lines.length);
      }, 0);
      const estimatedHeight = 18 + estimatedItemLines * 4.5 + (deliveryStatus || isVoided ? 5 : 0);
      ensureSpace(Math.min(estimatedHeight, 60));

      // Receipt header bar
      doc.setFillColor(isVoided ? 254 : 241, isVoided ? 242 : 245, isVoided ? 242 : 249);
      doc.setDrawColor(isVoided ? 252 : 226, isVoided ? 165 : 232, isVoided ? 165 : 240);
      doc.roundedRect(margin, y, contentWidth, 8.5, 1.5, 1.5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(isVoided ? 185 : 15, isVoided ? 28 : 122, isVoided ? 28 : 82);
      doc.text(`${t.receiptNoShort} ${receiptBig}`, margin + 3, y + 5.6);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      doc.text(`${sale.receiptNumber} · ${timeText}`, margin + 48, y + 5.6);

      const statusLabel = isVoided ? t.dailyReportStatusVoided : t.dailyReportStatusValid;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(isVoided ? 185 : 15, isVoided ? 28 : 23, isVoided ? 28 : 42);
      doc.text(statusLabel, right - 3, y + 5.6, {align: 'right'});

      y += 11;

      if (deliveryStatus) {
        ensureSpace(6);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(51, 65, 85);
        doc.text(`${t.dailyReportDeliveryStatus}: ${deliveryStatus}`, margin + 3, y);
        y += 4.6;
      }

      if (isVoided && sale.voidReason) {
        ensureSpace(6);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(185, 28, 28);
        const reasonLines = doc.splitTextToSize(
          `${t.reasonLabel}: ${sale.voidReason}`,
          contentWidth - 6,
        ) as string[];
        doc.text(reasonLines, margin + 3, y);
        y += reasonLines.length * 4;
      }

      // Column subheader
      ensureSpace(6);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(t.productCol, margin + 3, y);
      doc.text(t.qtyCol, right - 3, y, {align: 'right'});
      y += 1.8;
      doc.setDrawColor(226, 232, 240);
      doc.line(margin + 3, y, right - 3, y);
      y += 4;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(15, 23, 42);
      for (const item of sale.items) {
        const nameLines = doc.splitTextToSize(item.name, contentWidth - 36) as string[];
        ensureSpace(nameLines.length * 4.4 + 2);
        doc.text(nameLines, margin + 3, y);
        doc.setFont('helvetica', 'bold');
        doc.text(`${item.quantity} ${t.unitShort}`, right - 3, y, {align: 'right'});
        doc.setFont('helvetica', 'normal');
        y += nameLines.length * 4.4;
      }

      // Receipt unit total
      ensureSpace(7);
      doc.setDrawColor(226, 232, 240);
      doc.line(margin + 3, y, right - 3, y);
      y += 4;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(51, 65, 85);
      doc.text(`${t.dailyReportReceiptTotalUnits}:`, margin + 3, y);
      doc.text(`${receiptUnits} ${t.unitShort}`, right - 3, y, {align: 'right'});
      y += 7;
    }

    // Grand total block
    ensureSpace(14);
    doc.setFillColor(238, 249, 244);
    doc.setDrawColor(173, 227, 203);
    doc.roundedRect(margin, y, contentWidth, 11, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 122, 82);
    doc.text(t.dailyReportTotalUnits, margin + 4, y + 7);
    doc.text(`${totalValidUnits} ${t.unitShort}`, right - 4, y + 7, {align: 'right'});
  }

  // Page numbers
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `${t.dailyReportPage} ${p} ${t.dailyReportOf} ${pageCount}`,
      pageWidth / 2,
      pageHeight - 8,
      {align: 'center'},
    );
  }

  return doc;
}

const BACKUP_MARKER_START = 'CAIXA_VERDE_BACKUP_V1:';
const BACKUP_MARKER_END = ':END_CAIXA_VERDE_BACKUP_V1';

function encodeUtf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function decodeBase64ToUtf8(base64: string): string {
  const clean = base64.replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

export function createBackupPdf(payload: BackupPayload, lang: Language): jsPDF {
  const t = translations[lang] || translations.pt;
  const warehouseName = resolveWarehouseDisplayName(payload.settings, lang);
  const doc = new jsPDF({orientation: 'portrait', unit: 'mm', format: 'a4'});

  const margin = 15;
  const pageWidth = 210;
  const pageHeight = 297;
  const right = pageWidth - margin;
  const contentWidth = pageWidth - margin * 2;
  let y = 16;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 16) {
      doc.addPage();
      y = 16;
    }
  };

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(15, 122, 82);
  doc.text(`CAIXA VERDE · ${warehouseName}`, margin, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(formatDateTime(payload.exportedAt), right, y, {align: 'right'});
  y += 6.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(
    lang === 'en' ? 'Backup Copy (Restorable PDF)' : 'Cópia de Segurança (PDF Restaurável)',
    margin,
    y,
  );
  y += 4;

  doc.setDrawColor(203, 213, 225);
  doc.line(margin, y, right, y);
  y += 7;

  // Summary boxes
  const boxGap = 4;
  const boxW = (contentWidth - boxGap * 2) / 3;
  const kpis = [
    {label: t.productsTitle, value: String(payload.products.length)},
    {label: t.sectionReceipts, value: String(payload.sales.length)},
    {
      label: lang === 'en' ? 'History logs' : 'Registos de histórico',
      value: String(payload.auditLogs.length),
    },
  ];
  kpis.forEach((box, idx) => {
    const x = margin + idx * (boxW + boxGap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, y, boxW, 16, 2, 2, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(box.label, x + 3.5, y + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(box.value, x + 3.5, y + 12.2);
  });
  y += 22;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const note =
    lang === 'en'
      ? 'This PDF contains the full offline backup embedded inside its metadata. Use "Import Backup (PDF)" in Settings to restore.'
      : 'Este PDF contém a cópia de segurança completa incorporada nos metadados. Use "Importar Cópia (PDF)" nas Definições para restaurar.';
  const noteLines = doc.splitTextToSize(note, contentWidth) as string[];
  doc.text(noteLines, margin, y);
  y += noteLines.length * 4 + 4;

  // Products table (no prices)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`${t.productsTitle} (${payload.products.length})`, margin, y);
  y += 5;

  if (payload.products.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(lang === 'en' ? 'No products.' : 'Sem produtos.', margin, y);
    y += 6;
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(t.productCol, margin, y);
    doc.text(lang === 'en' ? 'Category' : 'Categoria', margin + 88, y);
    doc.text(t.availableStock, right - 22, y, {align: 'right'});
    doc.text(lang === 'en' ? 'Status' : 'Estado', right, y, {align: 'right'});
    y += 1.8;
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y, right, y);
    y += 4;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    for (const p of payload.products) {
      const nameLines = doc.splitTextToSize(p.name, 84) as string[];
      ensureSpace(nameLines.length * 4 + 2);
      doc.text(nameLines, margin, y);
      doc.text((p.category || '').slice(0, 22), margin + 88, y);
      doc.text(`${p.stock} ${t.unitShort}`, right - 22, y, {align: 'right'});
      doc.text(
        p.active ? (lang === 'en' ? 'Active' : 'Activo') : (lang === 'en' ? 'Archived' : 'Arquivado'),
        right,
        y,
        {align: 'right'},
      );
      y += nameLines.length * 4 + 0.6;
    }
  }

  y += 5;
  ensureSpace(14);

  // Sales summary table (no prices)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`${t.sectionReceipts} (${payload.sales.length})`, margin, y);
  y += 5;

  if (payload.sales.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(t.dailyReportNoSales, margin, y);
    y += 6;
  } else {
    const sorted = [...payload.sales].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    for (const s of sorted) {
      const itemsText = s.items.map((i) => `${i.quantity}x ${i.name}`).join(', ');
      const lines = doc.splitTextToSize(itemsText, contentWidth - 6) as string[];
      ensureSpace(6 + lines.length * 3.8);

      const bigNum = formatReceiptNumberPadded(s.receiptNumber, s.sequenceNumber);
      const statusLabel =
        s.status === 'voided' ? t.dailyReportStatusVoided : t.dailyReportStatusValid;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(s.status === 'voided' ? 185 : 15, s.status === 'voided' ? 28 : 122, s.status === 'voided' ? 28 : 82);
      doc.text(`${t.receiptNoShort} ${bigNum} · ${formatDateTime(s.createdAt)}`, margin, y);
      doc.setTextColor(s.status === 'voided' ? 185 : 51, s.status === 'voided' ? 28 : 65, s.status === 'voided' ? 28 : 85);
      doc.text(statusLabel, right, y, {align: 'right'});
      y += 3.8;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(51, 65, 85);
      doc.text(lines, margin + 3, y);
      y += lines.length * 3.7 + 2;
    }
  }

  // Page numbers
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `${t.dailyReportPage} ${p} ${t.dailyReportOf} ${pageCount}`,
      pageWidth / 2,
      pageHeight - 8,
      {align: 'center'},
    );
  }

  // Embed exact lossless BackupPayload inside valid XMP XML metadata stream (stays inside xref/%%EOF)
  const serialized = JSON.stringify(payload);
  const b64 = encodeUtf8ToBase64(serialized);
  const xmp = `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:cvb="urn:caixaverde:backup:v1"><cvb:payload>${BACKUP_MARKER_START}${b64}${BACKUP_MARKER_END}</cvb:payload></rdf:Description></rdf:RDF></x:xmpmeta>`;
  doc.addMetadata(xmp, true);

  return doc;
}

export async function extractBackupDataFromPdf(file: File): Promise<unknown> {
  const buffer = await file.arrayBuffer();
  const raw = new TextDecoder('latin1').decode(buffer);

  const startIdx = raw.indexOf(BACKUP_MARKER_START);
  if (startIdx < 0) {
    throw new Error(
      'Este ficheiro PDF não contém uma cópia de segurança válida do Caixa Verde.',
    );
  }

  const dataStart = startIdx + BACKUP_MARKER_START.length;
  const endIdx = raw.indexOf(BACKUP_MARKER_END, dataStart);
  if (endIdx < 0) {
    throw new Error('Os dados de cópia de segurança neste PDF estão incompletos ou corrompidos.');
  }

  const base64Payload = raw.slice(dataStart, endIdx);
  const jsonText = decodeBase64ToUtf8(base64Payload);
  return JSON.parse(jsonText);
}
