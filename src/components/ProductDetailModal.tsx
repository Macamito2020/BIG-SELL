import React, {useMemo} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Clock,
  Edit3,
  PackagePlus,
  Receipt,
  RotateCcw,
  X,
} from 'lucide-react';
import {db} from '../db/warehouseDatabase';
import {
  translations,
  type AuditAction,
  type Language,
  type ProductAuditLog,
  type WarehouseProduct,
} from '../types/warehouse';
import {formatDateTime} from '../utils/format';

interface ProductDetailModalProps {
  productId: number | null;
  productFallback?: WarehouseProduct | null;
  lang: Language;
  onClose: () => void;
  onOpenReceipt: (receiptNumber: string) => void;
  onAddStockClick?: (product: WarehouseProduct) => void;
}

function getActionStyle(action: AuditAction): {
  bg: string;
  text: string;
  icon: React.ComponentType<{className?: string}>;
} {
  switch (action) {
    case 'create':
      return {bg: 'bg-sky-50', text: 'text-sky-700', icon: PackagePlus};
    case 'update':
      return {bg: 'bg-slate-100', text: 'text-slate-700', icon: Edit3};
    case 'stock_entry':
      return {bg: 'bg-brand-50', text: 'text-brand', icon: ArrowDownLeft};
    case 'sale':
      return {bg: 'bg-amber-50', text: 'text-amber-700', icon: ArrowUpRight};
    case 'sale_void':
      return {bg: 'bg-red-50', text: 'text-red-700', icon: RotateCcw};
  }
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  productId,
  productFallback,
  lang,
  onClose,
  onOpenReceipt,
  onAddStockClick,
}) => {
  const t = translations[lang] || translations.pt;

  const liveProduct = useLiveQuery(
    async () => (productId ? await db.products.get(productId) : undefined),
    [productId],
    undefined,
  );

  const product = liveProduct ?? productFallback ?? null;

  const productAudits = useLiveQuery(
    async () => {
      if (!productId) return [] as ProductAuditLog[];
      // Dexie sortBy always sorts ascending; reverse the array after sorting so newest is first
      const logs = await db.auditLogs.where('productId').equals(productId).sortBy('createdAt');
      return logs.sort((a, b) => {
        const dt = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        if (dt !== 0) return dt;
        return (b.id ?? 0) - (a.id ?? 0);
      });
    },
    [productId],
    [] as ProductAuditLog[],
  );

  const stats = useMemo(() => {
    let initialFromLog: number | null = null;
    let totalEntries = 0;
    let totalSold = 0;
    let totalVoidReturned = 0;

    for (const log of productAudits) {
      if (log.action === 'create') {
        initialFromLog = log.quantityDelta ?? 0;
      } else if (log.action === 'stock_entry') {
        totalEntries += Math.max(0, log.quantityDelta ?? 0);
      } else if (log.action === 'sale') {
        totalSold += Math.abs(log.quantityDelta ?? 0);
      } else if (log.action === 'sale_void') {
        totalVoidReturned += Math.max(0, log.quantityDelta ?? 0);
      }
    }

    const netSold = Math.max(0, totalSold - totalVoidReturned);
    const initialStock =
      typeof product?.initialStock === 'number'
        ? product.initialStock
        : initialFromLog !== null
        ? initialFromLog
        : product
        ? Math.max(0, product.stock + netSold - totalEntries)
        : 0;

    return {
      initialStock,
      totalEntries,
      totalSold: netSold,
      totalVoidReturned,
    };
  }, [product, productAudits]);

  if (!productId || !product) return null;

  const actionLabel = (action: AuditAction) => {
    switch (action) {
      case 'create':
        return t.actionCreate;
      case 'update':
        return t.actionUpdate;
      case 'stock_entry':
        return t.actionStockEntry;
      case 'sale':
        return t.actionSale;
      case 'sale_void':
        return t.actionSaleVoid;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t.productDetails}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col rounded-t-3xl bg-white shadow-xl sm:rounded-2xl animate-modal-zoom">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold text-slate-900 leading-snug">{product.name}</h2>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {product.category}
              {product.barcode ? ` · ${t.codeLabel} ${product.barcode}` : ''}
            </p>
            <p className="mt-1 text-xs font-medium text-slate-600 tabular-nums">
              {t.dateRegistered}:{' '}
              <span className="font-semibold text-slate-800">
                {product.createdAt ? formatDateTime(product.createdAt) : t.unknownDate}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
            aria-label={t.close}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="pos-scroll flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* Stock Summary Grid */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center tabular-nums">
              <div className="text-[11px] font-semibold text-slate-500">{t.initialStock}</div>
              <div className="mt-1 text-xl font-extrabold text-slate-900">{stats.initialStock}</div>
            </div>
            <div className="rounded-xl border border-brand/20 bg-brand-50/70 p-3 text-center tabular-nums">
              <div className="text-[11px] font-semibold text-brand">{t.totalEntries}</div>
              <div className="mt-1 text-xl font-extrabold text-brand">+{stats.totalEntries}</div>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-center tabular-nums">
              <div className="text-[11px] font-semibold text-amber-800">{t.totalSold}</div>
              <div className="mt-1 text-xl font-extrabold text-amber-700">{stats.totalSold}</div>
            </div>
            <div className="rounded-xl border border-slate-900/15 bg-slate-900 p-3 text-center tabular-nums">
              <div className="text-[11px] font-semibold text-slate-300">{t.remainingStock}</div>
              <div className="mt-1 text-xl font-extrabold text-white">{product.stock}</div>
            </div>
          </div>

          {stats.totalVoidReturned > 0 && (
            <p className="text-xs text-slate-500 tabular-nums">
              {stats.totalVoidReturned} {t.unitShort} {t.voidedReturned}.
            </p>
          )}

          {/* Chronological Audit Timeline */}
          <div>
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Clock className="h-4 w-4 text-brand" />
                {t.auditHistory}
              </h3>
              <span className="text-xs font-medium text-slate-400 tabular-nums">
                {productAudits.length}
              </span>
            </div>

            {productAudits.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                {t.noAuditLogs}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
                {productAudits.map((log) => {
                  const style = getActionStyle(log.action);
                  const Icon = style.icon;
                  return (
                    <div
                      key={log.id}
                      className="flex items-start gap-3 px-3.5 py-3 text-xs"
                    >
                      <div
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${style.bg} ${style.text}`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                          <span className={`font-bold ${style.text}`}>
                            {actionLabel(log.action)}
                            {typeof log.quantityDelta === 'number' && log.quantityDelta !== 0 && (
                              <span className="ml-1.5 font-extrabold tabular-nums">
                                ({log.quantityDelta > 0 ? `+${log.quantityDelta}` : log.quantityDelta}{' '}
                                {t.unitShort})
                              </span>
                            )}
                          </span>
                          <span className="text-[11px] text-slate-500 tabular-nums shrink-0">
                            {formatDateTime(log.createdAt)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-slate-700 leading-snug">{log.description}</p>
                        {log.meta?.reason && (
                          <p className="mt-0.5 text-slate-500">
                            {t.reasonLabel}: {log.meta.reason}
                          </p>
                        )}
                        {log.receiptNumber && (
                          <button
                            type="button"
                            onClick={() => onOpenReceipt(log.receiptNumber!)}
                            className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-brand-50 px-2.5 py-1 font-mono text-[11px] font-bold text-brand hover:bg-brand-100"
                          >
                            <Receipt className="h-3.5 w-3.5" />
                            {log.receiptNumber} · {t.openReceipt}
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

        {/* Footer */}
        <div className="flex gap-2.5 border-t border-slate-200 p-4">
          {onAddStockClick && product.active && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onAddStockClick(product);
              }}
              className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-bold text-white hover:bg-brand-700"
            >
              <PackagePlus className="h-4 w-4" />
              {t.addStock}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="h-12 flex-1 rounded-xl bg-slate-100 text-sm font-bold text-slate-700 hover:bg-slate-200"
          >
            {t.close}
          </button>
        </div>
      </div>
    </div>
  );
};
