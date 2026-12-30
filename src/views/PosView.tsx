import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  Ban,
  Barcode,
  Clock,
  Minus,
  Plus,
  Printer,
  Receipt,
  Search,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatLargeReceiptNumber,
  translations,
  type Language,
  type WarehouseCartItem,
  type WarehouseProduct,
  type WarehouseSale,
} from '../types/warehouse';
import {BarcodeScannerModal} from '../components/BarcodeScannerModal';
import {completeWarehouseSale} from '../db/warehouseDatabase';
import {formatDateTime} from '../utils/format';

interface PosViewProps {
  products: WarehouseProduct[];
  sales: WarehouseSale[];
  cart: WarehouseCartItem[];
  onAddToCart: (product: WarehouseProduct) => void;
  onUpdateQty: (productId: number, delta: number) => void;
  onSetQty: (productId: number, quantity: number) => void;
  onRemoveItem: (productId: number) => void;
  onClearCart: () => void;
  onSaleCompleted: (sale: WarehouseSale) => void;
  onOpenReceipt: (sale: WarehouseSale) => void;
  onOpenProductDetail: (productId: number) => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  onGoToProducts: () => void;
  lang: Language;
}

const ALL_CATEGORY = '__ALL__';

const CartQtyInput: React.FC<{
  value: number;
  maxStock: number;
  productName: string;
  onCommit: (qty: number) => void;
}> = ({value, maxStock, productName, onCommit}) => {
  const [draft, setDraft] = useState(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(String(value));
    }
  }, [value, focused]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digitsOnly = e.target.value.replace(/\D/g, '');
    if (digitsOnly === '') {
      setDraft('');
      return;
    }
    const parsed = Number.parseInt(digitsOnly, 10);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setDraft('');
      return;
    }
    if (parsed > maxStock) {
      setDraft(String(maxStock));
      onCommit(parsed);
      return;
    }
    setDraft(String(parsed));
    onCommit(parsed);
  };

  const handleBlur = () => {
    setFocused(false);
    const parsed = Number.parseInt(draft, 10);
    if (!draft || !Number.isFinite(parsed) || parsed <= 0) {
      setDraft(String(value));
      return;
    }
    const clamped = Math.min(parsed, maxStock);
    setDraft(String(clamped));
    if (clamped !== value) {
      onCommit(clamped);
    }
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      value={draft}
      onFocus={(e) => {
        setFocused(true);
        e.currentTarget.select();
      }}
      onChange={handleChange}
      onBlur={handleBlur}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur();
        }
      }}
      aria-label={productName}
      className="h-10 w-14 rounded-xl border border-slate-200 bg-white px-1 text-center font-bold text-slate-900 tabular-nums focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
    />
  );
};

