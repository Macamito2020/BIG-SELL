/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {
  Calendar,
  Check,
  Clock,
  Download,
  Package,
  RefreshCw,
  Settings,
  ShoppingBag,
  WifiOff,
  X,
} from 'lucide-react';
import {
  db,
  DEFAULT_WAREHOUSE_SETTINGS,
  ensureWarehouseInitialized,
  exportFullBackup,
  requestPersistentStorage,
  shouldShowDailyBackupReminder,
} from './db/warehouseDatabase';
import {
  translations,
  type Language,
  type WarehouseCartItem,
  type WarehouseProduct,
  type WarehouseSale,
} from './types/warehouse';
import {useOnlineStatus, usePWAUpdate} from './hooks/usePWAUpdate';
import {createBackupPdf, shareOrDownloadPdf} from './services/pdfService';
import {toLocalDateInputValue} from './utils/format';
import {PosView} from './views/PosView';
import {ProductsView} from './views/ProductsView';
import {HistoryView} from './views/HistoryView';
import {ReportsView} from './views/ReportsView';
import {SettingsView} from './views/SettingsView';
import {ReceiptModal} from './components/ReceiptModal';
import {ProductDetailModal} from './components/ProductDetailModal';
import {PWAInstallButton} from './components/PWAInstallButton';

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}

export type WarehouseSection = 'pos' | 'products' | 'history' | 'reports' | 'settings';

