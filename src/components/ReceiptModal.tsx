import React, {useState} from 'react';
import {AlertCircle, CheckCircle2, Download, Printer, Share2, X} from 'lucide-react';
import type {Sale, StoreSettings} from '../types/pos';
import {detectCapabilities} from '../utils/capabilities';
import {formatDateTime, formatMT, paymentMethodLabel} from '../utils/format';
import {bluetoothPrinter} from '../services/bluetoothPrinter';
import {buildSaleReceiptEscPos} from '../services/escpos';
import {createSaleReceiptPdf, shareOrDownloadPdf} from '../services/pdfService';

interface ReceiptModalProps {
  sale: Sale | null;
  settings: StoreSettings;
  isNewSale?: boolean;
  onClose: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  sale,
  settings,
  isNewSale = false,
  onClose,
  onNotify,
}) => {
  const [printing, setPrinting] = useState(false);
  const [sharingPdf, setSharingPdf] = useState(false);
  const [printerError, setPrinterError] = useState<string | null>(null);
  const caps = detectCapabilities();

  if (!sale) return null;

  const handleBluetoothPrint = async () => {
    setPrinterError(null);
    setPrinting(true);
    try {
      const payload = buildSaleReceiptEscPos(sale, settings);
      await bluetoothPrinter.writeBytes(payload);
      onNotify(`Recibo ${sale.receiptNumber} enviado para a impressora 58 mm.`, 'success');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível imprimir via Bluetooth. Use a opção PDF.';
      setPrinterError(msg);
      onNotify(msg, 'error');
    } finally {
      setPrinting(false);
    }
  };

  const handlePdfAction = async (preferShare: boolean) => {
    setSharingPdf(true);
    try {
      const doc = createSaleReceiptPdf(sale, settings);
      const result = await shareOrDownloadPdf(
        doc,
        `recibo-${sale.receiptNumber}.pdf`,
        `Recibo ${sale.receiptNumber} — ${settings.storeName}`,
        preferShare,
      );
      if (result === 'downloaded') {
        onNotify(`Recibo ${sale.receiptNumber} guardado em PDF (58 mm).`, 'success');
      } else {
        onNotify(`Recibo ${sale.receiptNumber} pronto para partilha em PDF.`, 'success');
      }
    } catch {
      onNotify('Erro ao gerar o recibo em PDF.', 'error');
    } finally {
      setSharingPdf(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Recibo ${sale.receiptNumber}`}
    >
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-3xl bg-white shadow-xl sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            {isNewSale ? (
              <CheckCircle2 className="h-6 w-6 text-brand" />
            ) : (
              <Printer className="h-5 w-5 text-slate-700" />
            )}
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {isNewSale ? 'Venda Guardada' : `Recibo ${sale.receiptNumber}`}
              </h2>
              {isNewSale && (
                <p className="text-xs text-slate-500">
                  Stock actualizado antes da impressão
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Receipt 58mm visual preview */}
        <div className="pos-scroll flex-1 overflow-y-auto px-5 py-4">
          <div className="mx-auto max-w-[300px] rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 font-mono text-xs text-slate-800">
            <div className="text-center">
              <div className="text-sm font-bold text-slate-900">
                {settings.storeName || 'Caixa Verde PDV'}
              </div>
              {settings.address && <div className="mt-0.5 text-[11px]">{settings.address}</div>}
              {settings.phone && <div className="text-[11px]">Tel: {settings.phone}</div>}
              {settings.nuit && <div className="text-[11px]">NUIT: {settings.nuit}</div>}
            </div>

            <div className="my-2.5 border-t border-dashed border-slate-300" />

            {sale.status === 'voided' && (
              <div className="mb-2.5 rounded-lg bg-red-50 p-2 text-center font-sans text-xs font-bold text-red-700">
                RECIBO ANULADO
                {sale.voidReason && (
                  <div className="mt-0.5 font-normal text-red-600">Motivo: {sale.voidReason}</div>
                )}
              </div>
            )}

            <div className="flex justify-between">
              <span>Recibo:</span>
              <span className="font-semibold tabular-nums">{sale.receiptNumber}</span>
            </div>
            <div className="flex justify-between">
              <span>Data:</span>
              <span className="tabular-nums">{formatDateTime(sale.createdAt)}</span>
            </div>

            <div className="my-2.5 border-t border-dashed border-slate-300" />

            <div className="space-y-1.5">
              {sale.items.map((item, idx) => (
                <div key={`${item.productId}-${idx}`}>
                  <div className="font-medium text-slate-900">{item.name}</div>
                  <div className="flex justify-between text-slate-600 tabular-nums">
                    <span>
                      {item.quantity} x {formatMT(item.unitPrice)}
                    </span>
                    <span className="font-semibold text-slate-900">
                      {formatMT(item.lineTotal)}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="my-2.5 border-t border-dashed border-slate-300" />

            <div className="space-y-1 tabular-nums">
              <div className="flex justify-between">
                <span>Subtotal:</span>
                <span>{formatMT(sale.subtotal)}</span>
              </div>
              {sale.discountAmount > 0 && (
                <div className="flex justify-between text-amber-800">
                  <span>
                    Desconto
                    {sale.discountType === 'percent' ? ` (${sale.discountValue}%)` : ''}:
                  </span>
                  <span>-{formatMT(sale.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between pt-1 text-sm font-bold text-slate-900">
                <span>TOTAL:</span>
                <span>{formatMT(sale.total)}</span>
              </div>
            </div>

            <div className="my-2.5 border-t border-dashed border-slate-300" />

            <div className="space-y-1 tabular-nums">
              <div className="flex justify-between">
                <span>Pagamento:</span>
                <span className="font-semibold">{paymentMethodLabel(sale.paymentMethod)}</span>
              </div>
              {sale.paymentMethod === 'cash' ? (
                <>
                  <div className="flex justify-between">
                    <span>Recebido:</span>
                    <span>{formatMT(sale.amountReceived)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-brand">
                    <span>Troco:</span>
                    <span>{formatMT(sale.change)}</span>
                  </div>
                </>
              ) : (
                sale.paymentReference && (
                  <div className="flex justify-between">
                    <span>Ref.:</span>
                    <span className="font-semibold">{sale.paymentReference}</span>
                  </div>
                )
              )}
            </div>

            <div className="my-2.5 border-t border-dashed border-slate-300" />
            <div className="text-center text-[11px] text-slate-600">
              {settings.receiptFooter || 'Obrigado pela sua preferência!'}
            </div>
          </div>

          {!caps.hasBluetooth && (
            <div className="mt-3 flex items-start gap-2.5 rounded-xl bg-slate-100 p-3 text-xs text-slate-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
              <span>
                Web Bluetooth não está disponível neste navegador (ex.: Safari/iOS). Partilhe ou
                guarde o recibo em PDF 58 mm.
              </span>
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
        <div className="border-t border-slate-200 p-4 space-y-2.5">
          {caps.hasBluetooth ? (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleBluetoothPrint}
                disabled={printing}
                className="flex h-12 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-60"
              >
                <Printer className="h-4 w-4" />
                {printing ? 'A imprimir...' : 'Imprimir 58 mm'}
              </button>
              <button
                type="button"
                onClick={() => handlePdfAction(caps.hasFileShare)}
                disabled={sharingPdf}
                className="flex h-12 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
              >
                {caps.hasFileShare ? (
                  <Share2 className="h-4 w-4" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                {caps.hasFileShare ? 'Partilhar PDF' : 'Guardar PDF'}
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
                {sharingPdf ? 'A gerar PDF...' : 'Partilhar Recibo PDF'}
              </button>
              <button
                type="button"
                onClick={() => handlePdfAction(false)}
                disabled={sharingPdf}
                className="flex h-12 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
              >
                <Download className="h-4 w-4" />
                Descarregar PDF
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-full items-center justify-center rounded-xl bg-slate-100 text-sm font-semibold text-slate-700 hover:bg-slate-200"
          >
            {isNewSale ? 'Nova Venda' : 'Fechar'}
          </button>
        </div>
      </div>
    </div>
  );
};
