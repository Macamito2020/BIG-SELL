import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {
  BarChart3,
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
  DEFAULT_SETTINGS,
  ensureInitialized,
  exportFullBackup,
  requestPersistentStorage,
  shouldShowDailyBackupReminder,
} from './db/database';
import type {AppSection, CartItem, DiscountType, Product, Sale} from './types/pos';
import {useOnlineStatus, usePWAUpdate} from './hooks/usePWAUpdate';
import {toLocalDateInputValue} from './utils/format';
import {PosView} from './views/PosView';
import {ProductsView} from './views/ProductsView';
import {HistoryView} from './views/HistoryView';
import {ReportsView} from './views/ReportsView';
import {SettingsView} from './views/SettingsView';
import {ReceiptModal} from './components/ReceiptModal';
import {PWAInstallButton} from './components/PWAInstallButton';

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}

const NAV_ITEMS: {id: AppSection; label: string; icon: React.ComponentType<{className?: string}>}[] =
  [
    {id: 'pos', label: 'Vendas', icon: ShoppingBag},
    {id: 'products', label: 'Produtos', icon: Package},
    {id: 'history', label: 'Histórico', icon: Clock},
    {id: 'reports', label: 'Relatórios', icon: BarChart3},
    {id: 'settings', label: 'Definições', icon: Settings},
  ];

