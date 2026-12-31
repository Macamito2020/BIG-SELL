import React, {useState} from 'react';
import {AlertCircle, CheckCircle2, Download, Printer, Share2, X} from 'lucide-react';
import {jsPDF} from 'jspdf';
import {
  normalizeReceiptFontSize,
  normalizeReceiptTemplate,
  translations,
  type Language,
  type WarehouseSale,
  type WarehouseSettings,
} from '../types/warehouse';
import {detectCapabilities} from '../utils/capabilities';
import {bluetoothPrinter} from '../services/bluetoothPrinter';
import {buildWarehouseReceiptRasterEscPos} from '../services/warehouseEscpos';
import {
  buildReceiptViewData,
  getReceiptFontSizeScale,
  getReceiptTemplateMeta,
} from '../services/receiptTemplates';
import {shareOrDownloadPdf} from '../services/pdfService';
import {ReceiptPreviewCard} from './ReceiptPreviewCard';

interface ReceiptModalProps {
  sale: WarehouseSale | null;
  settings: WarehouseSettings;
  isNewSale?: boolean;
  onClose: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  onProductClick?: (productId: number) => void;
  lang: Language;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  sale,
  settings,
  isNewSale = false,
  onClose,
  onNotify,
  onProductClick,
  lang,
}) => {
  const [printing, setPrinting] = useState(false);
  const [sharingPdf, setSharingPdf] = useState(false);
  const [printerError, setPrinterError] = useState<string | null>(null);

  const caps = detectCapabilities();
  const t = translations[lang] || translations.pt;

  if (!sale) return null;

  const activeTemplate = normalizeReceiptTemplate(settings.receiptTemplate);
  const activeFontSize = normalizeReceiptFontSize(settings.receiptFontSize);
  const meta = getReceiptTemplateMeta(activeTemplate);
  const sizeScale = getReceiptFontSizeScale(activeFontSize);
  const data = buildReceiptViewData(sale, settings, lang, !isNewSale);

  const handleBluetoothPrint = async () => {
    setPrinterError(null);
    setPrinting(true);
    try {
      const payload = await buildWarehouseReceiptRasterEscPos(
        sale,
        settings,
        lang,
        !isNewSale,
        activeTemplate,
        activeFontSize,
      );
      await bluetoothPrinter.writeBytes(payload, {chunkDelayMs: 8});
      onNotify(`${data.receiptNum} ${t.receiptSentToPrinter}`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : t.receiptPdfError;
      setPrinterError(msg);
      onNotify(msg, 'error');
    } finally {
      setPrinting(false);
    }
  };

  const renderTemplatePdf = (doc: jsPDF, draw: boolean): number => {
    const pageWidth = 58;
    const marginX = 3;
    const left = marginX;
    const right = pageWidth - marginX;
    const contentWidth = right - left;
    const center = pageWidth / 2;
    const pdfFont = meta.pdfFont;

    const pt = (base: number) => base * sizeScale;
    const lh = (fontPt: number, mult = 1.24) => fontPt * 0.3528 * mult;

    let y = 3.2;

    const drawTextLines = (
      text: string,
      opts: {
        size: number;
        style?: 'normal' | 'bold';
        align?: 'left' | 'center' | 'right';
        x?: number;
        maxWidth?: number;
        color?: [number, number, number];
        gapAfter?: number;
      },
    ) => {
      const sizePt = pt(opts.size);
      const style = opts.style ?? 'normal';
      const align = opts.align ?? 'left';
      const x = opts.x ?? (align === 'center' ? center : align === 'right' ? right : left);
      doc.setFont(pdfFont, style);
      doc.setFontSize(sizePt);
      const lines = doc.splitTextToSize(text, opts.maxWidth ?? contentWidth) as string[];
      const lineStep = lh(sizePt);
      if (draw) {
        if (opts.color) {
          doc.setTextColor(opts.color[0], opts.color[1], opts.color[2]);
        } else {
          doc.setTextColor(0, 0, 0);
        }
        lines.forEach((ln, idx) => {
          doc.text(ln, x, y + lineStep * 0.78 + idx * lineStep, {align});
        });
        doc.setTextColor(0, 0, 0);
      }
      y += lines.length * lineStep + (opts.gapAfter ?? 0);
    };

    const drawPairRow = (
      leftText: string,
      rightText: string,
      opts: {
        size: number;
        leftStyle?: 'normal' | 'bold';
        rightStyle?: 'normal' | 'bold';
        gapAfter?: number;
      },
    ) => {
      const sizePt = pt(opts.size);
      const lStyle = opts.leftStyle ?? 'normal';
      const rStyle = opts.rightStyle ?? lStyle;
      doc.setFont(pdfFont, rStyle);
      doc.setFontSize(sizePt);
      const rw = doc.getTextWidth(rightText);
      const leftMaxW = Math.max(18, contentWidth - rw - 2.2);
      doc.setFont(pdfFont, lStyle);
      const leftLines = doc.splitTextToSize(leftText, leftMaxW) as string[];
      const lineStep = lh(sizePt);
      if (draw) {
        doc.setTextColor(0, 0, 0);
        leftLines.forEach((ln, idx) => {
          doc.text(ln, left, y + lineStep * 0.78 + idx * lineStep, {align: 'left'});
        });
        doc.setFont(pdfFont, rStyle);
        doc.text(rightText, right, y + lineStep * 0.78, {align: 'right'});
      }
      y += leftLines.length * lineStep + (opts.gapAfter ?? 0);
    };

    const drawColumnRow = (
      col1: string,
      col1W: number,
      col2: string,
      col3: string,
      col3W: number,
      opts: {
        size: number;
        s1?: 'normal' | 'bold';
        s2?: 'normal' | 'bold';
        s3?: 'normal' | 'bold';
        gapAfter?: number;
      },
    ) => {
      const sizePt = pt(opts.size);
      const lineStep = lh(sizePt);
      const col2X = left + col1W + 1.2;
      const col2MaxW = Math.max(16, contentWidth - col1W - col3W - 2.4);
      doc.setFont(pdfFont, opts.s2 ?? 'normal');
      doc.setFontSize(sizePt);
      const nameLines = doc.splitTextToSize(col2, col2MaxW) as string[];
      if (draw) {
        doc.setTextColor(0, 0, 0);
        doc.setFont(pdfFont, opts.s1 ?? 'normal');
        doc.text(col1, left, y + lineStep * 0.78, {align: 'left'});
        doc.setFont(pdfFont, opts.s2 ?? 'normal');
        nameLines.forEach((ln, idx) => {
          doc.text(ln, col2X, y + lineStep * 0.78 + idx * lineStep, {align: 'left'});
        });
        if (col3) {
          doc.setFont(pdfFont, opts.s3 ?? 'normal');
          doc.text(col3, right, y + lineStep * 0.78, {align: 'right'});
        }
      }
      y += nameLines.length * lineStep + (opts.gapAfter ?? 0);
    };

    const drawDivider = (kind: 'dashed' | 'solid' | 'double' | 'dotted', pad = 1.6) => {
      y += pad;
      if (draw) {
        doc.setDrawColor(0, 0, 0);
        if (kind === 'dashed') {
          doc.setLineWidth(0.3);
          doc.setLineDashPattern([1, 0.7], 0);
          doc.line(left, y, right, y);
          doc.setLineDashPattern([], 0);
        } else if (kind === 'dotted') {
          doc.setLineWidth(0.28);
          doc.setLineDashPattern([0.45, 0.65], 0);
          doc.line(left, y, right, y);
          doc.setLineDashPattern([], 0);
        } else if (kind === 'double') {
          doc.setLineWidth(0.28);
          doc.line(left, y, right, y);
          doc.line(left, y + 0.9, right, y + 0.9);
        } else {
          doc.setLineWidth(0.32);
          doc.line(left, y, right, y);
        }
      }
      y += (kind === 'double' ? 0.9 : 0) + pad;
    };

    const drawLabeledDash = (label: string, size: number) => {
      const sizePt = pt(size);
      doc.setFont(pdfFont, 'normal');
      doc.setFontSize(sizePt);
      const tw = doc.getTextWidth(label);
      const midY = y + 1.8;
      if (draw) {
        doc.setDrawColor(0, 0, 0);
        doc.setLineWidth(0.28);
        doc.setLineDashPattern([1, 0.7], 0);
        const gapHalf = tw / 2 + 1.5;
        if (center - gapHalf > left) {
          doc.line(left, midY, center - gapHalf, midY);
        }
        if (center + gapHalf < right) {
          doc.line(center + gapHalf, midY, right, midY);
        }
        doc.setLineDashPattern([], 0);
        doc.setTextColor(40, 40, 40);
        doc.text(label, center, midY + 0.9, {align: 'center'});
        doc.setTextColor(0, 0, 0);
      }
      y += 4.0;
    };

    const drawStatusIfNeeded = (size: number) => {
      if (data.isVoided) {
        y += 0.8;
        drawTextLines(`*** ${t.voidedReceiptBanner} ***`, {
          size,
          style: 'bold',
          align: 'center',
          color: [185, 28, 28],
        });
        if (data.voidReason) {
          drawTextLines(`${t.reasonLabel}: ${data.voidReason}`, {
            size: Math.max(6.2, size - 0.8),
            align: 'center',
            color: [185, 28, 28],
          });
        }
        y += 0.8;
      } else if (data.isReprint) {
        y += 0.6;
        drawTextLines(t.reprintNotice, {
          size: Math.max(6.2, size - 0.5),
          style: 'bold',
          align: 'center',
          color: [65, 65, 65],
        });
        y += 0.6;
      }
    };

    // =========================================================================
    // 1. CAFÉ
    // =========================================================================
    if (activeTemplate === 'cafe') {
      drawTextLines(data.warehouseName, {size: 10.6, style: 'bold', align: 'center'});
      if (data.address) drawTextLines(data.address, {size: 7.6, align: 'center', color: [40, 40, 40]});
      if (data.phone) drawTextLines(`${t.phoneLabel}: ${data.phone}`, {size: 7.6, align: 'center', color: [40, 40, 40]});
      y += 1.2;
      drawPairRow(data.operator, data.register, {size: 7.5});
      drawDivider('dashed', 1.4);
      drawTextLines(`${t.receiptNoShort} ${data.receiptNum}`, {size: 8.8, style: 'bold', align: 'center'});
      drawTextLines(data.dateTimeStr, {size: 7.6, align: 'center', color: [45, 45, 45]});
      drawStatusIfNeeded(7.6);
      drawDivider('dashed', 1.4);
      for (const item of sale.items) {
        drawColumnRow(String(item.quantity), 7.2, item.name, '', 0, {
          size: 8.4,
          s1: 'bold',
          s2: 'normal',
          gapAfter: 0.7,
        });
      }
      drawDivider('dotted', 1.1);
      drawPairRow(t.totalUnitsLabel, String(data.totalUnits), {
        size: 8.8,
        leftStyle: 'bold',
        rightStyle: 'bold',
      });
      drawLabeledDash(t.cafeClosedDivider, 7.2);
      drawTextLines(data.footerText, {size: 7.4, align: 'center', color: [45, 45, 45]});
      return y + 2.5;
    }

    // =========================================================================
    // 2. LOJA
    // =========================================================================
    if (activeTemplate === 'loja') {
      drawTextLines(data.warehouseName, {size: 10.8, style: 'bold', align: 'center'});
      if (data.address) drawTextLines(data.address, {size: 7.4, align: 'center', color: [50, 50, 50]});
      if (data.phone) drawTextLines(data.phone, {size: 7.4, align: 'center', color: [50, 50, 50]});
      y += 1.2;
      drawTextLines(t.lojaReceiptTitle, {size: 9.8, style: 'bold', align: 'center'});
      drawTextLines(data.dateTimeStr, {size: 7.4, align: 'center', color: [55, 55, 55]});
      drawStatusIfNeeded(7.6);
      y += 1.5;
      drawTextLines(`${t.receiptNoShort}: ${data.receiptNum}`, {size: 7.9});
      drawTextLines(`${t.registerLabel}: ${data.register}`, {size: 7.9});
      drawTextLines(`${t.operatorLabel}: ${data.operator}`, {size: 7.9});
      y += 1.4;
      drawPairRow(t.lojaItemsCol, t.lojaQtyCol, {
        size: 8.0,
        leftStyle: 'bold',
        rightStyle: 'bold',
      });
      drawDivider('solid', 1.0);
      for (const item of sale.items) {
        drawPairRow(item.name, String(item.quantity), {
          size: 8.0,
          leftStyle: 'normal',
          rightStyle: 'bold',
          gapAfter: 0.8,
        });
      }
      drawDivider('solid', 1.0);
      drawPairRow(t.totalUnitsLabel, String(data.totalUnits), {
        size: 8.4,
        leftStyle: 'bold',
        rightStyle: 'bold',
      });
      drawDivider('solid', 1.4);
      drawTextLines(data.footerText, {size: 7.4, align: 'center', color: [45, 45, 45]});
      return y + 2.5;
    }

    // =========================================================================
    // 3. RESTAURANTE
    // =========================================================================
    if (activeTemplate === 'restaurante') {
      drawTextLines(data.warehouseName, {size: 8.9, style: 'bold', align: 'center'});
      if (data.address) drawTextLines(data.address, {size: 6.9, align: 'center', color: [40, 40, 40]});
      if (data.phone) drawTextLines(`${t.phoneLabel}: ${data.phone}`, {size: 6.9, align: 'center', color: [40, 40, 40]});
      y += 1.0;
      drawTextLines(`${t.orderLabel} ${data.receiptNum}`, {size: 9.2, style: 'bold', align: 'center'});
      drawStatusIfNeeded(7.0);
      y += 1.0;
      drawTextLines(`${t.dateAndTime}: ${data.dateStr} ${data.timeStr}`, {size: 6.8});
      drawPairRow(`${t.operatorLabel}: ${data.operator}`, data.register, {size: 6.8});
      drawDivider('double', 1.3);
      for (const item of sale.items) {
        drawPairRow(item.name, `${item.quantity}x`, {
          size: 7.6,
          leftStyle: 'normal',
          rightStyle: 'bold',
          gapAfter: 0.6,
        });
      }
      drawDivider('dashed', 1.2);
      drawTextLines(t.totalItemsLabel(data.itemCount), {size: 7.1});
      drawDivider('double', 1.3);
      drawPairRow(t.totalUnitsLabel, String(data.totalUnits), {
        size: 8.8,
        leftStyle: 'bold',
        rightStyle: 'bold',
      });
      y += 1.2;
      drawTextLines(data.footerText, {size: 6.9, align: 'center', color: [40, 40, 40]});
      return y + 2.5;
    }

    // =========================================================================
    // 4. PAGAMENTO
    // =========================================================================
    const statusText = data.isVoided ? t.statusVoidedText : t.statusValidText;
    drawTextLines(data.warehouseName.toUpperCase(), {size: 8.1, style: 'bold', align: 'center'});
    drawTextLines(`*** ${t.pagamentoTitle} ***`, {size: 6.0, style: 'bold', align: 'center'});
    drawStatusIfNeeded(6.8);
    y += 1.0;
    drawPairRow(`${t.operShortLabel}: ${data.operator}`, data.register, {size: 6.7});
    drawPairRow(`${t.dateLabel}: ${data.dateStr}`, `Nº: ${data.receiptNum}`, {
      size: 6.7,
      rightStyle: 'bold',
    });
    y += 1.2;
    drawColumnRow('#', 6.2, t.productCol, t.lojaQtyCol, 8.6, {
      size: 7.0,
      s1: 'bold',
      s2: 'bold',
      s3: 'bold',
    });
    drawDivider('dotted', 0.9);
    sale.items.forEach((item, idx) => {
      drawColumnRow(String(idx + 1).padStart(2, '0'), 6.2, item.name, String(item.quantity), 8.6, {
        size: 7.0,
        s1: 'normal',
        s2: 'normal',
        s3: 'bold',
        gapAfter: 0.6,
      });
    });
    drawDivider('dotted', 1.1);
    drawTextLines(t.pagamentoSummaryTitle, {size: 7.0, style: 'bold'});
    drawPairRow(t.distinctItemsLabel, String(data.itemCount), {size: 6.7});
    drawPairRow(t.totalUnitsLabel, String(data.totalUnits), {
      size: 7.2,
      leftStyle: 'bold',
      rightStyle: 'bold',
    });
    drawPairRow(t.statusLabel, statusText, {size: 6.7});
    y += 1.1;
    drawPairRow(`${t.dateLabel}: ${data.dateStr}`, `${t.timeLabel}: ${data.timeStr}`, {size: 6.7});
    y += 1.1;
    drawTextLines(data.footerText, {size: 6.7, align: 'center', color: [40, 40, 40]});
    return y + 2.5;
  };

  const createPdfDoc = (): jsPDF => {
    const measureDoc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: [58, 160],
    });
    const exactHeight = Math.ceil(renderTemplatePdf(measureDoc, false) * 10) / 10;

    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: [58, Math.max(30, exactHeight)],
    });
    renderTemplatePdf(doc, true);
    return doc;
  };

  const handlePdfAction = async (preferShare: boolean) => {
    setSharingPdf(true);
    try {
      const doc = createPdfDoc();
      await shareOrDownloadPdf(
        doc,
        `recibo-${data.receiptNum}.pdf`,
        `${t.receiptTitle} ${data.receiptNum} — ${data.warehouseName}`,
        preferShare,
      );
      onNotify(t.receiptPdfGenerated, 'success');
    } catch {
      onNotify(t.receiptPdfError, 'error');
    } finally {
      setSharingPdf(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/60 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${t.receiptTitle} ${data.receiptNum}`}
    >
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-3xl bg-white shadow-xl sm:rounded-2xl animate-modal-zoom">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            {isNewSale ? (
              <CheckCircle2 className="h-6 w-6 shrink-0 text-brand" />
            ) : (
              <Printer className="h-5 w-5 shrink-0 text-slate-700" />
            )}
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {isNewSale ? t.saleSavedReadyPrint : `${t.receiptTitle} ${data.receiptNum}`}
              </h2>
              {isNewSale && (
                <p className="text-xs text-slate-500">{t.stockUpdatedBeforePrint}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
            aria-label={t.close}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 58mm Receipt Visual Preview */}
        <div className="pos-scroll flex-1 overflow-y-auto px-5 py-4">
          <ReceiptPreviewCard
            sale={sale}
            settings={settings}
            lang={lang}
            isNewSale={isNewSale}
            templateId={activeTemplate}
            fontSize={activeFontSize}
            onProductClick={onProductClick}
          />

          {!caps.hasBluetooth && (
            <div className="mt-3 flex items-start gap-2.5 rounded-xl bg-slate-100 p-3 text-xs text-slate-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
              <span>{t.bluetoothUnavailableShort}</span>
            </div>
          )}

          {printerError && (
            <div className="mt-3 flex items-start gap-2.5 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <span>{printerError}</span>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="space-y-2.5 border-t border-slate-200 p-4">
          {caps.hasBluetooth ? (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleBluetoothPrint}
                disabled={printing}
                className="flex h-12 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-60"
              >
                <Printer className="h-4 w-4" />
                {printing ? t.printing : t.print58mm}
              </button>
              <button
                type="button"
                onClick={() => handlePdfAction(caps.hasFileShare)}
                disabled={sharingPdf}
                className="flex h-12 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
              >
                {caps.hasFileShare ? <Share2 className="h-4 w-4" /> : <Download className="h-4 w-4" />}
                {caps.hasFileShare ? t.sharePdf : t.savePdf}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => handlePdfAction(true)}
                disabled={sharingPdf}
                className="flex h-12 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-60"
              >
                <Share2 className="h-4 w-4" />
                {t.shareReceiptPdf}
              </button>
              <button
                type="button"
                onClick={() => handlePdfAction(false)}
                disabled={sharingPdf}
                className="flex h-12 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
              >
                <Download className="h-4 w-4" />
                {t.savePdf}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-full items-center justify-center rounded-xl bg-slate-100 text-sm font-semibold text-slate-700 hover:bg-slate-200"
          >
            {isNewSale ? t.newPickup : t.close}
          </button>
        </div>
      </div>
    </div>
  );
};
