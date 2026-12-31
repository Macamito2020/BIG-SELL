import React, {useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  Archive,
  Barcode,
  Edit3,
  FileText,
  Package,
  Plus,
  RotateCcw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import {
  addStockEntry,
  createProductWithAudit,
  db,
  updateProductWithAudit,
} from '../db/warehouseDatabase';
import {
  translations,
  type Language,
  type WarehouseProduct,
} from '../types/warehouse';
import {BarcodeScannerModal} from '../components/BarcodeScannerModal';
import {ImportProductsPdfModal} from '../components/ImportProductsPdfModal';
import type {ParsedPdfProduct} from '../services/pdfProductImporter';
import {formatDateTime} from '../utils/format';

interface ProductsViewProps {
  products: WarehouseProduct[];
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  onOpenProductDetail: (productId: number) => void;
  stockEntryRequest?: WarehouseProduct | null;
  onClearStockEntryRequest?: () => void;
  lang: Language;
}

interface ProductFormState {
  id?: number;
  name: string;
  category: string;
  barcode: string;
  stock: string;
  minStock: string;
  active: boolean;
}

const SUGGESTED_CATEGORIES_PT = [
  'Construção',
  'Canalização',
  'Cobertura',
  'Ferragens',
  'Ferramentas',
  'Electricidade',
  'Mercearia',
  'Outros',
];

const SUGGESTED_CATEGORIES_EN = [
  'Construction',
  'Plumbing',
  'Roofing',
  'Hardware',
  'Tools',
  'Electrical',
  'Groceries',
  'Other',
];

export const ProductsView: React.FC<ProductsViewProps> = ({
  products,
  onNotify,
  onOpenProductDetail,
  stockEntryRequest,
  onClearStockEntryRequest,
  lang,
}) => {
  const t = translations[lang] || translations.pt;
  const defaultCategory = lang === 'en' ? 'Construction' : 'Construção';
  const suggestedCategories = lang === 'en' ? SUGGESTED_CATEGORIES_EN : SUGGESTED_CATEGORIES_PT;

  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'low' | 'out' | 'inactive'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmProduct, setConfirmProduct] = useState<WarehouseProduct | null>(null);
  const [form, setForm] = useState<ProductFormState>({
    name: '',
    category: defaultCategory,
    barcode: '',
    stock: '0',
    minStock: '5',
    active: true,
  });
  const [saving, setSaving] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Stock entry modal
  const [localStockEntryProduct, setLocalStockEntryProduct] = useState<WarehouseProduct | null>(null);
  const [stockEntryQty, setStockEntryQty] = useState('10');
  const [stockEntrySubmitting, setStockEntrySubmitting] = useState(false);

  // Import Products (PDF)
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const [readingPdf, setReadingPdf] = useState(false);
  const [pdfPreview, setPdfPreview] = useState<{
    fileName: string;
    rows: ParsedPdfProduct[];
  } | null>(null);
  const [pdfErrorModal, setPdfErrorModal] = useState<string | null>(null);

  const stockEntryProduct = localStockEntryProduct ?? stockEntryRequest ?? null;

  const handleSelectProductsPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setReadingPdf(true);
    setPdfErrorModal(null);
    try {
      const {parseProductsFromPdf, PdfProductImportError} = await import(
        '../services/pdfProductImporter'
      );
      try {
        const parsedRows = await parseProductsFromPdf(file, lang);
        setPdfPreview({fileName: file.name, rows: parsedRows});
      } catch (err) {
        if (err instanceof PdfProductImportError) {
          switch (err.code) {
            case 'NO_TEXT_SCANNED':
              setPdfErrorModal(t.importPdfScannedError);
              break;
            case 'PASSWORD_PROTECTED':
              setPdfErrorModal(t.importPdfPasswordError);
              break;
            case 'NO_PRODUCTS_FOUND':
              setPdfErrorModal(t.importPdfEmptyError);
              break;
            case 'INVALID_PDF':
            default:
              setPdfErrorModal(t.importPdfReadError);
              break;
          }
        } else {
          setPdfErrorModal(t.importPdfReadError);
        }
      }
    } catch {
      setPdfErrorModal(t.importPdfReadError);
    } finally {
      setReadingPdf(false);
    }
  };

  const closeStockEntryModal = () => {
    setLocalStockEntryProduct(null);
    onClearStockEntryRequest?.();
  };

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
      .sort((a, b) => a.name.localeCompare(b.name, lang === 'en' ? 'en' : 'pt'));
  }, [products, search, filterMode, lang]);

  const openNewModal = () => {
    setForm({
      name: '',
      category: defaultCategory,
      barcode: '',
      stock: '0',
      minStock: '5',
      active: true,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (p: WarehouseProduct) => {
    setForm({
      id: p.id,
      name: p.name,
      category: p.category,
      barcode: p.barcode,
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
    const category = form.category.trim() || (lang === 'en' ? 'Other' : 'Outros');
    const barcode = form.barcode.trim();
    const stock = Math.max(0, Math.floor(Number(form.stock) || 0));
    const minStock = Math.max(0, Math.floor(Number(form.minStock) || 0));

    if (!name) {
      setFormError(t.errorProductNameRequired);
      return;
    }

    if (barcode) {
      const duplicate = products.find((p) => p.barcode.trim() === barcode && p.id !== form.id);
      if (duplicate) {
        setFormError(`${t.errorBarcodeDuplicate} ("${barcode}" — ${duplicate.name}).`);
        return;
      }
    }

    setSaving(true);
    try {
      if (form.id) {
        await updateProductWithAudit({
          id: form.id,
          name,
          category,
          barcode,
          stock,
          minStock,
          active: form.active,
          lang,
        });
        onNotify(t.successProductUpdated, 'success');
      } else {
        await createProductWithAudit({
          name,
          category,
          barcode,
          stock,
          minStock,
          lang,
        });
        onNotify(t.successProductCreated, 'success');
      }
      setModalOpen(false);
    } catch {
      setFormError(t.errorSaveProduct);
    } finally {
      setSaving(false);
    }
  };

  const handleStockEntrySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockEntryProduct?.id) return;
    const qty = Math.floor(Number(stockEntryQty) || 0);
    if (qty <= 0) {
      onNotify(t.errorInvalidQuantity, 'error');
      return;
    }

    setStockEntrySubmitting(true);
    try {
      await addStockEntry(stockEntryProduct.id, qty, lang);
      onNotify(t.successStockAdded, 'success');
      closeStockEntryModal();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : t.errorAddStock, 'error');
    } finally {
      setStockEntrySubmitting(false);
    }
  };

  const toggleActive = async (product: WarehouseProduct) => {
    if (!product.id) return;
    const now = new Date().toISOString();
    await db.transaction('rw', db.products, db.auditLogs, async () => {
      await db.products.update(product.id!, {
        active: !product.active,
        updatedAt: now,
      });
      await db.auditLogs.add({
        productId: product.id!,
        productName: product.name,
        action: 'update',
        description: product.active
          ? lang === 'en'
            ? 'Product archived'
            : 'Produto arquivado'
          : lang === 'en'
          ? 'Product reactivated'
          : 'Produto reactivado',
        createdAt: now,
      });
    });
    onNotify(
      product.active
        ? `"${product.name}" ${t.productArchived}`
        : `"${product.name}" ${t.productReactivated}`,
      'info',
    );
  };

  return (
    <div className="pos-scroll flex-1 overflow-y-auto p-4 pb-24 md:p-6 md:pb-8">
      <div className="mx-auto max-w-6xl space-y-5">
        {/* Top Row */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              {t.productsTitle}
            </h1>
            <p className="mt-0.5 text-sm text-slate-500 tabular-nums">
              {products.filter((p) => p.active).length} {t.productsActiveCount} · {lowStockCount}{' '}
              {t.productsLowCount} · {outOfStockCount} {t.productsOutCount}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => pdfInputRef.current?.click()}
              disabled={readingPdf}
              className="flex h-12 shrink-0 items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 transition-colors hover:bg-slate-50 active:scale-[0.98] disabled:opacity-60 whitespace-nowrap"
            >
              <Upload className="h-4 w-4 text-brand" />
              {readingPdf ? t.readingPdfProducts : t.importProductsPdfBtn}
            </button>
            <input
              ref={pdfInputRef}
              type="file"
              accept="application/pdf,.pdf"
              onChange={(e) => void handleSelectProductsPdf(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={openNewModal}
              className="flex h-12 shrink-0 items-center justify-center gap-2 rounded-2xl bg-brand px-5 text-sm font-bold text-white transition-colors hover:bg-brand-700 active:scale-[0.98] whitespace-nowrap"
            >
              <Plus className="h-5 w-5" />
              {t.newProduct}
            </button>
          </div>
        </div>

        {/* Low stock banner */}
        {(lowStockCount > 0 || outOfStockCount > 0) && filterMode !== 'low' && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700" />
              <span>
                <strong>{lowStockCount + outOfStockCount}</strong> {t.stockReplenishAlert}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setFilterMode('low')}
              className="h-9 rounded-xl bg-amber-200/70 px-3.5 text-xs font-bold text-amber-950 hover:bg-amber-200"
            >
              {t.viewAlerts}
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
              placeholder={t.searchProductsPlaceholder}
              className="h-12 w-full rounded-2xl border border-slate-200 bg-white pl-11 pr-4 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto rounded-2xl bg-slate-200/60 p-1">
            {(
              [
                {id: 'all', label: t.filterActive},
                {id: 'low', label: `${t.filterLowStock} (${lowStockCount + outOfStockCount})`},
                {id: 'out', label: `${t.filterOutOfStock} (${outOfStockCount})`},
                {id: 'inactive', label: t.filterArchived},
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
              <p className="mt-2 text-sm font-semibold text-slate-700">{t.noProductsInView}</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filtered.map((p) => {
                const isOut = p.stock <= 0;
                const isLow = !isOut && p.stock <= p.minStock;

                return (
                  <div
                    key={p.id}
                    className="flex flex-col gap-3 p-4 hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => p.id && onOpenProductDetail(p.id)}
                        className="text-left text-base font-bold text-slate-900 hover:text-brand"
                        title={t.tapNameForDetails}
                      >
                        {p.name}
                      </button>
                      <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                        {p.category}
                        {p.barcode ? ` · ${t.codeLabel} ${p.barcode}` : ` · ${t.noCode}`}
                        {` · ${t.dateRegistered}: `}
                        {p.createdAt ? formatDateTime(p.createdAt) : t.unknownDate}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
                        {isOut ? (
                          <span className="inline-flex items-center gap-1 font-bold text-red-700">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            {t.outOfStock} ({t.minLabel} {p.minStock})
                          </span>
                        ) : isLow ? (
                          <span className="inline-flex items-center gap-1 font-bold text-amber-700">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            {t.lowStock}: {p.stock} {t.unitShort} ({t.minLabel} {p.minStock})
                          </span>
                        ) : (
                          <span className="font-semibold text-slate-700">
                            {t.availableStock}: {p.stock} {t.unitShort} ({t.minLabel} {p.minStock})
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {p.active && (
                        <button
                          type="button"
                          onClick={() => {
                            setLocalStockEntryProduct(p);
                            setStockEntryQty('10');
                          }}
                          className="flex h-10 items-center gap-1.5 rounded-xl bg-brand-50 px-3.5 text-xs font-bold text-brand hover:bg-brand-100"
                        >
                          <Plus className="h-4 w-4" />
                          {t.addStock}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => openEditModal(p)}
                        className="flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                      >
                        <Edit3 className="h-4 w-4" />
                        {t.edit}
                      </button>

                      <button
                        type="button"
                        onClick={() => setConfirmProduct(p)}
                        className="flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                        aria-label={p.active ? t.archive : t.reactivate}
                        title={p.active ? t.archive : t.reactivate}
                      >
                        {p.active ? (
                          <Archive className="h-4 w-4" />
                        ) : (
                          <RotateCcw className="h-4 w-4 text-brand" />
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

      {/* Stock Entry Modal */}
      {stockEntryProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleStockEntrySubmit}
            className="animate-modal-zoom w-full max-w-sm space-y-4 rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-bold text-slate-900">{t.addStock}</h3>
              <button
                type="button"
                onClick={closeStockEntryModal}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
                aria-label={t.close}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-sm text-slate-600">
              <strong className="text-slate-900">{stockEntryProduct.name}</strong>
              <br />
              <span className="text-xs text-slate-500 tabular-nums">
                {t.stockEntryDesc} {stockEntryProduct.stock} {t.unitShort}
              </span>
            </p>
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                {t.quantityToAdd}
              </label>
              <input
                type="number"
                min={1}
                step={1}
                required
                autoFocus
                value={stockEntryQty}
                onChange={(e) => setStockEntryQty(e.target.value)}
                className="h-12 w-full rounded-xl border border-slate-300 px-3.5 text-lg font-bold text-slate-900 tabular-nums focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>
            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={closeStockEntryModal}
                className="h-11 flex-1 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-700"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={stockEntrySubmitting}
                className="h-11 flex-1 rounded-xl bg-brand text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-50"
              >
                {stockEntrySubmitting ? t.updatingStock : t.yesConfirm}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirmation Modal for Archive/Reactivate */}
      {confirmProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="animate-modal-zoom w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">{t.confirmQuestion}</h3>
            <p className="mt-2 text-sm text-slate-600">
              {confirmProduct.active ? t.archiveConfirm : t.reactivateConfirm}{' '}
              <strong className="text-slate-900">{confirmProduct.name}</strong>?
            </p>
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setConfirmProduct(null)}
                className="h-11 flex-1 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-700"
              >
                {t.cancel}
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
                {t.yesConfirm}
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
        >
          <form
            onSubmit={handleSave}
            className="animate-modal-zoom flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-3xl bg-white shadow-xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-lg font-bold text-slate-900">
                {form.id ? t.editProduct : t.newProduct}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
                aria-label={t.close}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="pos-scroll flex-1 space-y-4 overflow-y-auto px-5 py-5">
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  {t.productNameLabel}
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm((f) => ({...f, name: e.target.value}))}
                  placeholder={t.productNamePlaceholder}
                  className="h-12 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    {t.categoryLabel}
                  </label>
                  <input
                    type="text"
                    list="category-suggestions"
                    value={form.category}
                    onChange={(e) => setForm((f) => ({...f, category: e.target.value}))}
                    placeholder={t.categoryPlaceholder}
                    className="h-12 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  />
                  <datalist id="category-suggestions">
                    {suggestedCategories.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    {t.barcodeLabel}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={form.barcode}
                      onChange={(e) => setForm((f) => ({...f, barcode: e.target.value}))}
                      placeholder={t.barcodePlaceholder}
                      className="h-12 min-w-0 flex-1 rounded-xl border border-slate-300 px-3.5 text-slate-900 tabular-nums focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                    />
                    <button
                      type="button"
                      onClick={() => setScannerOpen(true)}
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100"
                      aria-label={t.scanBarcodeTitle}
                    >
                      <Barcode className="h-5 w-5" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    {form.id ? t.currentStockLabel : t.initialStockLabel}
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
                    {t.minStockAlertLabel}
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

              {form.id && <p className="text-xs text-slate-500">{t.stockEntryNote}</p>}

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
                className="h-12 flex-1 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-700"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-12 flex-[2] rounded-xl bg-brand text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-60"
              >
                {saving ? t.saving : form.id ? t.saveChanges : t.createProduct}
              </button>
            </div>
          </form>
        </div>
      )}

      <BarcodeScannerModal
        open={scannerOpen}
        lang={lang}
        title={t.scanBarcodeTitle}
        onDetected={(code) => {
          setForm((f) => ({...f, barcode: code}));
          setScannerOpen(false);
        }}
        onClose={() => setScannerOpen(false)}
      />

      {pdfPreview && (
        <ImportProductsPdfModal
          open={true}
          fileName={pdfPreview.fileName}
          initialRows={pdfPreview.rows}
          existingProducts={products}
          suggestedCategories={suggestedCategories}
          lang={lang}
          onClose={() => setPdfPreview(null)}
          onNotify={onNotify}
        />
      )}

      {pdfErrorModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="animate-modal-zoom w-full max-w-sm space-y-4 rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                <FileText className="h-5 w-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                {t.importProductsPdfBtn}
              </h3>
            </div>
            <p className="text-sm leading-relaxed text-slate-700">{pdfErrorModal}</p>
            <button
              type="button"
              onClick={() => setPdfErrorModal(null)}
              className="flex h-11 w-full items-center justify-center rounded-xl bg-brand text-sm font-bold text-white hover:bg-brand-700"
            >
              {t.understood}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
