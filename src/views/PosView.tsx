import React, {useMemo, useState} from 'react';
import {AlertTriangle, Barcode, Plus, Search, ShoppingBag, ShoppingCart} from 'lucide-react';
import type {CartItem, DiscountType, Product, Sale} from '../types/pos';
import {formatMT, parseDecimalInput, roundMoney} from '../utils/format';
import {BarcodeScannerModal} from '../components/BarcodeScannerModal';
import {CartPanel} from '../components/CartPanel';
import {CheckoutModal} from '../components/CheckoutModal';

interface PosViewProps {
  products: Product[];
  cart: CartItem[];
  discountType: DiscountType;
  discountInput: string;
  checkoutOpen: boolean;
  onAddToCart: (product: Product) => void;
  onUpdateQty: (productId: number, delta: number) => void;
  onRemoveItem: (productId: number) => void;
  onClearCart: () => void;
  onDiscountTypeChange: (type: DiscountType) => void;
  onDiscountInputChange: (val: string) => void;
  onOpenCheckout: () => void;
  onCloseCheckout: () => void;
  onSaleCompleted: (sale: Sale) => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  onGoToProducts: () => void;
}

export const PosView: React.FC<PosViewProps> = ({
  products,
  cart,
  discountType,
  discountInput,
  checkoutOpen,
  onAddToCart,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onDiscountTypeChange,
  onDiscountInputChange,
  onOpenCheckout,
  onCloseCheckout,
  onSaleCompleted,
  onNotify,
  onGoToProducts,
}) => {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Todos');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);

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
    return ['Todos', ...Array.from(set).sort((a, b) => a.localeCompare(b, 'pt'))];
  }, [activeProducts]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeProducts.filter((p) => {
      if (selectedCategory !== 'Todos' && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [activeProducts, selectedCategory, search]);

  const cartQtyMap = useMemo(() => {
    const map = new Map<number, number>();
    for (const item of cart) {
      map.set(item.productId, item.quantity);
    }
    return map;
  }, [cart]);

  const subtotal = useMemo(
    () => roundMoney(cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)),
    [cart],
  );

  const discountNumeric = Math.max(0, parseDecimalInput(discountInput));
  const discountAmount = useMemo(() => {
    if (discountNumeric <= 0) return 0;
    if (discountType === 'percent') {
      return roundMoney((subtotal * Math.min(100, discountNumeric)) / 100);
    }
    return roundMoney(Math.min(subtotal, discountNumeric));
  }, [subtotal, discountType, discountNumeric]);

  const total = roundMoney(Math.max(0, subtotal - discountAmount));
  const totalUnits = cart.reduce((sum, item) => sum + item.quantity, 0);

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
      onNotify(`Código "${normalized}" não encontrado nos produtos activos.`, 'error');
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

  return (
    <div className="flex h-full min-h-0 flex-1 overflow-hidden">
      {/* Center Product List Area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Search + Scan + Categories Toolbar */}
        <div className="shrink-0 space-y-3 border-b border-slate-200/80 bg-canvas px-4 py-3.5 md:px-5">
          <div className="flex items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder="Pesquisar produto ou ler código de barras..."
                className="h-12 w-full rounded-2xl border border-slate-200 bg-white pl-11 pr-4 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="flex h-12 shrink-0 items-center justify-center gap-2 rounded-2xl bg-brand px-4 text-sm font-bold text-white transition-all hover:bg-brand-700 active:scale-[0.97] whitespace-nowrap shadow-sm"
              aria-label="Ler código pela câmara"
            >
              <Barcode className="h-5 w-5" />
              <span className="hidden sm:inline">Ler Código</span>
            </button>
          </div>

          {/* Interactive Category Filter Buttons */}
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
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Product List (One row per product) */}
        <div className="pos-scroll flex-1 overflow-y-auto p-4 pb-36 md:p-5 md:pb-24">
          {!isProductsLoaded ? (
            /* SKELETON */
            <div className="space-y-2.5">
              {Array.from({length: 6}).map((_, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between rounded-2xl border border-slate-200/60 bg-white p-3.5"
                >
                  <div className="space-y-1.5 w-1/2">
                    <div className="skeleton-shimmer h-4 w-4/5 rounded-md" />
                    <div className="skeleton-shimmer h-3 w-3/5 rounded-md" />
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="skeleton-shimmer h-5 w-16 rounded-md" />
                    <div className="skeleton-shimmer h-10 w-10 rounded-xl" />
                  </div>
                </div>
              ))}
            </div>
          ) : activeProducts.length === 0 ? (
            /* ESTADO VAZIO: sem produtos */
            <div className="mx-auto mt-16 max-w-sm rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm animate-modal-zoom">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-50 text-brand">
                <ShoppingBag className="h-8 w-8" />
              </div>
              <p className="text-lg font-bold text-slate-900">Sem produtos no catálogo</p>
              <p className="mt-1.5 text-sm text-slate-500">
                Adicione o primeiro produto para começar as vendas.
              </p>
              <button
                type="button"
                onClick={onGoToProducts}
                className="mt-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 text-sm font-bold text-white shadow-sm transition-all hover:bg-brand-700 active:scale-[0.97]"
              >
                <Plus className="h-4 w-4" />
                Adicionar Produto
              </button>
            </div>
          ) : filteredProducts.length === 0 ? (
            /* ESTADO VAZIO: pesquisa sem resultados */
            <div className="mx-auto mt-16 max-w-sm rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm animate-modal-zoom">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
                <Search className="h-8 w-8" />
              </div>
              <p className="text-lg font-bold text-slate-900">Nenhum resultado encontrado</p>
              <p className="mt-1.5 text-sm text-slate-500">
                Tente pesquisar por outro nome ou código de barras.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setSelectedCategory('Todos');
                }}
                className="mt-6 h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700 hover:bg-slate-50 transition-transform active:scale-95"
              >
                Limpar Pesquisa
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
                    className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition-all bg-white ${
                      outOfStock
                        ? 'border-slate-200 bg-slate-50/70 opacity-60'
                        : inCart > 0
                        ? 'border-brand ring-1 ring-brand/30 shadow-sm'
                        : 'border-slate-200/90 hover:border-brand/40'
                    }`}
                  >
                    {/* Left: Name, category, stock */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h3 className="truncate text-sm font-bold text-slate-900">{product.name}</h3>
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
                          <span className="font-semibold text-red-700">Sem stock</span>
                        ) : isLowStock ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            Stock baixo: {product.stock} un.
                          </span>
                        ) : (
                          <span>Stock: {product.stock} un.</span>
                        )}
                      </div>
                    </div>

                    {/* Right: Price + green "+" button */}
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right tabular-nums">
                        <div className="text-sm font-extrabold text-brand">
                          {formatMT(product.price)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onAddToCart(product)}
                        disabled={outOfStock || remaining <= 0}
                        className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand text-white shadow-sm transition-all hover:bg-brand-700 active:scale-[0.95] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                        aria-label={`Adicionar ${product.name}`}
                      >
                        <Plus className="h-5 w-5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Persistent Right Cart Panel from 768px (md:) upwards */}
      <aside className="hidden md:flex md:w-[310px] lg:w-[348px] xl:w-[380px] shrink-0 flex-col border-l border-slate-200 bg-white">
        <CartPanel
          items={cart}
          discountType={discountType}
          discountInput={discountInput}
          subtotal={subtotal}
          discountAmount={discountAmount}
          total={total}
          onUpdateQty={onUpdateQty}
          onRemoveItem={onRemoveItem}
          onClearCart={onClearCart}
          onDiscountTypeChange={onDiscountTypeChange}
          onDiscountInputChange={onDiscountInputChange}
          onCheckout={onOpenCheckout}
        />
      </aside>

      {/* Mobile Floating Cart Trigger Bar (< 768px) with green glow effect */}
      <div className="fixed bottom-[68px] left-3 right-3 z-30 md:hidden">
        <button
          type="button"
          onClick={() => setMobileCartOpen(true)}
          className="flex h-14 w-full items-center justify-between rounded-2xl bg-brand px-4 text-white shadow-lg shadow-brand/25 transition-all active:scale-[0.97] cart-glow"
        >
          <div className="flex items-center gap-2.5">
            <ShoppingCart className="h-5 w-5" />
            <span className="text-sm font-bold">
              {totalUnits === 0
                ? 'Ver Carrinho'
                : `${totalUnits} ${totalUnits === 1 ? 'artigo' : 'artigos'}`}
            </span>
          </div>
          <span className="text-base font-extrabold tabular-nums">{formatMT(total)}</span>
        </button>
      </div>

      {/* Mobile Cart Sheet (< 768px) */}
      {mobileCartOpen && (
        <div
          className="fixed inset-0 z-40 flex flex-col justify-end bg-slate-900/50 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Carrinho de vendas"
        >
          <div className="h-[86vh] overflow-hidden rounded-t-3xl bg-white shadow-2xl animate-modal-zoom">
            <CartPanel
              items={cart}
              discountType={discountType}
              discountInput={discountInput}
              subtotal={subtotal}
              discountAmount={discountAmount}
              total={total}
              onUpdateQty={onUpdateQty}
              onRemoveItem={onRemoveItem}
              onClearCart={onClearCart}
              onDiscountTypeChange={onDiscountTypeChange}
              onDiscountInputChange={onDiscountInputChange}
              onCheckout={() => {
                setMobileCartOpen(false);
                onOpenCheckout();
              }}
              onCloseMobile={() => setMobileCartOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Barcode Scanner Modal */}
      <BarcodeScannerModal
        open={scannerOpen}
        onDetected={handleBarcodeLookup}
        onClose={() => setScannerOpen(false)}
      />

      {/* Checkout Payment Modal */}
      <CheckoutModal
        open={checkoutOpen}
        items={cart}
        subtotal={subtotal}
        discountType={discountType}
        discountValue={discountNumeric}
        discountAmount={discountAmount}
        total={total}
        onClose={onCloseCheckout}
        onSaleCompleted={(savedSale) => {
          setMobileCartOpen(false);
          onSaleCompleted(savedSale);
        }}
      />
    </div>
  );
};
