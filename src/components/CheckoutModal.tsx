import React, {useEffect, useState} from 'react';
import {AlertCircle, Banknote, Check, Smartphone, Wallet, X} from 'lucide-react';
import type {CartItem, DiscountType, PaymentMethod, Sale} from '../types/pos';
import {completeSaleAtomic} from '../db/database';
import {formatMT, parseDecimalInput, roundMoney} from '../utils/format';

interface CheckoutModalProps {
  open: boolean;
  items: CartItem[];
  subtotal: number;
  discountType: DiscountType;
  discountValue: number;
  discountAmount: number;
  total: number;
  onClose: () => void;
  onSaleCompleted: (sale: Sale) => void;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  open,
  items,
  subtotal,
  discountType,
  discountValue,
  discountAmount,
  total,
  onClose,
  onSaleCompleted,
}) => {
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [receivedInput, setReceivedInput] = useState('');
  const [reference, setReference] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMethod('cash');
    setReceivedInput(total > 0 ? total.toFixed(2) : '0');
    setReference('');
    setError(null);
    setSubmitting(false);
    setConfirmOpen(false);
  }, [open, total]);

  if (!open) return null;

  const receivedNum = parseDecimalInput(receivedInput);
  const change = method === 'cash' ? roundMoney(Math.max(0, receivedNum - total)) : 0;
  const cashInsufficient = method === 'cash' && receivedNum < total;
  const refMissing = (method === 'mpesa' || method === 'emola') && !reference.trim();

  const quickCashOptions = (() => {
    const base = [total, 100, 200, 500, 1000, 2000];
    const unique = Array.from(new Set(base.filter((v) => v >= total)));
    return unique.slice(0, 5);
  })();

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (cashInsufficient) {
      setError('O valor recebido em dinheiro é inferior ao total a pagar.');
      return;
    }
    if (refMissing) {
      setError(`Introduza o código de referência ${method === 'mpesa' ? 'M-Pesa' : 'e-Mola'}.`);
      return;
    }

    setConfirmOpen(true);
  };

  const handleExecuteSale = async () => {
    setConfirmOpen(false);
    setSubmitting(true);
    try {
      const savedSale = await completeSaleAtomic({
        items,
        discountType,
        discountValue,
        paymentMethod: method,
        amountReceived: method === 'cash' ? receivedNum : total,
        paymentReference: method === 'cash' ? undefined : reference.trim(),
      });
      onSaleCompleted(savedSale);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao guardar a venda.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 sm:items-center sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Finalizar Pagamento"
      >
        <form
          onSubmit={handleFormSubmit}
          className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-3xl bg-white shadow-xl sm:rounded-2xl"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Finalizar Venda</h2>
              <p className="text-xs text-slate-500">
                {items.reduce((acc, i) => acc + i.quantity, 0)} artigos no carrinho
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              aria-label="Fechar"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Body */}
          <div className="pos-scroll flex-1 space-y-5 overflow-y-auto px-5 py-5">
            {/* Total Summary */}
            <div className="rounded-2xl bg-slate-50 p-4">
              <div className="flex items-center justify-between text-sm text-slate-600 tabular-nums">
                <span>Subtotal</span>
                <span>{formatMT(subtotal)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="mt-1 flex items-center justify-between text-sm text-amber-800 tabular-nums">
                  <span>
                    Desconto {discountType === 'percent' ? `(${discountValue}%)` : ''}
                  </span>
                  <span>-{formatMT(discountAmount)}</span>
                </div>
              )}
              <div className="mt-2.5 flex items-baseline justify-between border-t border-slate-200 pt-2.5">
                <span className="text-sm font-semibold text-slate-700">Total a Pagar</span>
                <span className="text-2xl font-extrabold text-brand tabular-nums">
                  {formatMT(total)}
                </span>
              </div>
            </div>

            {/* Payment Method Selector */}
            <div>
              <label className="mb-2 block text-sm font-bold text-slate-800">
                Método de Pagamento
              </label>
              <div className="grid grid-cols-3 gap-2.5">
                {(
                  [
                    {id: 'cash', label: 'Dinheiro', icon: Banknote},
                    {id: 'mpesa', label: 'M-Pesa', icon: Smartphone},
                    {id: 'emola', label: 'e-Mola', icon: Wallet},
                  ] as const
                ).map(({id, label, icon: Icon}) => {
                  const active = method === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setMethod(id);
                        setError(null);
                      }}
                      className={`flex h-16 flex-col items-center justify-center gap-1.5 rounded-2xl border-2 text-sm font-bold transition-colors ${
                        active
                          ? 'border-brand bg-brand-50 text-brand'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Cash input & Change */}
            {method === 'cash' && (
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="cash-received"
                    className="mb-1.5 block text-sm font-semibold text-slate-700"
                  >
                    Valor Recebido (MT)
                  </label>
                  <input
                    id="cash-received"
                    type="text"
                    inputMode="decimal"
                    value={receivedInput}
                    onChange={(e) => setReceivedInput(e.target.value)}
                    className="h-14 w-full rounded-xl border border-slate-300 bg-white px-4 text-xl font-bold text-slate-900 tabular-nums focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                    placeholder="0,00"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  {quickCashOptions.map((amount) => (
                    <button
                      key={amount}
                      type="button"
                      onClick={() => setReceivedInput(amount.toFixed(2))}
                      className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700 tabular-nums hover:border-brand hover:bg-brand-50 hover:text-brand"
                    >
                      {amount === total ? 'Exacto' : formatMT(amount)}
                    </button>
                  ))}
                </div>

                <div
                  className={`flex items-center justify-between rounded-2xl px-4 py-3.5 ${
                    cashInsufficient ? 'bg-red-50 text-red-800' : 'bg-brand-50 text-brand-900'
                  }`}
                >
                  <span className="text-sm font-semibold">
                    {cashInsufficient ? 'Valor em falta' : 'Troco a devolver'}
                  </span>
                  <span className="text-xl font-extrabold tabular-nums">
                    {cashInsufficient
                      ? formatMT(roundMoney(total - receivedNum))
                      : formatMT(change)}
                  </span>
                </div>
              </div>
            )}

            {/* M-Pesa / e-Mola reference */}
            {(method === 'mpesa' || method === 'emola') && (
              <div className="space-y-2">
                <label
                  htmlFor="payment-ref"
                  className="block text-sm font-semibold text-slate-700"
                >
                  Referência {method === 'mpesa' ? 'M-Pesa' : 'e-Mola'} *
                </label>
                <input
                  id="payment-ref"
                  type="text"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder={
                    method === 'mpesa' ? 'Ex.: MP2612228419 ou ID SMS' : 'Ex.: EM862910442 ou ID SMS'
                  }
                  autoFocus
                  className="h-14 w-full rounded-xl border border-slate-300 bg-white px-4 text-base font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
                <p className="text-xs text-slate-500">
                  A referência fica registada na venda e impressa no recibo.
                </p>
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2.5 rounded-xl bg-red-50 p-3.5 text-sm font-medium text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="border-t border-slate-200 p-4">
            <button
              type="submit"
              disabled={submitting || cashInsufficient || refMissing}
              className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-brand px-5 text-base font-bold text-white transition-colors hover:bg-brand-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
            >
              <Check className="h-5 w-5" />
              {submitting
                ? 'A guardar venda e actualizar stock...'
                : `Finalizar Venda · ${formatMT(total)}`}
            </button>
          </div>
        </form>
      </div>

      {confirmOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar Venda"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">Confirmar?</h3>
            <p className="mt-2 text-sm text-slate-600">
              Tem certeza que pretende finalizar esta venda no valor de{' '}
              <strong className="text-slate-900 tabular-nums">{formatMT(total)}</strong>?
            </p>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="h-11 flex-1 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-700 hover:bg-slate-50"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={() => void handleExecuteSale()}
                className="h-11 flex-1 rounded-xl bg-brand text-sm font-bold text-white hover:bg-brand-700"
              >
                Sim, Finalizar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
