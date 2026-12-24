import React, {useState} from 'react';
import {AlertCircle, CheckCircle2, Download, Printer, Share2, X} from 'lucide-react';
import {jsPDF} from 'jspdf';
import {
  formatReceiptNumberPadded,
  resolveReceiptFooterText,
  resolveWarehouseDisplayName,
  translations,
  type Language,
  type WarehouseSale,
  type WarehouseSettings,
} from '../types/warehouse';
import {detectCapabilities} from '../utils/capabilities';
import {formatDateShort, formatTimeShort} from '../utils/format';
import {bluetoothPrinter} from '../services/bluetoothPrinter';
import {buildWarehouseReceiptEscPos} from '../services/warehouseEscpos';
import {shareOrDownloadPdf} from '../services/pdfService';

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

  const receiptNum = formatReceiptNumberPadded(sale.receiptNumber, sale.sequenceNumber);
  const warehouseName = resolveWarehouseDisplayName(settings, lang);
  const footerText = resolveReceiptFooterText(settings, lang);
  const formattedDateTime = `${formatDateShort(sale.createdAt)} · ${formatTimeShort(sale.createdAt)}`;

  const handleBluetoothPrint = async () => {
    setPrinterError(null);
    setPrinting(true);
    try {
      const payload = buildWarehouseReceiptEscPos(sale, settings, lang, !isNewSale);
      await bluetoothPrinter.writeBytes(payload);
      onNotify(`${receiptNum} ${t.receiptSentToPrinter}`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : t.receiptPdfError;
      setPrinterError(msg);
      onNotify(msg, 'error');
    } finally {
      setPrinting(false);
    }
  };

  const renderModelBPdf = (doc: jsPDF, draw: boolean): number => {
    const pageWidth = 58;
    const marginX = 3;
    const left = marginX;
    const right = pageWidth - marginX;
    const contentWidth = right - left;
    const center = pageWidth / 2;

    let y = 3.2;

    // 1. CAIXA VERDE
    doc.setFont('courier', 'bold');
    doc.setFontSize(10.5);
    y += 3.2;
    if (draw) {
      doc.setTextColor(0, 0, 0);
      doc.text('CAIXA VERDE', center, y, {align: 'center'});
    }

    // 2. Warehouse name
    doc.setFont('courier', 'normal');
    doc.setFontSize(8.2);
    const storeLines = doc.splitTextToSize(warehouseName, contentWidth) as string[];
    y += 3.4;
    if (draw) {
      doc.setTextColor(30, 30, 30);
      doc.text(storeLines, center, y, {align: 'center'});
    }
    y += (storeLines.length - 1) * 3.1;

    // Optional voided notice / reprint tag (compact)
    if (sale.status === 'voided') {
      y += 3.6;
      doc.setFont('courier', 'bold');
      doc.setFontSize(8);
      if (draw) {
        doc.setTextColor(185, 28, 28);
        doc.text(`*** ${t.voidedReceiptBanner} ***`, center, y, {align: 'center'});
      }
      if (sale.voidReason) {
        doc.setFont('courier', 'normal');
        doc.setFontSize(7);
        const reasonLines = doc.splitTextToSize(
          `${t.reasonLabel}: ${sale.voidReason}`,
          contentWidth,
        ) as string[];
        y += 3;
        if (draw) doc.text(reasonLines, center, y, {align: 'center'});
        y += (reasonLines.length - 1) * 2.8;
      }
      if (draw) doc.setTextColor(0, 0, 0);
    } else if (!isNewSale) {
      y += 3.2;
      doc.setFont('courier', 'bold');
      doc.setFontSize(6.8);
      if (draw) {
        doc.setTextColor(70, 70, 70);
        doc.text(t.reprintNotice, center, y, {align: 'center'});
        doc.setTextColor(0, 0, 0);
      }
    }

    // 3. Solid black banner: RECIBO Nº / RECEIPT NO.
    const bannerTop = y + 2.2;
    const bannerHeight = 6.2;
    if (draw) {
      doc.setFillColor(0, 0, 0);
      doc.rect(left, bannerTop, contentWidth, bannerHeight, 'F');
      doc.setFont('courier', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(255, 255, 255);
      doc.text(t.receiptBannerText, center, bannerTop + bannerHeight / 2 + 1.1, {
        align: 'center',
      });
      doc.setTextColor(0, 0, 0);
    }
    y = bannerTop + bannerHeight;

    // 4. Very large receipt number (Courier bold, scaled to fit cleanly)
    const numFontSize =
      receiptNum.length <= 6 ? 27 : receiptNum.length <= 8 ? 22 : receiptNum.length <= 10 ? 18 : 13;
    const numBaselineOffset = numFontSize * 0.25;
    y += numBaselineOffset + 2.0;
    if (draw) {
      doc.setFont('courier', 'bold');
      doc.setFontSize(numFontSize);
      doc.setTextColor(0, 0, 0);
      doc.text(receiptNum, center, y, {align: 'center'});
    }

    // 5. Date & time centered
    y += 3.8;
    doc.setFont('courier', 'normal');
    doc.setFontSize(7.2);
    if (draw) {
      doc.setTextColor(55, 55, 55);
      doc.text(formattedDateTime, center, y, {align: 'center'});
      doc.setTextColor(0, 0, 0);
    }

    // 6. Dashed line
    y += 2.2;
    if (draw) {
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.35);
      doc.setLineDashPattern([1, 0.7], 0);
      doc.line(left, y, right, y);
      doc.setLineDashPattern([], 0);
    }

    // 7. Items: quantity first + wrapped name aligned in one column
    doc.setFontSize(7.8);
    let maxQtyWidth = 0;
    for (const item of sale.items) {
      doc.setFont('courier', 'bold');
      const w = doc.getTextWidth(`${item.quantity}×`);
      if (w > maxQtyWidth) maxQtyWidth = w;
    }
    const qtyColWidth = maxQtyWidth + 1.8;
    const nameX = left + qtyColWidth;
    const nameMaxWidth = Math.max(20, right - nameX);
    const lineHeight = 3.2;

    y += 3.6;
    for (let i = 0; i < sale.items.length; i++) {
      const item = sale.items[i];
      const qtyStr = `${item.quantity}×`;
      doc.setFont('courier', 'normal');
      const nameLines = doc.splitTextToSize(item.name, nameMaxWidth) as string[];

      if (draw) {
        doc.setFont('courier', 'bold');
        doc.setTextColor(0, 0, 0);
        doc.text(qtyStr, left, y);
        doc.setFont('courier', 'normal');
        doc.setTextColor(25, 25, 25);
        doc.text(nameLines, nameX, y);
      }

      y += (nameLines.length - 1) * lineHeight;
      if (i < sale.items.length - 1) {
        y += lineHeight + 0.8;
      } else {
        y += 2.2;
      }
    }

    // 8. Dashed line
    if (draw) {
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.35);
      doc.setLineDashPattern([1, 0.7], 0);
      doc.line(left, y, right, y);
      doc.setLineDashPattern([], 0);
    }

    // 9. Footer (no trailing blank lines)
    doc.setFont('courier', 'normal');
    doc.setFontSize(6.9);
    const footerLines = doc.splitTextToSize(footerText, contentWidth) as string[];
    y += 3.5;
    if (draw) {
      doc.setTextColor(55, 55, 55);
      doc.text(footerLines, center, y, {align: 'center'});
    }
    y += (footerLines.length - 1) * 2.8;

    // Minimal bottom margin for 58mm roll paper saving
    return y + 2.8;
  };

  const createPdfDoc = (): jsPDF => {
    const measureDoc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: [58, 120],
    });
    const exactHeight = Math.ceil(renderModelBPdf(measureDoc, false) * 10) / 10;

    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: [58, exactHeight],
    });
    renderModelBPdf(doc, true);
    return doc;
  };

  const handlePdfAction = async (preferShare: boolean) => {
    setSharingPdf(true);
    try {
      const doc = createPdfDoc();
      await shareOrDownloadPdf(
        doc,
        `recibo-${receiptNum}.pdf`,
        `${t.receiptTitle} ${receiptNum} — ${warehouseName}`,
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
      aria-label={`${t.receiptTitle} ${receiptNum}`}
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
                {isNewSale ? t.saleSavedReadyPrint : `${t.receiptTitle} ${receiptNum}`}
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

        {/* 58mm Model B Receipt Visual Preview */}
        <div className="pos-scroll flex-1 overflow-y-auto px-5 py-4">
          <div className="mx-auto max-w-[270px] rounded-md border border-slate-200 bg-white px-4 py-3 font-mono text-black shadow-sm">
            {/* CAIXA VERDE + Warehouse */}
            <div className="text-center leading-tight">
              <div className="text-[15px] font-bold tracking-[0.06em]">CAIXA VERDE</div>
              <div className="mt-0.5 text-[12px] text-slate-700">{warehouseName}</div>
            </div>

            {sale.status === 'voided' ? (
              <div className="mt-2 border border-red-600 bg-red-50 px-2 py-1 text-center text-[11px] font-bold text-red-700">
                *** {t.voidedReceiptBanner} ***
                {sale.voidReason && (
                  <div className="mt-0.5 font-normal text-red-600">
                    {t.reasonLabel}: {sale.voidReason}
                  </div>
                )}
              </div>
            ) : !isNewSale ? (
              <div className="mt-1.5 text-center text-[10px] font-bold tracking-wider text-slate-500">
                {t.reprintNotice}
              </div>
            ) : null}

            {/* Solid black banner */}
            <div className="mt-2.5 bg-black py-1.5 text-center text-[11px] font-normal tracking-[0.12em] text-white">
              {t.receiptBannerText}
            </div>

            {/* Huge receipt number */}
            <div className="py-2 text-center text-[42px] font-normal leading-none tracking-[0.08em] text-black tabular-nums">
              {receiptNum}
            </div>

            {/* Date & time */}
            <div className="pb-2 text-center text-[10.5px] text-slate-600 tabular-nums">
              {formattedDateTime}
            </div>

            {/* Dashed divider */}
            <div className="border-t border-dashed border-black" />

            {/* Items: qty x name */}
            <ul className="space-y-1.5 py-2.5 text-[12px] leading-snug">
              {sale.items.map((item, idx) => (
                <li key={`${item.productId}-${idx}`} className="flex items-start gap-2">
                  <span className="min-w-[2.4rem] shrink-0 font-bold text-black tabular-nums">
                    {item.quantity}×
                  </span>
                  {onProductClick ? (
                    <button
                      type="button"
                      onClick={() => onProductClick(item.productId)}
                      className="min-w-0 flex-1 break-words text-left text-slate-900 hover:text-brand"
                    >
                      {item.name}
                    </button>
                  ) : (
                    <span className="min-w-0 flex-1 break-words text-slate-900">
                      {item.name}
                    </span>
                  )}
                </li>
              ))}
            </ul>

            {/* Dashed divider */}
            <div className="border-t border-dashed border-black" />

            {/* Footer */}
            <div className="pt-2 text-center text-[10.5px] leading-tight text-slate-700">
              {footerText}
            </div>
          </div>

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
                {t.downloadPdf}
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
