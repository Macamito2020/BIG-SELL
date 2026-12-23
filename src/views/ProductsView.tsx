import React, {useMemo, useState} from 'react';
import {
  AlertTriangle,
  Archive,
  Barcode,
  Edit3,
  Package,
  Plus,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import {db} from '../db/database';
import type {Product} from '../types/pos';
import {formatMT, parseDecimalInput, roundMoney} from '../utils/format';
import {BarcodeScannerModal} from '../components/BarcodeScannerModal';

interface ProductsViewProps {
  products: Product[];
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

interface ProductFormState {
  id?: number;
  name: string;
  category: string;
  barcode: string;
  price: string;
  cost: string;
  stock: string;
  minStock: string;
  active: boolean;
}

const EMPTY_FORM: ProductFormState = {
  name: '',
  category: 'Mercearia',
  barcode: '',
  price: '',
  cost: '',
  stock: '0',
  minStock: '5',
  active: true,
};

const SUGGESTED_CATEGORIES = [
  'Bebidas',
  'Mercearia',
  'Padaria',
  'Lacticínios',
  'Higiene',
  'Snacks',
  'Limpeza',
  'Outros',
];

export const ProductsView: React.FC<ProductsViewProps> = ({products, onNotify}) => {
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'low' | 'out' | 'inactive'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmProduct, setConfirmProduct] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const lowStockCount = useMemo(
    () => products.filter((p) => p.active && p.stock > 0 && p.stock <= p.minStock).length,
    [products],
  );
  const outOfStockCount = useMemo(
    () => products.filter((p) => p.active && p.stock <= 0).length,
    [products],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => {
        if (filterMode === 'all' && !p.active) return false;
        if (filterMode === 'low' && !(p.active && p.stock <= p.minStock)) return false;
        if (filterMode === 'out' && !(p.active && p.stock <= 0)) return false;
        if (filterMode === 'inactive' && p.active) return false;

        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.barcode.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'pt'));
  }, [products, search, filterMode]);

  const openNewModal = () => {
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (p: Product) => {
    setForm({
      id: p.id,
      name: p.name,
      category: p.category,
      barcode: p.barcode,
      price: String(p.price),
      cost: String(p.cost),
      stock: String(p.stock),
      minStock: String(p.minStock),
      active: p.active,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const name = form.name.trim();
    const category = form.category.trim() || 'Outros';
    const barcode = form.barcode.trim();
    const price = roundMoney(parseDecimalInput(form.price));
    const cost = roundMoney(parseDecimalInput(form.cost));
    const stock = Math.max(0, Math.floor(parseDecimalInput(form.stock)));
    const minStock = Math.max(0, Math.floor(parseDecimalInput(form.minStock)));

    if (!name) {
      setFormError('Indique o nome do produto.');
      return;
    }
    if (price <= 0) {
      setFormError('O preço de venda deve ser maior que zero.');
      return;
    }
    if (cost < 0) {
      setFormError('O custo não pode ser negativo.');
      return;
    }

    if (barcode) {
      const duplicate = products.find(
        (p) => p.barcode.trim() === barcode && p.id !== form.id,
      );
      if (duplicate) {
        setFormError(`Já existe um produto com o código de barras "${barcode}" (${duplicate.name}).`);
        return;
      }
    }

    setSaving(true);
    try {
      const now = new Date().toISOString();
      if (form.id) {
        await db.products.update(form.id, {
          name,
          category,
          barcode,
          price,
          cost,
          stock,
          minStock,
          active: form.active,
          updatedAt: now,
        });
        onNotify(`Produto "${name}" actualizado.`, 'success');
      } else {
        await db.products.add({
          name,
          category,
          barcode,
          price,
          cost,
          stock,
          minStock,
          active: true,
          createdAt: now,
          updatedAt: now,
        });
        onNotify(`Produto "${name}" adicionado ao catálogo.`, 'success');
      }
      setModalOpen(false);
    } catch {
      setFormError('Erro ao guardar produto na base de dados.');
    } finally {
      setSaving(false);
    }
  };

  const adjustStock = async (product: Product, delta: number) => {
    const nextStock = Math.max(0, product.stock + delta);
    await db.products.update(product.id!, {
      stock: nextStock,
      updatedAt: new Date().toISOString(),
    });
  };

  const toggleActive = async (product: Product) => {
    await db.products.update(product.id!, {
      active: !product.active,
      updatedAt: new Date().toISOString(),
    });
    onNotify(
      product.active
        ? `"${product.name}" arquivado.`
        : `"${product.name}" reactivado para venda.`,
      'info',
    );
  };

  const previewPrice = parseDecimalInput(form.price);
  const previewCost = parseDecimalInput(form.cost);
  const previewProfit = roundMoney(previewPrice - previewCost);
  const previewMargin = previewPrice > 0 ? roundMoney((previewProfit / previewPrice) * 100) : 0;

  return (
    <div className="pos-scroll flex-1 overflow-y-auto p-4 pb-24 md:p-6 md:pb-8">
      <div className="mx-auto max-w-6xl space-y-5">
        {/* Top Row */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Produtos</h1>
            <p className="mt-0.5 text-sm text-slate-500 tabular-nums">
              {products.filter((p) => p.active).length} activos
              {' · '}
              {lowStockCount} com stock baixo
              {' · '}
              {outOfStockCount} sem stock
            </p>
          </div>
          <button
            type="button"
            onClick={openNewModal}
            className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-brand px-5 text-sm font-bold text-white transition-colors hover:bg-brand-700 active:scale-[0.98] whitespace-nowrap shrink-0"
          >
            <Plus className="h-5 w-5" />
            Novo Produto
          </button>
        </div>

        {/* Low stock banner if any */}
        {(lowStockCount > 0 || outOfStockCount > 0) && filterMode !== 'low' && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700" />
              <span>
                <strong>{lowStockCount + outOfStockCount}</strong>{' '}
                {lowStockCount + outOfStockCount === 1
                  ? 'produto precisa de reposição de stock.'
                  : 'produtos precisam de reposição de stock.'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setFilterMode('low')}
              className="h-9 rounded-xl bg-amber-200/70 px-3.5 text-xs font-bold text-amber-950 hover:bg-amber-200"
            >
              Ver alertas
            </button>
          </div>
        )}

        {/* Search & Filters */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Pesquisar por nome, categoria ou código de barras..."
              className="h-12 w-full rounded-2xl border border-slate-200 bg-white pl-11 pr-4 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto rounded-2xl bg-slate-200/60 p-1">
            {(
              [
                {id: 'all', label: 'Activos'},
                {id: 'low', label: `Stock Baixo (${lowStockCount + outOfStockCount})`},
                {id: 'out', label: `Sem Stock (${outOfStockCount})`},
                {id: 'inactive', label: 'Arquivados'},
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`h-10 shrink-0 rounded-xl px-3.5 text-xs font-bold transition-colors whitespace-nowrap ${
                  filterMode === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Product List Card */}
        <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white">
          {filtered.length === 0 ? (
            <div className="p-10 text-center">
              <Package className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-2 text-sm font-semibold text-slate-700">
                Nenhum produto encontrado nesta vista.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filtered.map((p) => {
                const isOut = p.stock <= 0;
                const isLow = !isOut && p.stock <= p.minStock;
                const unitProfit = roundMoney(p.price - p.cost);

                return (
                  <div
                    key={p.id}
                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between hover:bg-slate-50/70"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <h3 className="text-base font-bold text-slate-900">{p.name}</h3>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                        {p.category}
                        {p.barcode ? ` · Cód. ${p.barcode}` : ' · Sem código'}
                        {' · '}
                        Custo: {formatMT(p.cost)}
                        {' · '}
                        Lucro/un.: {formatMT(unitProfit)}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
                        <span className="text-sm font-extrabold text-brand">
                          {formatMT(p.price)}
                        </span>
                        {isOut ? (
                          <span className="inline-flex items-center gap-1 font-bold text-red-700">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            Sem stock (alerta ≤ {p.minStock})
                          </span>
                        ) : isLow ? (
                          <span className="inline-flex items-center gap-1 font-bold text-amber-700">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            Stock baixo: {p.stock} un. (alerta ≤ {p.minStock})
                          </span>
                        ) : (
                          <span className="font-medium text-slate-600">
                            Stock: {p.stock} un. (mín. {p.minStock})
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {/* Quick Stock Stepper */}
                      {p.active && (
                        <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50">
                          <button
                            type="button"
                            onClick={() => void adjustStock(p, -1)}
                            disabled={p.stock <= 0}
                            className="h-10 w-10 text-base font-bold text-slate-700 hover:bg-slate-200/60 disabled:opacity-40 rounded-l-xl"
                            aria-label={`Reduzir stock de ${p.name}`}
                          >
                            -
                          </button>
                          <span className="min-w-[40px] px-1 text-center text-sm font-bold text-slate-900 tabular-nums">
                            {p.stock}
                          </span>
                          <button
                            type="button"
                            onClick={() => void adjustStock(p, 1)}
                            className="h-10 w-10 text-base font-bold text-slate-700 hover:bg-slate-200/60 rounded-r-xl"
                            aria-label={`Aumentar stock de ${p.name}`}
                          >
                            +
                          </button>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => openEditModal(p)}
                        className="flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                      >
                        <Edit3 className="h-4 w-4" />
                        Editar
                      </button>

                      <button
                        type="button"
                        onClick={() => setConfirmProduct(p)}
                        className="flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                        title={p.active ? 'Arquivar produto' : 'Reactivar produto'}
                      >
                        {p.active ? (
                          <>
                            <Archive className="h-4 w-4" />
                            <span className="hidden sm:inline">Arquivar</span>
                          </>
                        ) : (
                          <>
                            <RotateCcw className="h-4 w-4 text-brand" />
                            <span>Reactivar</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Confirmation Modal for Product Archive/Delete */}
      {confirmProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar acção"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">Confirmar?</h3>
            <p className="mt-2 text-sm text-slate-600">
              Tem certeza que pretende {confirmProduct.active ? 'arquivar' : 'reactivar'} o produto{' '}
              <strong>{confirmProduct.name}</strong>?
            </p>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setConfirmProduct(null)}
                className="h-11 flex-1 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = confirmProduct;
                  setConfirmProduct(null);
                  void toggleActive(target);
                }}
                className="h-11 flex-1 rounded-xl bg-brand text-sm font-bold text-white hover:bg-brand-700"
              >
                Sim, Confirmar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Product Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={form.id ? 'Editar Produto' : 'Novo Produto'}
        >
          <form
            onSubmit={handleSave}
            className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-3xl bg-white shadow-xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-lg font-bold text-slate-900">
                {form.id ? 'Editar Produto' : 'Novo Produto'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
                aria-label="Fechar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="pos-scroll flex-1 space-y-4 overflow-y-auto px-5 py-5">
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Nome do Produto *
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm((f) => ({...f, name: e.target.value}))}
                  placeholder="Ex.: Arroz Mariana 1kg"
                  className="h-12 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Categoria *
                  </label>
                  <input
                    type="text"
                    list="category-suggestions"
                    value={form.category}
                    onChange={(e) => setForm((f) => ({...f, category: e.target.value}))}
                    placeholder="Mercearia"
                    className="h-12 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  />
                  <datalist id="category-suggestions">
                    {SUGGESTED_CATEGORIES.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Código de Barras
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={form.barcode}
                      onChange={(e) => setForm((f) => ({...f, barcode: e.target.value}))}
                      placeholder="EAN / Código"
                      className="h-12 min-w-0 flex-1 rounded-xl border border-slate-300 px-3.5 text-slate-900 tabular-nums focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                    />
                    <button
                      type="button"
                      onClick={() => setScannerOpen(true)}
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100"
                      aria-label="Ler código de barras pela câmara"
                    >
                      <Barcode className="h-5 w-5" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Preço de Venda (MT) *
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={form.price}
                    onChange={(e) => setForm((f) => ({...f, price: e.target.value}))}
                    placeholder="0,00"
                    className="h-12 w-full rounded-xl border border-slate-300 px-3.5 font-bold text-slate-900 tabular-nums focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Preço de Custo (MT)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={form.cost}
                    onChange={(e) => setForm((f) => ({...f, cost: e.target.value}))}
                    placeholder="0,00"
                    className="h-12 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900 tabular-nums focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  />
                </div>
              </div>

              {previewPrice > 0 && (
                <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs tabular-nums">
                  <span className="text-slate-600">Lucro estimado por unidade</span>
                  <span
                    className={`font-bold ${
                      previewProfit >= 0 ? 'text-brand' : 'text-red-700'
                    }`}
                  >
                    {formatMT(previewProfit)} ({previewMargin.toFixed(1)}%)
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Stock Actual (un.) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    required
                    value={form.stock}
                    onChange={(e) => setForm((f) => ({...f, stock: e.target.value}))}
                    className="h-12 w-full rounded-xl border border-slate-300 px-3.5 font-bold text-slate-900 tabular-nums focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Alerta Stock Baixo
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={form.minStock}
                    onChange={(e) => setForm((f) => ({...f, minStock: e.target.value}))}
                    className="h-12 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900 tabular-nums focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  />
                </div>
              </div>

              {formError && (
                <div className="rounded-xl bg-red-50 p-3 text-sm font-medium text-red-700">
                  {formError}
                </div>
              )}
            </div>

            <div className="flex gap-2.5 border-t border-slate-200 p-4">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="h-12 flex-1 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-12 flex-[2] rounded-xl bg-brand text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-60"
              >
                {saving ? 'A guardar...' : form.id ? 'Guardar Alterações' : 'Criar Produto'}
              </button>
            </div>
          </form>
        </div>
      )}

      <BarcodeScannerModal
        open={scannerOpen}
        title="Ler Código para Produto"
        onDetected={(code) => {
          setForm((f) => ({...f, barcode: code}));
          setScannerOpen(false);
        }}
        onClose={() => setScannerOpen(false)}
      />
    </div>
  );
};