export default function App() {
  const [section, setSection] = useState<AppSection>('pos');
  const [ready, setReady] = useState(false);
  const [storagePersisted, setStoragePersisted] = useState<boolean | null>(null);

  // Active sale state (lifted here so cart survives tab navigation and protects against PWA update reloads)
  const [cart, setCart] = useState<CartItem[]>([]);
  const [discountType, setDiscountType] = useState<DiscountType>('fixed');
  const [discountInput, setDiscountInput] = useState('');
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  // Receipt modal state (after completing a sale OR reprinting from history)
  const [receiptModalSale, setReceiptModalSale] = useState<Sale | null>(null);
  const [receiptIsNewSale, setReceiptIsNewSale] = useState(false);

  // Toast notifications
  const [toast, setToast] = useState<ToastState | null>(null);

  const notify = useCallback((message: string, tone: 'success' | 'error' | 'info' = 'info') => {
    setToast({id: Date.now(), message, tone});
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3600);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    let mounted = true;
    const boot = async () => {
      await ensureInitialized();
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

  const products = useLiveQuery(() => db.products.toArray(), [], [] as Product[]);
  const sales = useLiveQuery(() => db.sales.toArray(), [], [] as Sale[]);
  const settings = useLiveQuery(
    async () => (await db.settings.get('store')) ?? DEFAULT_SETTINGS,
    [],
    DEFAULT_SETTINGS,
  );

  // Keep cart maxStock synced if products change in IndexedDB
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
            unitPrice: live.price,
            unitCost: live.cost,
            maxStock: live.stock,
            quantity: Math.min(item.quantity, live.stock),
          };
        })
        .filter((x): x is CartItem => x !== null),
    );
  }, [products]);

  const hasActiveSale = cart.length > 0 || checkoutOpen;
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
    (product: Product) => {
      if (!product.id) return;
      if (product.stock <= 0) {
        notify(`"${product.name}" está sem stock.`, 'error');
        return;
      }

      setCart((prev) => {
        const existing = prev.find((i) => i.productId === product.id);
        if (existing) {
          if (existing.quantity >= product.stock) {
            notify(`Limite de stock atingido para "${product.name}" (${product.stock} un.).`, 'error');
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
            barcode: product.barcode,
            category: product.category,
            unitPrice: product.price,
            unitCost: product.cost,
            quantity: 1,
            maxStock: product.stock,
          },
        ];
      });
    },
    [notify],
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
        .filter((x): x is CartItem => x !== null),
    );
  }, []);

  const handleRemoveItem = useCallback((productId: number) => {
    setCart((prev) => prev.filter((item) => item.productId !== productId));
  }, []);

  const handleClearCart = useCallback(() => {
    setCart([]);
    setDiscountInput('');
    setDiscountType('fixed');
  }, []);

  const handleSaleCompleted = useCallback(
    (savedSale: Sale) => {
      setCheckoutOpen(false);
      setCart([]);
      setDiscountInput('');
      setDiscountType('fixed');
      setReceiptModalSale(savedSale);
      setReceiptIsNewSale(true);
      notify(`Venda ${savedSale.receiptNumber} registada com sucesso.`, 'success');
    },
    [notify],
  );

  const handleQuickBackupNow = async () => {
    try {
      const payload = await exportFullBackup();
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const stamp = toLocalDateInputValue(new Date());
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `copia-caixa-verde-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 400);
      notify('Cópia de segurança diária guardada em JSON.', 'success');
    } catch {
      notify('Não foi possível exportar a cópia de segurança.', 'error');
    }
  };

  const handleDismissBackupToday = async () => {
    await db.settings.put({
      ...settings,
      backupReminderDismissedDate: toLocalDateInputValue(new Date()),
    });
  };

  if (!ready) {
    return (
      <div className="flex h-screen items-center justify-center bg-canvas">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 rounded-2xl bg-brand" />
          <p className="mt-3 text-sm font-semibold text-slate-600">A preparar Caixa Verde PDV...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-canvas text-slate-900 md:flex-row">
      {/* Persistent Left Sidebar from 768px (md:) upwards */}
      <aside className="hidden md:flex md:w-[84px] lg:w-[224px] shrink-0 flex-col border-r border-slate-200 bg-white">
        {/* Brand */}
        <div className="flex h-16 items-center justify-center gap-2.5 border-b border-slate-200 px-3 lg:justify-start lg:px-5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand text-sm font-extrabold text-white">
            CV
          </div>
          <span className="hidden truncate text-base font-extrabold tracking-tight text-slate-900 lg:inline">
            Caixa Verde
          </span>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 p-2.5 lg:p-3" aria-label="Menu principal">
          {NAV_ITEMS.map(({id, label, icon: Icon}) => {
            const active = section === id;
            const showLowDot = id === 'products' && lowStockCount > 0;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                className={`relative flex h-12 w-full items-center justify-center gap-3 rounded-xl px-3 text-sm font-bold transition-colors lg:justify-start whitespace-nowrap ${
                  active
                    ? 'bg-brand-50 text-brand'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
                title={label}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span className="hidden lg:inline">{label}</span>
                {showLowDot && (
                  <span
                    className="hidden lg:inline ml-auto text-xs font-extrabold text-amber-700 tabular-nums"
                    title="Produtos com stock baixo"
                  >
                    {lowStockCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer: PWA Install + Offline status */}
        <div className="border-t border-slate-200 p-2.5 space-y-2 lg:p-3">
          <div className="hidden lg:block">
            <PWAInstallButton />
          </div>
          {!isOnline && (
            <div className="flex items-center justify-center gap-2 rounded-xl bg-amber-50 px-2.5 py-2 text-xs font-semibold text-amber-800 lg:justify-start">
              <WifiOff className="h-4 w-4 shrink-0" />
              <span className="hidden lg:inline">Modo offline</span>
            </div>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Compact Mobile Top Header (< 768px) */}
        <header className="flex h-13 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5 md:hidden pt-safe">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand text-xs font-extrabold text-white">
              CV
            </div>
            <span className="truncate text-base font-extrabold tracking-tight text-slate-900">
              {settings.storeName || 'Caixa Verde'}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!isOnline && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 whitespace-nowrap">
                <WifiOff className="h-3.5 w-3.5" />
                Offline
              </span>
            )}
            <PWAInstallButton compact />
          </div>
        </header>

        {/* Safe Manual PWA Update Banner (never shown during an active sale) */}
        {updateAvailable && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand/20 bg-brand-50 px-4 py-2.5 text-sm text-brand-900">
            <div className="flex items-center gap-2 font-semibold">
              <RefreshCw className="h-4 w-4 text-brand shrink-0" />
              <span>Nova versão do PDV disponível. Actualizar agora?</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={dismissUpdate}
                className="h-9 rounded-lg px-3 text-xs font-semibold text-slate-600 hover:bg-white/70"
              >
                Mais tarde
              </button>
              <button
                type="button"
                onClick={() => void confirmUpdate()}
                className="h-9 rounded-lg bg-brand px-3.5 text-xs font-bold text-white hover:bg-brand-700"
              >
                Actualizar
              </button>
            </div>
          </div>
        )}

        {/* Daily Backup Reminder Banner (non-intrusive, dismissed for the day or exported in 1 click) */}
        {showBackupReminder && section !== 'settings' && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50/90 px-4 py-2 text-xs text-amber-950">
            <div className="flex items-center gap-2">
              <Download className="h-4 w-4 shrink-0 text-amber-700" />
              <span>
                <strong>Lembrete diário:</strong> guarde uma cópia de segurança (JSON) das suas
                vendas e produtos.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleQuickBackupNow()}
                className="h-8 rounded-lg bg-amber-700 px-3 text-xs font-bold text-white hover:bg-amber-800 whitespace-nowrap"
              >
                Exportar JSON
              </button>
              <button
                type="button"
                onClick={() => void handleDismissBackupToday()}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-amber-800 hover:bg-amber-100"
                aria-label="Lembrar amanhã"
                title="Lembrar amanhã"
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
              cart={cart}
              discountType={discountType}
              discountInput={discountInput}
              checkoutOpen={checkoutOpen}
              onAddToCart={handleAddToCart}
              onUpdateQty={handleUpdateQty}
              onRemoveItem={handleRemoveItem}
              onClearCart={handleClearCart}
              onDiscountTypeChange={setDiscountType}
              onDiscountInputChange={setDiscountInput}
              onOpenCheckout={() => setCheckoutOpen(true)}
              onCloseCheckout={() => setCheckoutOpen(false)}
              onSaleCompleted={handleSaleCompleted}
              onNotify={notify}
              onGoToProducts={() => setSection('products')}
            />
          )}

          {section === 'products' && (
            <ProductsView products={products} onNotify={notify} />
          )}

          {section === 'history' && (
            <HistoryView
              sales={sales}
              onReprintSale={(sale) => {
                setReceiptModalSale(sale);
                setReceiptIsNewSale(false);
              }}
              onNotify={notify}
            />
          )}

          {section === 'reports' && (
            <ReportsView sales={sales} settings={settings} onNotify={notify} />
          )}

          {section === 'settings' && (
            <SettingsView
              settings={settings}
              productsCount={products.length}
              salesCount={sales.length}
              storagePersisted={storagePersisted}
              onStoragePersistedChange={setStoragePersisted}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Fixed Bottom Navigation Bar on Mobile (< 768px) */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-30 grid h-16 grid-cols-5 border-t border-slate-200 bg-white/95 backdrop-blur-sm md:hidden pb-safe"
        aria-label="Navegação inferior"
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

      {/* Receipt Preview & Print / PDF Share Modal */}
      <ReceiptModal
        sale={receiptModalSale}
        settings={settings}
        isNewSale={receiptIsNewSale}
        onClose={() => setReceiptModalSale(null)}
        onNotify={notify}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed left-1/2 top-4 z-[60] flex max-w-md -translate-x-1/2 items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold text-white shadow-lg ${
            toast.tone === 'error'
              ? 'bg-red-700'
              : toast.tone === 'success'
              ? 'bg-brand'
              : 'bg-slate-900'
          }`}
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="rounded-lg p-1 text-white/80 hover:text-white"
            aria-label="Fechar aviso"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