export default function App() {
  const [section, setSection] = useState<WarehouseSection>('pos');
  const [ready, setReady] = useState(false);
  const [storagePersisted, setStoragePersisted] = useState<boolean | null>(null);

  // Cart state for warehouse counter pickup (persists across tabs & blocks PWA reload)
  const [cart, setCart] = useState<WarehouseCartItem[]>([]);

  // Receipt modal state
  const [receiptModalSale, setReceiptModalSale] = useState<WarehouseSale | null>(null);
  const [receiptIsNewSale, setReceiptIsNewSale] = useState(false);

  // Shared product detail modal (accessible from every tab and receipt!)
  const [detailProductId, setDetailProductId] = useState<number | null>(null);
  const [stockEntryRequest, setStockEntryRequest] = useState<WarehouseProduct | null>(null);

  // Toast state
  const [toast, setToast] = useState<ToastState | null>(null);

  const notify = useCallback((message: string, tone: 'success' | 'error' | 'info' = 'info') => {
    setToast({id: Date.now(), message, tone});
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    let mounted = true;
    const boot = async () => {
      await ensureWarehouseInitialized();
      const persistRes = await requestPersistentStorage();
      if (mounted) {
        setStoragePersisted(persistRes.persisted);
        setReady(true);
      }
    };
    void boot();
    return () => {
      mounted = false;
    };
  }, []);

  const products = useLiveQuery(() => db.products.toArray(), [], [] as WarehouseProduct[]);
  const sales = useLiveQuery(() => db.sales.toArray(), [], [] as WarehouseSale[]);
  const settings = useLiveQuery(
    async () => (await db.settings.get('store')) ?? DEFAULT_WAREHOUSE_SETTINGS,
    [],
    DEFAULT_WAREHOUSE_SETTINGS,
  );

  const lang: Language = settings.language === 'en' ? 'en' : 'pt';
  const t = translations[lang] || translations.pt;

  useEffect(() => {
    document.documentElement.lang = lang === 'en' ? 'en' : 'pt-MZ';
  }, [lang]);

  const NAV_ITEMS: {
    id: WarehouseSection;
    label: string;
    icon: React.ComponentType<{className?: string}>;
  }[] = [
    {id: 'pos', label: t.navSales, icon: ShoppingBag},
    {id: 'products', label: t.navProducts, icon: Package},
    {id: 'history', label: t.navHistory, icon: Clock},
    {id: 'reports', label: t.navReports, icon: Calendar},
    {id: 'settings', label: t.navSettings, icon: Settings},
  ];

  // Keep cart synced with live stock changes
  useEffect(() => {
    if (cart.length === 0 || products.length === 0) return;
    const map = new Map(products.map((p) => [p.id!, p]));
    setCart((prev) =>
      prev
        .map((item) => {
          const live = map.get(item.productId);
          if (!live || !live.active || live.stock <= 0) return null;
          return {
            ...item,
            name: live.name,
            category: live.category,
            maxStock: live.stock,
            quantity: Math.min(item.quantity, live.stock),
          };
        })
        .filter((x): x is WarehouseCartItem => x !== null),
    );
  }, [products]);

  const hasActiveSale = cart.length > 0;
  const isOnline = useOnlineStatus();
  const {updateAvailable, confirmUpdate, dismissUpdate} = usePWAUpdate(hasActiveSale);

  const lowStockCount = useMemo(
    () => products.filter((p) => p.active && p.stock <= p.minStock).length,
    [products],
  );

  const showBackupReminder = useMemo(
    () => ready && shouldShowDailyBackupReminder(settings) && !hasActiveSale,
    [ready, settings, hasActiveSale],
  );

  const handleAddToCart = useCallback(
    (product: WarehouseProduct) => {
      if (!product.id) return;
      if (product.stock <= 0) {
        notify(`"${product.name}" ${t.errorInsufficientStock}`, 'error');
        return;
      }

      setCart((prev) => {
        const existing = prev.find((i) => i.productId === product.id);
        if (existing) {
          if (existing.quantity >= product.stock) {
            notify(`${t.stockLimitReached} "${product.name}" (${product.stock} ${t.unitShort}).`, 'error');
            return prev;
          }
          return prev.map((i) =>
            i.productId === product.id
              ? {...i, quantity: i.quantity + 1, maxStock: product.stock}
              : i,
          );
        }
        return [
          ...prev,
          {
            productId: product.id!,
            name: product.name,
            category: product.category,
            quantity: 1,
            maxStock: product.stock,
          },
        ];
      });
    },
    [notify, t.errorInsufficientStock, t.stockLimitReached, t.unitShort],
  );

  const handleUpdateQty = useCallback((productId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.productId !== productId) return item;
          const next = item.quantity + delta;
          if (next <= 0) return null;
          return {...item, quantity: Math.min(next, item.maxStock)};
        })
        .filter((x): x is WarehouseCartItem => x !== null),
    );
  }, []);

  const handleSetQty = useCallback(
    (productId: number, rawQty: number) => {
      const target = Math.floor(rawQty);
      if (!Number.isFinite(target) || target < 1) return;
      setCart((prev) =>
        prev.map((item) => {
          if (item.productId !== productId) return item;
          if (target > item.maxStock) {
            notify(
              `${t.stockLimitReached} "${item.name}" (${item.maxStock} ${t.unitShort}).`,
              'error',
            );
            return {...item, quantity: item.maxStock};
          }
          return {...item, quantity: target};
        }),
      );
    },
    [notify, t.stockLimitReached, t.unitShort],
  );

  const handleRemoveItem = useCallback((productId: number) => {
    setCart((prev) => prev.filter((item) => item.productId !== productId));
  }, []);

  const handleClearCart = useCallback(() => {
    setCart([]);
  }, []);

  const handleSaleCompleted = useCallback(
    (savedSale: WarehouseSale) => {
      setCart([]);
      setReceiptModalSale(savedSale);
      setReceiptIsNewSale(true);
      notify(t.successSaleRegistered, 'success');
    },
    [notify, t.successSaleRegistered],
  );

  const handleOpenReceiptByNumber = useCallback(
    (receiptNumber: string) => {
      const match = sales.find((s) => s.receiptNumber === receiptNumber);
      if (match) {
        setReceiptModalSale(match);
        setReceiptIsNewSale(false);
      } else {
        void db.sales
          .where('receiptNumber')
          .equals(receiptNumber)
          .first()
          .then((found) => {
            if (found) {
              setReceiptModalSale(found);
              setReceiptIsNewSale(false);
            }
          });
      }
    },
    [sales],
  );

  const handleQuickBackupNow = async () => {
    try {
      const payload = await exportFullBackup();
      const doc = createBackupPdf(payload, lang);
      const stamp = toLocalDateInputValue(new Date());
      const filename = `copia-armazem-central-${stamp}.pdf`;
      await shareOrDownloadPdf(
        doc,
        filename,
        `${t.backupTitle} — ${stamp}`,
        true,
      );
      notify(t.backupExported, 'success');
    } catch {
      notify(t.backupExportError, 'error');
    }
  };

  const handleDismissBackupToday = async () => {
    await db.settings.put({
      ...settings,
      backupReminderDismissedDate: toLocalDateInputValue(new Date()),
    });
  };

  const detailProductFallback = useMemo(
    () => (detailProductId ? products.find((p) => p.id === detailProductId) ?? null : null),
    [detailProductId, products],
  );

  if (!ready) {
    return (
      <div className="flex h-screen items-center justify-center bg-canvas">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-pulse rounded-2xl bg-brand" />
          <p className="mt-3 text-sm font-semibold text-slate-600">{t.preparingApp}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-canvas text-slate-900 md:flex-row">
      {/* Persistent Left Sidebar from 768px (md:) upwards */}
      <aside className="hidden shrink-0 flex-col border-r border-slate-200 bg-white md:flex md:w-[84px] lg:w-[224px]">
        <div className="flex h-16 items-center justify-center gap-2.5 border-b border-slate-200 px-3 lg:justify-start lg:px-5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand text-sm font-extrabold text-white">
            AC
          </div>
          <span className="hidden truncate text-base font-extrabold tracking-tight text-slate-900 lg:inline">
            {settings.storeName || t.appTitle}
          </span>
        </div>

        <nav className="flex-1 space-y-1 p-2.5 lg:p-3" aria-label="Menu">
          {NAV_ITEMS.map(({id, label, icon: Icon}) => {
            const active = section === id;
            const showLowDot = id === 'products' && lowStockCount > 0;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                className={`relative flex h-12 w-full items-center justify-center gap-3 rounded-xl px-3 text-sm font-bold transition-colors whitespace-nowrap lg:justify-start ${
                  active
                    ? 'bg-brand-50 text-brand'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
                title={label}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span className="hidden lg:inline">{label}</span>
                {showLowDot && (
                  <span className="ml-auto hidden text-xs font-extrabold text-amber-700 tabular-nums lg:inline">
                    {lowStockCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-slate-200 p-2.5 lg:p-3">
          <div className="hidden lg:block">
            <PWAInstallButton lang={lang} />
          </div>
          {!isOnline && (
            <div className="flex items-center justify-center gap-2 rounded-xl bg-amber-50 px-2.5 py-2 text-xs font-semibold text-amber-800 lg:justify-start">
              <WifiOff className="h-4 w-4 shrink-0" />
              <span className="hidden lg:inline">{t.offline}</span>
            </div>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Compact Mobile Top Header (< 768px) */}
        <header className="pt-safe flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5 md:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand text-xs font-extrabold text-white">
              AC
            </div>
            <span className="truncate text-base font-extrabold tracking-tight text-slate-900">
              {settings.storeName || t.appTitle}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {!isOnline && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 whitespace-nowrap">
                <WifiOff className="h-3.5 w-3.5" />
                Offline
              </span>
            )}
            <PWAInstallButton compact lang={lang} />
          </div>
        </header>

        {updateAvailable && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand/20 bg-brand-50 px-4 py-2.5 text-sm text-brand-900">
            <div className="flex items-center gap-2 font-semibold">
              <RefreshCw className="h-4 w-4 shrink-0 text-brand" />
              <span>{t.updateAvailable}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={dismissUpdate}
                className="h-9 rounded-lg px-3 text-xs font-semibold text-slate-600 hover:bg-white/70"
              >
                {t.later}
              </button>
              <button
                type="button"
                onClick={() => void confirmUpdate()}
                className="h-9 rounded-lg bg-brand px-3.5 text-xs font-bold text-white hover:bg-brand-700"
              >
                {t.updateNow}
              </button>
            </div>
          </div>
        )}

        {showBackupReminder && section !== 'settings' && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50/90 px-4 py-2 text-xs text-amber-950">
            <div className="flex items-center gap-2">
              <Download className="h-4 w-4 shrink-0 text-amber-700" />
              <span>{t.dailyBackupReminder}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleQuickBackupNow()}
                className="h-8 rounded-lg bg-amber-700 px-3 text-xs font-bold text-white hover:bg-amber-800 whitespace-nowrap"
              >
                {t.exportJson}
              </button>
              <button
                type="button"
                onClick={() => void handleDismissBackupToday()}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-amber-800 hover:bg-amber-100"
                aria-label={t.remindTomorrow}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Active Section Workspace */}
        <main className="flex min-h-0 flex-1 overflow-hidden">
          {section === 'pos' && (
            <PosView
              products={products}
              sales={sales}
              cart={cart}
              onAddToCart={handleAddToCart}
              onUpdateQty={handleUpdateQty}
              onSetQty={handleSetQty}
              onRemoveItem={handleRemoveItem}
              onClearCart={handleClearCart}
              onSaleCompleted={handleSaleCompleted}
              onOpenReceipt={(sale) => {
                setReceiptModalSale(sale);
                setReceiptIsNewSale(false);
              }}
              onOpenProductDetail={setDetailProductId}
              onNotify={notify}
              onGoToProducts={() => setSection('products')}
              lang={lang}
            />
          )}

          {section === 'products' && (
            <ProductsView
              products={products}
              onNotify={notify}
              onOpenProductDetail={setDetailProductId}
              stockEntryRequest={stockEntryRequest}
              onClearStockEntryRequest={() => setStockEntryRequest(null)}
              lang={lang}
            />
          )}

          {section === 'history' && (
            <HistoryView
              sales={sales}
              onReprintSale={(sale) => {
                setReceiptModalSale(sale);
                setReceiptIsNewSale(false);
              }}
              onOpenProductDetail={setDetailProductId}
              onNotify={notify}
              lang={lang}
            />
          )}

          {section === 'reports' && (
            <ReportsView
              sales={sales}
              settings={settings}
              onOpenReceipt={(sale) => {
                setReceiptModalSale(sale);
                setReceiptIsNewSale(false);
              }}
              onOpenProductDetail={setDetailProductId}
              onNotify={notify}
              lang={lang}
            />
          )}

          {section === 'settings' && (
            <SettingsView
              settings={settings}
              productsCount={products.length}
              salesCount={sales.length}
              storagePersisted={storagePersisted}
              onStoragePersistedChange={setStoragePersisted}
              onNotify={notify}
              lang={lang}
            />
          )}
        </main>
      </div>

      {/* Fixed Bottom Navigation Bar on Mobile (< 768px) */}
      <nav
        className="pb-safe fixed bottom-0 left-0 right-0 z-30 grid h-16 grid-cols-5 border-t border-slate-200 bg-white/95 backdrop-blur-sm md:hidden"
        aria-label="Menu"
      >
        {NAV_ITEMS.map(({id, label, icon: Icon}) => {
          const active = section === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold transition-colors ${
                active ? 'text-brand' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Shared Product Detail Modal */}
      <ProductDetailModal
        productId={detailProductId}
        productFallback={detailProductFallback}
        lang={lang}
        onClose={() => setDetailProductId(null)}
        onOpenReceipt={handleOpenReceiptByNumber}
        onAddStockClick={(product) => {
          setStockEntryRequest(product);
          setSection('products');
        }}
      />

      {/* Receipt Preview & Print / PDF Share Modal */}
      <ReceiptModal
        sale={receiptModalSale}
        settings={settings}
        isNewSale={receiptIsNewSale}
        onClose={() => setReceiptModalSale(null)}
        onNotify={notify}
        onProductClick={(productId) => setDetailProductId(productId)}
        lang={lang}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`animate-toast fixed left-1/2 top-4 z-[70] flex max-w-md -translate-x-1/2 items-center gap-2.5 rounded-2xl px-4 py-3 text-sm font-semibold text-white shadow-lg ${
            toast.tone === 'error'
              ? 'bg-red-700'
              : toast.tone === 'success'
              ? 'bg-brand'
              : 'bg-slate-900'
          }`}
        >
          {toast.tone === 'success' && <Check className="h-4 w-4 shrink-0" />}
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="rounded-lg p-1 text-white/80 hover:text-white"
            aria-label={t.close}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
