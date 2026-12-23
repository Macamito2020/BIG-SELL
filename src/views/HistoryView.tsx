import React, {useMemo, useState} from 'react';
import {
  AlertTriangle,
  Ban,
  Eye,
  Printer,
  Receipt,
  Search,
  X,
} from 'lucide-react';
import {voidSaleAtomic} from '../db/database';
import type {PaymentMethod, Sale, SaleStatus} from '../types/pos';
import {formatDateTime, formatMT, paymentMethodLabel, roundMoney} from '../utils/format';

interface HistoryViewProps {
  sales: Sale[];
  onReprintSale: (sale: Sale) => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

const QUICK_VOID_REASONS = [
  'Erro de registo / produto errado',
  'Cliente desistiu da compra',
  'Pagamento M-Pesa / e-Mola não confirmado',
  'Devolução imediata',
];

export const HistoryView: React.FC<HistoryViewProps> = ({
  sales,
  onReprintSale,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethod>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | SaleStatus>('all');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7d' | '30d'>('all');

  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);
  const [voidTarget, setVoidTarget] = useState<Sale | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voiding, setVoiding] = useState(false);
  const [voidError, setVoidError] = useState<string | null>(null);

  const filteredSales = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const start7d = now.getTime() - 7 * 24 * 60 * 60 * 1000;
    const start30d = now.getTime() - 30 * 24 * 60 * 60 * 1000;

