import {jsPDF} from 'jspdf';
import type {Sale, StoreSettings} from '../types/pos';
import {
  formatDateTime,
  formatMT,
  paymentMethodLabel,
  toLocalDateInputValue,
} from '../utils/format';
import type {ReportSummary} from './reports';

function safeDownloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 500);
}

export async function shareOrDownloadPdf(
  doc: jsPDF,
  filename: string,
  title: string,
  preferShare = true,
): Promise<'shared' | 'downloaded'> {
  const blob = doc.output('blob');

  if (preferShare && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([blob], filename, {type: 'application/pdf'});
      if (typeof navigator.canShare === 'function' && navigator.canShare({files: [file]})) {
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