export const PosView: React.FC<PosViewProps> = ({
  products,
  sales,
  cart,
  onAddToCart,
  onUpdateQty,
  onSetQty,
  onRemoveItem,
  onClearCart,
  onSaleCompleted,
  onOpenReceipt,
  onOpenProductDetail,
  onNotify,
  onGoToProducts,
  lang,
}) => {
  const [subTab, setSubTab] = useState<'new' | 'history'>('new');
  const [search, setSearch] = useState('');
  const [historySearch, setHistorySearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>(ALL_CATEGORY);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [confirmCheckoutOpen, setConfirmCheckoutOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [pendingFlightUnits, setPendingFlightUnits] = useState(0);

  const mobileCartWrapRef = useRef<HTMLDivElement | null>(null);
  const mobileCartBtnRef = useRef<HTMLButtonElement | null>(null);
  const desktopCartHeaderRef = useRef<HTMLDivElement | null>(null);
  const timersRef = useRef<number[]>([]);
  const rafsRef = useRef<number[]>([]);
  const flyingNodesRef = useRef<HTMLElement[]>([]);

  useEffect(() => {
    const timers = timersRef.current;
    const rafs = rafsRef.current;
    const nodes = flyingNodesRef.current;
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers.length = 0;
      rafs.forEach((id) => window.cancelAnimationFrame(id));
      rafs.length = 0;
      nodes.forEach((node) => node.remove());
      nodes.length = 0;
    };
  }, []);

  const t = translations[lang] || translations.pt;
  const isProductsLoaded = products !== undefined;

  const activeProducts = useMemo(
    () => (products ? products.filter((p) => p.active) : []),
    [products],
  );

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const p of activeProducts) {
      if (p.category.trim()) set.add(p.category.trim());
    }
    const sorted = Array.from(set).sort((a, b) => a.localeCompare(b, lang === 'en' ? 'en' : 'pt'));
    return [ALL_CATEGORY, ...sorted];
  }, [activeProducts, lang]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeProducts.filter((p) => {
      if (selectedCategory !== ALL_CATEGORY && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [activeProducts, selectedCategory, search]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return [...sales]
      .filter((s) => {
        if (!q) return true;
        return (
          s.receiptNumber.toLowerCase().includes(q) ||
          formatLargeReceiptNumber(s.receiptNumber, s.sequenceNumber).toLowerCase().includes(q) ||
          s.items.some((i) => i.name.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [sales, historySearch]);

  const cartQtyMap = useMemo(() => {
    const map = new Map<number, number>();
    for (const item of cart) {
      map.set(item.productId, item.quantity);
    }
    return map;
  }, [cart]);

  const totalUnits = cart.reduce((sum, item) => sum + item.quantity, 0);
  const displayedTotalUnits = Math.max(0, totalUnits - pendingFlightUnits);
  const displayedItemCount =
    displayedTotalUnits === 0 ? 0 : Math.min(cart.length, displayedTotalUnits);

  const triggerCartBump = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    el.classList.remove('animate-cart-bump');
    void el.offsetWidth;
    el.classList.add('animate-cart-bump');
    const timerId = window.setTimeout(() => {
      el.classList.remove('animate-cart-bump');
      timersRef.current = timersRef.current.filter((id) => id !== timerId);
    }, 300);
    timersRef.current.push(timerId);
  }, []);

  const handleAddWithAnimation = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>, product: WarehouseProduct) => {
      const inCart = cartQtyMap.get(product.id!) ?? 0;
      if (product.stock <= 0 || product.stock - inCart <= 0) {
        return;
      }

      const startEl = event.currentTarget;
      onAddToCart(product);

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (prefersReducedMotion) return;

      const mobileBtn = mobileCartBtnRef.current;
      const mobileRect = mobileBtn?.getBoundingClientRect();
      const useMobileTarget = Boolean(mobileRect && mobileRect.width > 0 && mobileRect.height > 0);

      const desktopHeader = desktopCartHeaderRef.current;
      const desktopRect = desktopHeader?.getBoundingClientRect();
      const useDesktopTarget =
        !useMobileTarget && Boolean(desktopRect && desktopRect.width > 0 && desktopRect.height > 0);

      const targetRect = useMobileTarget ? mobileRect : useDesktopTarget ? desktopRect : null;
      if (!targetRect) return;

      const startRect = startEl.getBoundingClientRect();
      const startX = startRect.left + startRect.width / 2;
      const startY = startRect.top + startRect.height / 2;
      const endX = useMobileTarget
        ? targetRect.left + 44
        : targetRect.left + 20;
      const endY = targetRect.top + targetRect.height / 2;
      const ctrlX = (startX + endX) / 2;
      const ctrlY = Math.max(16, Math.min(startY, endY) - 96);

      const dotSize = 28;
      const dot = document.createElement('div');
      dot.setAttribute('aria-hidden', 'true');
      dot.className =
        'pointer-events-none fixed left-0 top-0 z-[80] rounded-full bg-brand ring-2 ring-white shadow-lg will-change-transform';
      dot.style.width = `${dotSize}px`;
      dot.style.height = `${dotSize}px`;
      dot.style.transform = `translate3d(${startX - dotSize / 2}px, ${startY - dotSize / 2}px, 0) scale(1)`;
      document.body.appendChild(dot);
      flyingNodesRef.current.push(dot);

      setPendingFlightUnits((prev) => prev + 1);

      const duration = 600;
      const startTime = performance.now();
      let rafId = 0;

      const finish = () => {
        dot.remove();
        flyingNodesRef.current = flyingNodesRef.current.filter((n) => n !== dot);
        rafsRef.current = rafsRef.current.filter((id) => id !== rafId);
        setPendingFlightUnits((prev) => Math.max(0, prev - 1));
        triggerCartBump(useMobileTarget ? mobileCartWrapRef.current : desktopCartHeaderRef.current);
      };

      const step = (now: number) => {
        const progress = Math.min(1, (now - startTime) / duration);
        const ease =
          progress < 0.5
            ? 2 * progress * progress
            : 1 - Math.pow(-2 * progress + 2, 2) / 2;
        const inv = 1 - ease;
        const x = inv * inv * startX + 2 * inv * ease * ctrlX + ease * ease * endX;
        const y = inv * inv * startY + 2 * inv * ease * ctrlY + ease * ease * endY;
        const scale =
          ease < 0.5 ? 1 + ease * 0.45 : Math.max(0.6, 1.225 - (ease - 0.5) * 1.25);
        dot.style.transform = `translate3d(${x - dotSize / 2}px, ${y - dotSize / 2}px, 0) scale(${scale})`;
        dot.style.opacity = progress > 0.85 ? String(1 - (progress - 0.85) / 0.3) : '1';

        if (progress < 1) {
          const nextId = window.requestAnimationFrame(step);
          rafsRef.current = rafsRef.current.filter((id) => id !== rafId);
          rafId = nextId;
          rafsRef.current.push(rafId);
        } else {
          finish();
        }
      };

      rafId = window.requestAnimationFrame(step);
      rafsRef.current.push(rafId);
    },
    [cartQtyMap, onAddToCart, triggerCartBump],
  );

  const handleBarcodeLookup = (code: string) => {
    const normalized = code.trim();
    const match = activeProducts.find(
      (p) => p.barcode.trim().toLowerCase() === normalized.toLowerCase(),
    );
    if (match) {
      onAddToCart(match);
      setScannerOpen(false);
      setSearch('');
    } else {
      setScannerOpen(false);
      setSearch(normalized);
      onNotify(`${t.barcodeNotFound} ("${normalized}")`, 'error');
    }
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && search.trim()) {
      const exact = activeProducts.find(
        (p) => p.barcode.trim().toLowerCase() === search.trim().toLowerCase(),
      );
      if (exact) {
        e.preventDefault();
        onAddToCart(exact);
        setSearch('');
      }
    }
  };

  const handleExecuteCheckout = async () => {
    setConfirmCheckoutOpen(false);
    setSubmitting(true);
    try {
      const savedSale = await completeWarehouseSale({
        items: cart.map((i) => ({
          productId: i.productId,
          name: i.name,
          category: i.category,
          quantity: i.quantity,
        })),
        lang,
      });
      onSaleCompleted(savedSale);
      setMobileCartOpen(false);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : t.errorRegisterSale, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const renderCartBody = (isMobile = false) => (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5">
        <div
          ref={!isMobile ? desktopCartHeaderRef : undefined}
          className="flex items-center gap-2.5"
        >
          <ShoppingCart className="h-5 w-5 text-brand" />
          <div>
            <h2 className="text-base font-bold text-slate-900">{t.cart}</h2>
            <p className="text-xs text-slate-500 tabular-nums">
              {displayedTotalUnits === 0
                ? t.cartEmpty
                : `${displayedTotalUnits} ${displayedTotalUnits === 1 ? t.unit : t.units}`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {cart.length > 0 && (
            <button
              type="button"
              onClick={() => setClearConfirmOpen(true)}
              className="h-10 rounded-xl px-3 text-xs font-semibold text-red-600 hover:bg-red-50"
            >
              {t.clearCart}
            </button>
          )}
          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileCartOpen(false)}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              aria-label={t.closeCart}
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>

      <div className="pos-scroll flex-1 overflow-y-auto px-4 py-3">
        {cart.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center py-10 text-center">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand">
              <ShoppingCart className="h-7 w-7" />
            </div>
            <p className="text-sm font-bold text-slate-800">{t.cartEmpty}</p>
            <p className="mt-1 max-w-[210px] text-xs text-slate-500">{t.cartEmptyHint}</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {cart.map((item) => (
              <li key={item.productId} className="py-3 first:pt-1">
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenProductDetail(item.productId)}
                    className="truncate text-left text-sm font-semibold text-slate-900 hover:text-brand"
                    title={t.tapNameForDetails}
                  >
                    {item.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveItem(item.productId)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                    aria-label={t.remove}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onUpdateQty(item.productId, -1)}
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                      aria-label={t.decreaseQty}
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <CartQtyInput
                      value={item.quantity}
                      maxStock={item.maxStock}
                      productName={item.name}
                      onCommit={(qty) => onSetQty(item.productId, qty)}
                    />
                    <button
                      type="button"
                      onClick={() => onUpdateQty(item.productId, 1)}
                      disabled={item.quantity >= item.maxStock}
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                      aria-label={t.increaseQty}
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                  <span className="text-xs font-semibold text-slate-500 tabular-nums">
                    {t.stockDisp}: {item.maxStock}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="border-t border-slate-200 bg-slate-50/70 p-4">
        <button
          type="button"
          onClick={() => {
            if (isMobile) setMobileCartOpen(false);
            setConfirmCheckoutOpen(true);
          }}
          disabled={cart.length === 0 || submitting}
          className="h-14 w-full rounded-2xl bg-brand px-4 text-base font-bold text-white shadow-sm transition-all hover:bg-brand-700 active:scale-[0.97] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
        >
          {submitting
            ? t.registeringSale
            : totalUnits > 0
            ? `${t.registerSale} · ${totalUnits} ${t.unitShort}`
            : t.registerSale}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex h-full min-h-0 flex-1 overflow-hidden">
      {/* Center Area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Segmented Toggle inside Vendas tab: Nova Venda / Vendas Registadas */}
        <div className="shrink-0 space-y-3 border-b border-slate-200/80 bg-canvas px-4 py-3.5 md:px-5">
          <div className="inline-flex w-full rounded-2xl bg-slate-200/70 p-1 sm:w-auto">
            <button
              type="button"
              onClick={() => setSubTab('new')}
              className={`flex h-10 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-colors whitespace-nowrap sm:flex-initial ${
                subTab === 'new'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShoppingBag className="h-4 w-4" />
              {t.tabNewSale}
            </button>
            <button
              type="button"
              onClick={() => setSubTab('history')}
              className={`flex h-10 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-colors whitespace-nowrap sm:flex-initial ${
                subTab === 'history'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Clock className="h-4 w-4" />
              {t.tabSalesHistory}
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-extrabold text-slate-600 tabular-nums">
                {sales.length}
              </span>
            </button>
          </div>

          {subTab === 'new' ? (
            <>
              <div className="flex items-center gap-2.5">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onKeyDown={handleSearchKeyDown}
                    placeholder={t.searchProductOrCode}
                    className="h-12 w-full rounded-2xl border border-slate-200 bg-white pl-11 pr-4 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setScannerOpen(true)}
                  className="flex h-12 shrink-0 items-center justify-center gap-2 rounded-2xl bg-brand px-4 text-sm font-bold text-white shadow-sm transition-all hover:bg-brand-700 active:scale-[0.97] whitespace-nowrap"
                  aria-label={t.scanCode}
                >
                  <Barcode className="h-5 w-5" />
                  <span className="hidden sm:inline">{t.scanCode}</span>
                </button>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                {categories.map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`h-10 shrink-0 rounded-xl px-4 text-sm font-semibold transition-all active:scale-[0.97] whitespace-nowrap ${
                        active
                          ? 'bg-slate-900 text-white shadow-sm'
                          : 'border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {cat === ALL_CATEGORY ? t.all : cat}
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder={t.searchHistoryPlaceholder}
                className="h-12 w-full rounded-2xl border border-slate-200 bg-white pl-11 pr-4 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>
          )}
        </div>

        {/* Scrollable Content */}
        {subTab === 'new' ? (
          <div className="pos-scroll flex-1 overflow-y-auto p-4 pb-36 md:p-5 md:pb-24">
            {!isProductsLoaded ? (
              <div className="space-y-2.5">
                {Array.from({length: 6}).map((_, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between rounded-2xl border border-slate-200/60 bg-white p-3.5"
                  >
                    <div className="w-1/2 space-y-1.5">
                      <div className="skeleton-shimmer h-4 w-4/5 rounded-md" />
                      <div className="skeleton-shimmer h-3 w-3/5 rounded-md" />
                    </div>
                    <div className="skeleton-shimmer h-10 w-10 rounded-xl" />
                  </div>
                ))}
              </div>
            ) : activeProducts.length === 0 ? (
              <div className="mx-auto mt-14 max-w-sm rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm animate-modal-zoom">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-50 text-brand">
                  <ShoppingBag className="h-8 w-8" />
                </div>
                <p className="text-lg font-bold text-slate-900">{t.emptyCatalogTitle}</p>
                <p className="mt-1.5 text-sm text-slate-500">{t.emptyCatalogHint}</p>
                <button
                  type="button"
                  onClick={onGoToProducts}
                  className="mt-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 text-sm font-bold text-white shadow-sm hover:bg-brand-700"
                >
                  <Plus className="h-4 w-4" />
                  {t.addProduct}
                </button>
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="mx-auto mt-14 max-w-sm rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm animate-modal-zoom">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
                  <Search className="h-8 w-8" />
                </div>
                <p className="text-lg font-bold text-slate-900">{t.noResults}</p>
                <p className="mt-1.5 text-sm text-slate-500">{t.tryAnotherSearch}</p>
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setSelectedCategory(ALL_CATEGORY);
                  }}
                  className="mt-6 h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700 hover:bg-slate-50"
                >
                  {t.clearSearch}
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredProducts.map((product) => {
                  const inCart = cartQtyMap.get(product.id!) ?? 0;
                  const remaining = product.stock - inCart;
                  const outOfStock = product.stock <= 0;
                  const isLowStock = !outOfStock && product.stock <= product.minStock;

                  return (
                    <div
                      key={product.id}
                      className={`flex items-center justify-between gap-3 rounded-2xl border bg-white p-3.5 transition-all ${
                        outOfStock
                          ? 'border-slate-200 bg-slate-50/70 opacity-65'
                          : inCart > 0
                          ? 'border-brand shadow-sm ring-1 ring-brand/30'
                          : 'border-slate-200/90 hover:border-brand/40'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => product.id && onOpenProductDetail(product.id)}
                            className="truncate text-left text-sm font-bold text-slate-900 hover:text-brand"
                            title={t.tapNameForDetails}
                          >
                            {product.name}
                          </button>
                          {inCart > 0 && (
                            <span className="flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-md bg-brand px-1 text-[11px] font-extrabold text-white tabular-nums">
                              {inCart}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 tabular-nums">
                          <span>{product.category}</span>
                          <span>·</span>
                          {outOfStock ? (
                            <span className="font-semibold text-red-700">{t.outOfStock}</span>
                          ) : isLowStock ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                              {t.lowStock}: {product.stock} {t.unitShort}
                            </span>
                          ) : (
                            <span>
                              {t.availableStock}: {product.stock} {t.unitShort}
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => handleAddWithAnimation(e, product)}
                        disabled={outOfStock || remaining <= 0}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand text-white shadow-sm transition-all hover:bg-brand-700 active:scale-[0.95] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                        aria-label={`${t.addOneUnit} - ${product.name}`}
                      >
                        <Plus className="h-5 w-5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="pos-scroll flex-1 overflow-y-auto p-4 pb-36 md:p-5 md:pb-24">
            {filteredHistory.length === 0 ? (
              <div className="mx-auto mt-14 max-w-sm rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm animate-modal-zoom">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                  <Receipt className="h-8 w-8" />
                </div>
                <p className="text-lg font-bold text-slate-900">
                  {sales.length === 0 ? t.noSalesYetTitle : t.noResults}
                </p>
                <p className="mt-1.5 text-sm text-slate-500">
                  {sales.length === 0 ? t.noSalesYetHint : t.tryAnotherSearch}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredHistory.map((sale) => {
                  const isVoided = sale.status === 'voided';
                  const bigNum = formatLargeReceiptNumber(sale.receiptNumber, sale.sequenceNumber);
                  return (
                    <div
                      key={sale.id}
                      className={`rounded-2xl border p-4 transition-colors ${
                        isVoided
                          ? 'border-red-200 bg-red-50/40'
                          : 'border-slate-200/90 bg-white hover:border-brand/40'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-base font-extrabold text-brand tabular-nums">
                              {bigNum}
                            </span>
                            <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums">
                              {sale.receiptNumber}
                            </span>
                            {isVoided && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700">
                                <Ban className="h-3 w-3" />
                                {t.voidedBadge}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                            {formatDateTime(sale.createdAt)}
                          </p>

                          <div className="mt-2.5 space-y-1">
                            {sale.items.map((item, idx) => (
                              <div
                                key={`${item.productId}-${idx}`}
                                className="flex items-baseline justify-between gap-2 text-sm"
                              >
                                <button
                                  type="button"
                                  onClick={() => onOpenProductDetail(item.productId)}
                                  className="truncate text-left font-semibold text-slate-900 hover:text-brand"
                                  title={t.tapNameForDetails}
                                >
                                  {item.name}
                                </button>
                                <span className="shrink-0 text-xs font-bold text-slate-700 tabular-nums">
                                  {item.quantity} {t.unitShort}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onOpenReceipt(sale)}
                          className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
                        >
                          <Printer className="h-4 w-4 text-brand" />
                          <span className="hidden sm:inline">{t.reprint}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Persistent Right Cart Panel from 768px (md:) upwards */}
      <aside className="hidden shrink-0 flex-col border-l border-slate-200 bg-white md:flex md:w-[310px] lg:w-[348px] xl:w-[380px]">
        {renderCartBody(false)}
      </aside>

      {/* Mobile Floating Cart Trigger Bar (< 768px) */}
      <div ref={mobileCartWrapRef} className="fixed bottom-[68px] left-3 right-3 z-30 md:hidden">
        <button
          ref={mobileCartBtnRef}
          type="button"
          onClick={() => setMobileCartOpen(true)}
          className="cart-glow flex h-14 w-full items-center justify-between rounded-2xl bg-brand px-4 text-white shadow-lg shadow-brand/25 transition-all active:scale-[0.97]"
        >
          <div className="flex items-center gap-2.5">
            <ShoppingCart className="h-5 w-5" />
            <span className="text-sm font-bold">
              {displayedTotalUnits === 0
                ? t.viewCart
                : `${displayedTotalUnits} ${displayedTotalUnits === 1 ? t.unit : t.units}`}
            </span>
          </div>
          <span className="text-sm font-extrabold tabular-nums">
            {displayedItemCount} {displayedItemCount === 1 ? t.item : t.items}
          </span>
        </button>
      </div>

      {/* Mobile Cart Sheet (< 768px) */}
      {mobileCartOpen && (
        <div
          className="fixed inset-0 z-40 flex flex-col justify-end bg-slate-900/50 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={t.cart}
        >
          <div className="animate-modal-zoom h-[86vh] overflow-hidden rounded-t-3xl bg-white shadow-2xl">
            {renderCartBody(true)}
          </div>
        </div>
      )}

      {/* Confirmation Modal before finalizing sale */}
      {confirmCheckoutOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="animate-modal-zoom w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">{t.confirmQuestion}</h3>
            <p className="mt-2 text-sm text-slate-600">
              {t.confirmSaleDesc}{' '}
              <strong className="text-slate-900 tabular-nums">
                {totalUnits} {totalUnits === 1 ? t.unit : t.units}
              </strong>
              ?
            </p>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setConfirmCheckoutOpen(false)}
                className="h-11 flex-1 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-700 hover:bg-slate-50"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={() => void handleExecuteCheckout()}
                disabled={submitting}
                className="h-11 flex-1 rounded-xl bg-brand text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-60"
              >
                {submitting ? t.registeringSale : t.yesConfirm}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear Cart Confirmation Modal */}
      {clearConfirmOpen && (
        <div
          className="fixed inset-0 z-[55] flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="animate-modal-zoom w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">{t.confirmQuestion}</h3>
            <p className="mt-2 text-sm text-slate-600">{t.clearCartConfirm}</p>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setClearConfirmOpen(false)}
                className="h-11 flex-1 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-700 hover:bg-slate-50"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  setClearConfirmOpen(false);
                  onClearCart();
                }}
                className="h-11 flex-1 rounded-xl bg-red-600 text-sm font-bold text-white hover:bg-red-700"
              >
                {t.yesClear}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Barcode Scanner Modal */}
      <BarcodeScannerModal
        open={scannerOpen}
        lang={lang}
        onDetected={handleBarcodeLookup}
        onClose={() => setScannerOpen(false)}
      />
    </div>
  );
};
