import React, {useState} from 'react';
import {Minus, Plus, ShoppingCart, Trash2, X, AlertTriangle} from 'lucide-react';
import type {CartItem, DiscountType} from '../types/pos';
import {formatMT, parseDecimalInput} from '../utils/format';

interface CartPanelProps {
  items: CartItem[];
  discountType: DiscountType;
  discountInput: string;
  subtotal: number;
  discountAmount: number;
  total: number;
  onUpdateQty: (productId: number, delta: number) => void;
  onRemoveItem: (productId: number) => void;
  onClearCart: () => void;
  onDiscountTypeChange: (type: DiscountType) => void;
  onDiscountInputChange: (val: string) => void;
  onCheckout: () => void;
  onCloseMobile?: () => void;
}

export const CartPanel: React.FC<CartPanelProps> = ({
  items,
  discountType,
  discountInput,
  subtotal,
  discountAmount,
  total,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onDiscountTypeChange,
  onDiscountInputChange,
  onCheckout,
  onCloseMobile,
}) => {
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const totalUnits = items.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <>
      <div className="flex h-full flex-col bg-white">
        {/* Cart Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <ShoppingCart className="h-5 w-5 text-brand" />
            <div>
              <h2 className="text-base font-bold text-slate-900">Carrinho</h2>
              <p className="text-xs text-slate-500 tabular-nums">
                {totalUnits === 0
                  ? 'Sem artigos'
                  : `${totalUnits} ${totalUnits === 1 ? 'unidade' : 'unidades'}`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            {items.length > 0 && (
              <button
                type="button"
                onClick={() => setClearConfirmOpen(true)}
                className="h-10 rounded-xl px-3 text-xs font-semibold text-red-600 hover:bg-red-50 transition-transform active:scale-95"
              >
                Limpar
              </button>
            )}
            {onCloseMobile && (
              <button
                type="button"
                onClick={onCloseMobile}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 md:hidden transition-transform active:scale-95"
                aria-label="Fechar carrinho"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>
        </div>

        {/* Items List */}
        <div className="pos-scroll flex-1 overflow-y-auto px-4 py-3">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-10 text-center">
              <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand">
                <ShoppingCart className="h-7 w-7" />
              </div>
              <p className="text-sm font-bold text-slate-800">Carrinho vazio</p>
              <p className="mt-1 max-w-[210px] text-xs text-slate-500">
                Toque nos produtos ao lado ou leia um código de barras para começar.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {items.map((item) => {
                const lineTotal = item.unitPrice * item.quantity;
                const atMax = item.quantity >= item.maxStock;
                return (
                  <li key={item.productId} className="py-3 first:pt-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900">{item.name}</p>
                        <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                          {formatMT(item.unitPrice)} / un.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.productId)}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 transition-transform active:scale-95"
                        aria-label={`Remover ${item.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.productId, -1)}
                          className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 active:scale-95"
                          aria-label="Diminuir quantidade"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <span className="w-8 text-center text-sm font-bold text-slate-900 tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.productId, 1)}
                          disabled={atMax}
                          className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 active:scale-95 disabled:opacity-40"
                          aria-label="Aumentar quantidade"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                      <span className="text-sm font-bold text-slate-900 tabular-nums">
                        {formatMT(lineTotal)}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Discount & Summary Footer */}
        <div className="border-t border-slate-200 bg-slate-50/70 p-4 space-y-3">
          {/* Discount Row */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-600 whitespace-nowrap">Desconto</span>
            <div className="flex rounded-xl bg-slate-200/70 p-0.5">
              <button
                type="button"
                onClick={() => onDiscountTypeChange('fixed')}
                className={`h-8 rounded-lg px-2.5 text-xs font-bold transition-colors ${
                  discountType === 'fixed'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                MT
              </button>
              <button
                type="button"
                onClick={() => onDiscountTypeChange('percent')}
                className={`h-8 rounded-lg px-2.5 text-xs font-bold transition-colors ${
                  discountType === 'percent'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                %
              </button>
            </div>
            <input
              type="text"
              inputMode="decimal"
              value={discountInput}
              onChange={(e) => onDiscountInputChange(e.target.value)}
              placeholder="0"
              aria-label="Valor do desconto"
              className="h-10 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-right text-sm font-bold text-slate-900 tabular-nums focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>

          {/* Totals */}
          <div className="space-y-1 text-sm tabular-nums">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span>{formatMT(subtotal)}</span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-amber-800">
                <span>
                  Desconto{' '}
                  {discountType === 'percent' ? `(${Math.min(100, parseDecimalInput(discountInput))}%)` : ''}
                </span>
                <span>-{formatMT(discountAmount)}</span>
              </div>
            )}
            <div className="flex items-baseline justify-between border-t border-slate-200 pt-2">
              <span className="font-bold text-slate-900">Total</span>
              <span className="text-xl font-extrabold text-brand">{formatMT(total)}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onCheckout}
            disabled={items.length === 0}
            className="h-14 w-full rounded-2xl bg-brand px-4 text-base font-bold text-white transition-all hover:bg-brand-700 active:scale-[0.97] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 shadow-sm"
          >
            Finalizar Venda
          </button>
        </div>
      </div>

      {clearConfirmOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Limpar carrinho"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl animate-modal-zoom">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-red-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">Confirmar?</h3>
            </div>
            <p className="mt-3 text-sm text-slate-600">
              Tem certeza que pretende limpar todos os artigos do carrinho?
            </p>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setClearConfirmOpen(false)}
                className="h-11 flex-1 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-700 hover:bg-slate-50 transition-transform active:scale-95"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={() => {
                  setClearConfirmOpen(false);
                  onClearCart();
                }}
                className="h-11 flex-1 rounded-xl bg-red-600 text-sm font-bold text-white hover:bg-red-700 transition-transform active:scale-95"
              >
                Sim, Limpar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
