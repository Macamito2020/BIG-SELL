import React, {useMemo, useState} from 'react';
import {AlertTriangle, Ban, Eye, Printer, Receipt, Search, X} from 'lucide-react';
import {voidWarehouseSale} from '../db/warehouseDatabase';
import {
  formatLargeReceiptNumber,
  translations,
  type Language,
  type WarehouseSale,
} from '../types/warehouse';
import {formatDateTime} from '../utils/format';

interface HistoryViewProps {
  sales: WarehouseSale[];
  onReprintSale: (sale: WarehouseSale) => void;
  onOpenProductDetail: (productId: number) => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  lang: Language;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  sales,
  onReprintSale,
  onOpenProductDetail,
  onNotify,
  lang,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'voided'>('all');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7d' | '30d'>('all');

  const [selectedSale, setSelectedSale] = useState<WarehouseSale | null>(null);
  const [voidTarget, setVoidTarget] = useState<WarehouseSale | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voiding, setVoiding] = useState(false);
  const [voidError, setVoidError] = useState<string | null>(null);

  const t = translations[lang] || translations.pt;

  const filteredSales = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const start7d = now.getTime() - 7 * 24 * 60 * 60 * 1000;
    const start30d = now.getTime() - 30 * 24 * 60 * 60 * 1000;

    return sales
      .filter((sale) => {
        if (statusFilter !== 'all' && sale.status !== statusFilter) return false;

        const saleTime = new Date(sale.createdAt).getTime();
        if (dateFilter === 'today' && saleTime < startToday) return false;
        if (dateFilter === '7d' && saleTime < start7d) return false;
        if (dateFilter === '30d' && saleTime < start30d) return false;

        if (!q) return true;
        return (
          sale.receiptNumber.toLowerCase().includes(q) ||
          formatLargeReceiptNumber(sale.receiptNumber, sale.sequenceNumber)
            .toLowerCase()
            .includes(q) ||
          sale.items.some(
            (i) => i.name.toLowerCase().includes(q) || i.category.toLowerCase().includes(q),
          )
        );
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [sales, search, statusFilter, dateFilter]);

  const activeTotals = useMemo(() => {
    const valid = filteredSales.filter((s) => s.status === 'completed');
    const voided = filteredSales.filter((s) => s.status === 'voided');
    const totalUnits = valid.reduce(
      (sum, s) => sum + s.items.reduce((acc, i) => acc + i.quantity, 0),
      0,
    );
    return {
      count: valid.length,
      voidedCount: voided.length,
      totalUnits,
    };
  }, [filteredSales]);

  const handleConfirmVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTarget?.id) return;
    if (!voidReason.trim()) {
      setVoidError(t.voidReasonRequired);
      return;
    }

    setVoiding(true);
    setVoidError(null);
    try {
      const updated = await voidWarehouseSale(voidTarget.id, voidReason, lang);
      onNotify(`${updated.receiptNumber} ${t.receiptVoidedSuccess}`, 'info');
      setVoidTarget(null);
      setVoidReason('');
      if (selectedSale?.id === updated.id) {
        setSelectedSale(updated);
      }
    } catch (err) {
      setVoidError(err instanceof Error ? err.message : t.errorRegisterSale);
    } finally {
      setVoiding(false);
    }
  };

  return (
    <div className="pos-scroll flex-1 overflow-y-auto p-4 pb-24 md:p-6 md:pb-8">
      <div className="mx-auto max-w-6xl space-y-5">
        {/* Heading & Summary */}
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            {t.historyTitle}
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 tabular-nums">
            {activeTotals.count} {lang === 'en' ? 'valid receipts' : 'recibos válidos'} ·{' '}
            {activeTotals.voidedCount} {lang === 'en' ? 'voided' : 'anulados'} ·{' '}
            {activeTotals.totalUnits} {t.units}
          </p>
        </div>

        {/* Search & Filters */}
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.searchHistoryPlaceholder}
              className="h-12 w-full rounded-2xl border border-slate-200 bg-white pl-11 pr-4 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-xl bg-slate-200/60 p-1">
              {(
                [
                  {id: 'all', label: t.periodAll},
                  {id: 'today', label: t.periodToday},
                  {id: '7d', label: t.period7d},
                  {id: '30d', label: t.period30d},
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

            <div className="flex items-center gap-1 rounded-xl bg-slate-200/60 p-1">
              {(
                [
                  {id: 'all', label: t.statusAll},
                  {id: 'completed', label: t.statusCompleted},
                  {id: 'voided', label: t.statusVoided},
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
              <p className="mt-2 text-sm font-semibold text-slate-700">{t.noReceiptsFound}</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredSales.map((sale) => {
                const isVoided = sale.status === 'voided';
                const bigNum = formatLargeReceiptNumber(sale.receiptNumber, sale.sequenceNumber);

                return (
                  <div
                    key={sale.id}
                    className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between ${
                      isVoided ? 'bg-red-50/35' : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                        <span className="font-mono text-base font-extrabold text-brand tabular-nums">
                          {bigNum}
                        </span>
                        <span className="font-mono text-xs font-bold text-slate-600 tabular-nums">
                          {sale.receiptNumber}
                        </span>
                        <span className="text-xs text-slate-400">·</span>
                        <span className="text-xs text-slate-600 tabular-nums">
                          {formatDateTime(sale.createdAt)}
                        </span>
                        {isVoided && (
                          <>
                            <span className="text-xs text-slate-400">·</span>
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-red-700">
                              <Ban className="h-3.5 w-3.5" />
                              {t.voidedBadge}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-700">
                        {sale.items.map((item, idx) => (
                          <span key={`${item.productId}-${idx}`} className="inline-flex items-baseline gap-1">
                            <span className="text-xs font-bold text-slate-500 tabular-nums">
                              {item.quantity}x
                            </span>
                            <button
                              type="button"
                              onClick={() => onOpenProductDetail(item.productId)}
                              className="font-semibold text-slate-900 hover:text-brand"
                              title={t.tapNameForDetails}
                            >
                              {item.name}
                            </button>
                          </span>
                        ))}
                      </div>

                      {isVoided && sale.voidReason && (
                        <p className="mt-1 text-xs text-red-700">
                          {t.reasonLabel}: {sale.voidReason}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedSale(sale)}
                        className="flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                      >
                        <Eye className="h-4 w-4" />
                        {t.details}
                      </button>

                      <button
                        type="button"
                        onClick={() => onReprintSale(sale)}
                        className="flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                      >
                        <Printer className="h-4 w-4" />
                        {t.reprint}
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
                          {t.voidAction}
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
        >
          <div className="animate-modal-zoom flex max-h-[90vh] w-full max-w-lg flex-col rounded-t-3xl bg-white shadow-xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-2xl font-extrabold text-brand tabular-nums">
                    {formatLargeReceiptNumber(
                      selectedSale.receiptNumber,
                      selectedSale.sequenceNumber,
                    )}
                  </span>
                  <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums">
                    {selectedSale.receiptNumber}
                  </span>
                </div>
                <p className="text-xs text-slate-500 tabular-nums">
                  {formatDateTime(selectedSale.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSale(null)}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
                aria-label={t.close}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="pos-scroll flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {selectedSale.status === 'voided' && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800">
                  <div className="font-bold">{t.receiptVoidedNotice}</div>
                  <p className="mt-0.5 text-xs">
                    {t.reasonLabel}: {selectedSale.voidReason}
                  </p>
                  {selectedSale.voidedAt && (
                    <p className="mt-0.5 text-xs tabular-nums">
                      {t.voidedAtLabel}: {formatDateTime(selectedSale.voidedAt)}
                    </p>
                  )}
                </div>
              )}

              <div>
                <h3 className="mb-2 text-xs font-bold text-slate-500">{t.productsForPickup}</h3>
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {selectedSale.items.map((item, idx) => (
                    <div
                      key={`${item.productId}-${idx}`}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
                    >
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onOpenProductDetail(item.productId)}
                          className="text-left font-semibold text-slate-900 hover:text-brand"
                          title={t.tapNameForDetails}
                        >
                          {item.name}
                        </button>
                        <p className="text-xs text-slate-500">{item.category}</p>
                      </div>
                      <span className="shrink-0 font-extrabold text-brand tabular-nums">
                        {item.quantity} {t.unitShort}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex gap-2.5 border-t border-slate-200 p-4">
              <button
                type="button"
                onClick={() => onReprintSale(selectedSale)}
                className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-bold text-white hover:bg-brand-700"
              >
                <Printer className="h-4 w-4" />
                {t.reprintPdf}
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
                  {t.voidAction}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Void Modal */}
      {voidTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleConfirmVoid}
            className="animate-modal-zoom w-full max-w-md space-y-4 rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-5 w-5 text-red-600" />
                <h2 className="text-lg font-bold text-slate-900">{t.voidReceiptTitle}</h2>
              </div>
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
                aria-label={t.close}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-sm text-slate-600">
              <strong className="font-mono text-slate-900">{voidTarget.receiptNumber}</strong>{' '}
              {t.voidReceiptDesc}
            </p>

            <div className="space-y-2">
              <label className="block text-sm font-semibold text-slate-700">
                {t.voidReasonLabel}
              </label>
              <div className="flex flex-wrap gap-1.5">
                {t.quickVoidReasons.map((reason) => (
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
                placeholder={t.voidReasonPlaceholder}
                className="w-full rounded-xl border border-slate-300 p-3 text-sm text-slate-900 focus:border-red-500 focus:outline-none"
              />
            </div>

            {voidError && <p className="text-xs font-semibold text-red-700">{voidError}</p>}

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                className="h-12 flex-1 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-700"
              >
                {t.back}
              </button>
              <button
                type="submit"
                disabled={voiding || !voidReason.trim()}
                className="h-12 flex-[1.5] rounded-xl bg-red-600 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {voiding ? t.voiding : t.confirmVoid}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
