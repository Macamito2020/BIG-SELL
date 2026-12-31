import React, {useState} from 'react';
import {AlertCircle, CheckCircle2, Download, Printer, Share2, X} from 'lucide-react';
import {jsPDF} from 'jspdf';
import {
  normalizeReceiptFont,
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
import {buildReceiptViewData} from '../services/receiptTemplates';
import {renderReceiptToCanvas} from '../services/receiptRaster';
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
  const activeFont = normalizeReceiptFont(settings.receiptFont);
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
        activeFont,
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

  const createPdfDoc = async (): Promise<jsPDF> => {
    const pageWidthMm = 58;
    const canvas = await renderReceiptToCanvas(
      sale,
      settings,
      lang,
      !isNewSale,
      activeTemplate,
      activeFontSize,
      activeFont,
      {scale: 2, trimBottom: true, bottomPadPx: 14},
    );
    const dataUrl = canvas.toDataURL('image/png');
    const exactHeightMm = Math.max(
      24,
      Math.ceil(((canvas.height / canvas.width) * pageWidthMm + 1.5) * 10) / 10,
    );

    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: [pageWidthMm, exactHeightMm],
    });
    doc.addImage(
      dataUrl,
      'PNG',
      0,
      0.5,
      pageWidthMm,
      (canvas.height / canvas.width) * pageWidthMm,
    );
    return doc;
  };

  const handlePdfAction = async (preferShare: boolean) => {
    setSharingPdf(true);
    try {
      const doc = await createPdfDoc();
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
            fontStyle={activeFont}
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