    return sales
      .filter((sale) => {
        if (methodFilter !== 'all' && sale.paymentMethod !== methodFilter) return false;
        if (statusFilter !== 'all' && sale.status !== statusFilter) return false;

        const saleTime = new Date(sale.createdAt).getTime();
        if (dateFilter === 'today' && saleTime < startToday) return false;
        if (dateFilter === '7d' && saleTime < start7d) return false;
        if (dateFilter === '30d' && saleTime < start30d) return false;

        if (!q) return true;
        return (
          sale.receiptNumber.toLowerCase().includes(q) ||
          (sale.paymentReference && sale.paymentReference.toLowerCase().includes(q)) ||
          sale.items.some((i) => i.name.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [sales, search, methodFilter, statusFilter, dateFilter]);

  const activeTotals = useMemo(() => {
    const valid = filteredSales.filter((s) => s.status === 'completed');
    const voided = filteredSales.filter((s) => s.status === 'voided');
    return {
      count: valid.length,
      voidedCount: voided.length,
      revenue: roundMoney(valid.reduce((acc, s) => acc + s.total, 0)),
      cost: roundMoney(valid.reduce((acc, s) => acc + s.totalCost, 0)),
      profit: roundMoney(valid.reduce((acc, s) => acc + s.profit, 0)),
    };
  }, [filteredSales]);

  const handleConfirmVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTarget?.id) return;
    if (!voidReason.trim()) {
      setVoidError('É obrigatório indicar o motivo da anulação.');
      return;
    }

    setVoiding(true);
    setVoidError(null);
    try {
      const updated = await voidSaleAtomic(voidTarget.id, voidReason);
      onNotify(
        `Venda ${updated.receiptNumber} anulada. Stock reposto e excluída dos totais.`,
        'info',
      );
      setVoidTarget(null);
      setVoidReason('');
      if (selectedSale?.id === updated.id) {
        setSelectedSale(updated);
      }
    } catch (err) {
      setVoidError(err instanceof Error ? err.message : 'Erro ao anular a venda.');
    } finally {
      setVoiding(false);
    }
  };

  return (
    <div className="pos-scroll flex-1 overflow-y-auto p-4 pb-24 md:p-6 md:pb-8">
      <div className="mx-auto max-w-6xl space-y-5">
        {/* Heading & Filtered Totals */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              Histórico de Vendas
            </h1>
            <p className="mt-0.5 text-sm text-slate-500 tabular-nums">
              {activeTotals.count} vendas válidas · {activeTotals.voidedCount} anuladas (excluídas
              dos totais)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs tabular-nums">
            <div>
              <span className="text-slate-500">Total Válido</span>
              <div className="text-base font-extrabold text-brand">
                {formatMT(activeTotals.revenue)}
              </div>
            </div>
            <div className="h-7 w-px bg-slate-200" />
            <div>
              <span className="text-slate-500">Custo</span>
              <div className="text-sm font-bold text-slate-700">{formatMT(activeTotals.cost)}</div>
            </div>
            <div className="h-7 w-px bg-slate-200" />
            <div>
              <span className="text-slate-500">Lucro</span>
              <div className="text-sm font-bold text-slate-900">
                {formatMT(activeTotals.profit)}
              </div>
            </div>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Pesquisar por recibo, produto ou referência M-Pesa / e-Mola..."
              className="h-12 w-full rounded-2xl border border-slate-200 bg-white pl-11 pr-4 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Period filter */}
            <div className="flex items-center gap-1 rounded-xl bg-slate-200/60 p-1">
              {(
                [
                  {id: 'all', label: 'Tudo'},
                  {id: 'today', label: 'Hoje'},
                  {id: '7d', label: '7 dias'},
                  {id: '30d', label: '30 dias'},
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDateFilter(opt.id)}
                  className={`h-9 rounded-lg px-3 text-xs font-bold transition-colors whitespace-nowrap ${
                    dateFilter === opt.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Method filter */}
            <div className="flex items-center gap-1 rounded-xl bg-slate-200/60 p-1">
              {(
                [
                  {id: 'all', label: 'Todos Métodos'},
                  {id: 'cash', label: 'Dinheiro'},
                  {id: 'mpesa', label: 'M-Pesa'},
                  {id: 'emola', label: 'e-Mola'},
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMethodFilter(opt.id)}
                  className={`h-9 rounded-lg px-3 text-xs font-bold transition-colors whitespace-nowrap ${
                    methodFilter === opt.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Status filter */}
            <div className="flex items-center gap-1 rounded-xl bg-slate-200/60 p-1">
              {(
                [
                  {id: 'all', label: 'Todas'},
                  {id: 'completed', label: 'Concluídas'},
                  {id: 'voided', label: 'Anuladas'},
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStatusFilter(opt.id)}
                  className={`h-9 rounded-lg px-3 text-xs font-bold transition-colors whitespace-nowrap ${
                    statusFilter === opt.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Sales List */}
        <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white">
          {filteredSales.length === 0 ? (
            <div className="p-10 text-center">
              <Receipt className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-2 text-sm font-semibold text-slate-700">
                Nenhuma venda encontrada com estes filtros.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredSales.map((sale) => {
                const isVoided = sale.status === 'voided';
                const itemsSummary = sale.items
                  .map((i) => `${i.quantity}x ${i.name}`)
                  .join(', ');

                return (
                  <div
                    key={sale.id}
                    className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between ${
                      isVoided ? 'bg-red-50/35' : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                        <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                          {sale.receiptNumber}
                        </span>
                        <span className="text-xs text-slate-400">·</span>
                        <span className="text-xs text-slate-600 tabular-nums">
                          {formatDateTime(sale.createdAt)}
                        </span>
                        <span className="text-xs text-slate-400">·</span>
                        <span className="text-xs font-semibold text-slate-700">
                          {paymentMethodLabel(sale.paymentMethod)}
                          {sale.paymentReference ? ` (${sale.paymentReference})` : ''}
                        </span>
                        {isVoided && (
                          <>
                            <span className="text-xs text-slate-400">·</span>
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-red-700">
                              <Ban className="h-3.5 w-3.5" />
                              Anulada
                            </span>
                          </>
                        )}
                      </div>

                      <p className="mt-1 truncate text-sm text-slate-700">{itemsSummary}</p>

                      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-0.5 text-xs tabular-nums">
                        <span
                          className={`text-sm font-extrabold ${
                            isVoided ? 'text-slate-400 line-through' : 'text-brand'
                          }`}
                        >
                          {formatMT(sale.total)}
                        </span>
                        <span className="text-slate-500">Custo: {formatMT(sale.totalCost)}</span>
                        {!isVoided && (
                          <span className="text-slate-600">
                            Lucro: {formatMT(sale.profit)}
                          </span>
                        )}
                        {isVoided && sale.voidReason && (
                          <span className="text-red-700">Motivo: {sale.voidReason}</span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setSelectedSale(sale)}
                        className="flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                      >
                        <Eye className="h-4 w-4" />
                        Detalhes
                      </button>

                      <button
                        type="button"
                        onClick={() => onReprintSale(sale)}
                        className="flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                      >
                        <Printer className="h-4 w-4" />
                        Reimprimir
                      </button>

                      {!isVoided && (
                        <button
                          type="button"
                          onClick={() => {
                            setVoidTarget(sale);
                            setVoidReason('');
                            setVoidError(null);
                          }}
                          className="flex h-10 items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 text-xs font-bold text-red-700 hover:bg-red-50"
                        >
                          <Ban className="h-4 w-4" />
                          Anular
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Sale Detail Modal */}
      {selectedSale && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Detalhes do recibo ${selectedSale.receiptNumber}`}
        >
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-t-3xl bg-white shadow-xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="font-mono text-lg font-bold text-slate-900">
                  {selectedSale.receiptNumber}
                </h2>
                <p className="text-xs text-slate-500 tabular-nums">
                  {formatDateTime(selectedSale.createdAt)} ·{' '}
                  {paymentMethodLabel(selectedSale.paymentMethod)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSale(null)}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
                aria-label="Fechar detalhes"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="pos-scroll flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {selectedSale.status === 'voided' && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800">
                  <div className="font-bold">Venda Anulada</div>
                  <p className="mt-0.5 text-xs">Motivo: {selectedSale.voidReason}</p>
                  {selectedSale.voidedAt && (
                    <p className="mt-0.5 text-xs tabular-nums">
                      Anulada em {formatDateTime(selectedSale.voidedAt)} · Stock reposto
                    </p>
                  )}
                </div>
              )}

              <div>
                <h3 className="mb-2 text-xs font-bold text-slate-500">Produtos</h3>
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {selectedSale.items.map((item, idx) => (
                    <div
                      key={`${item.productId}-${idx}`}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">{item.name}</p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {item.quantity} x {formatMT(item.unitPrice)} · Custo:{' '}
                          {formatMT(item.lineCost)}
                        </p>
                      </div>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {formatMT(item.lineTotal)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5 rounded-xl bg-slate-50 p-4 text-sm tabular-nums">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span>{formatMT(selectedSale.subtotal)}</span>
                </div>
                {selectedSale.discountAmount > 0 && (
                  <div className="flex justify-between text-amber-800">
                    <span>Desconto</span>
                    <span>-{formatMT(selectedSale.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-extrabold text-slate-900">
                  <span>Total</span>
                  <span className={selectedSale.status === 'voided' ? 'line-through text-slate-400' : 'text-brand'}>
                    {formatMT(selectedSale.total)}
                  </span>
                </div>
                <div className="flex justify-between pt-1 text-xs text-slate-500">
                  <span>Custo total</span>
                  <span>{formatMT(selectedSale.totalCost)}</span>
                </div>
                <div className="flex justify-between text-xs text-slate-600">
                  <span>Lucro bruto</span>
                  <span className="font-semibold">{formatMT(selectedSale.profit)}</span>
                </div>
                {selectedSale.paymentMethod === 'cash' ? (
                  <>
                    <div className="flex justify-between text-xs text-slate-600">
                      <span>Recebido</span>
                      <span>{formatMT(selectedSale.amountReceived)}</span>
                    </div>
                    <div className="flex justify-between text-xs font-semibold text-brand">
                      <span>Troco</span>
                      <span>{formatMT(selectedSale.change)}</span>
                    </div>
                  </>
                ) : (
                  selectedSale.paymentReference && (
                    <div className="flex justify-between text-xs text-slate-700">
                      <span>Referência</span>
                      <span className="font-mono font-bold">{selectedSale.paymentReference}</span>
                    </div>
                  )
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5 border-t border-slate-200 p-4">
              <button
                type="button"
                onClick={() => onReprintSale(selectedSale)}
                className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-bold text-white hover:bg-brand-700"
              >
                <Printer className="h-4 w-4" />
                Reimprimir / PDF
              </button>
              {selectedSale.status === 'completed' && (
                <button
                  type="button"
                  onClick={() => {
                    setVoidTarget(selectedSale);
                    setVoidReason('');
                    setVoidError(null);
                  }}
                  className="flex h-12 items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-4 text-sm font-bold text-red-700 hover:bg-red-50"
                >
                  <Ban className="h-4 w-4" />
                  Anular
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Void Sale Confirmation Modal */}
      {voidTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Anular Venda"
        >
          <form
            onSubmit={handleConfirmVoid}
            className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-5 w-5 text-red-600" />
                <h2 className="text-lg font-bold text-slate-900">Anular Venda</h2>
              </div>
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
                aria-label="Cancelar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-2 text-sm text-slate-600">
              A venda <strong className="font-mono">{voidTarget.receiptNumber}</strong> (
              <strong className="tabular-nums">{formatMT(voidTarget.total)}</strong>) não será
              apagada: ficará marcada como <strong>Anulada</strong>, o stock dos produtos será
              reposto automaticamente e o valor será excluído dos totais.
            </p>

            <div className="mt-4 space-y-2.5">
              <label className="block text-sm font-semibold text-slate-700">
                Motivo da anulação *
              </label>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_VOID_REASONS.map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => setVoidReason(reason)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      voidReason === reason
                        ? 'border-red-600 bg-red-50 text-red-700'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {reason}
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                required
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="Descreva o motivo da anulação..."
                className="w-full rounded-xl border border-slate-300 p-3 text-sm text-slate-900 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-200"
              />
            </div>

            {voidError && (
              <p className="mt-2 text-xs font-semibold text-red-700">{voidError}</p>
            )}

            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                className="h-12 flex-1 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-700 hover:bg-slate-50"
              >
                Voltar
              </button>
              <button
                type="submit"
                disabled={voiding || !voidReason.trim()}
                className="h-12 flex-[1.5] rounded-xl bg-red-600 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {voiding ? 'A anular...' : 'Confirmar Anulação'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
