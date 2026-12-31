import React, {useMemo, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  X,
} from 'lucide-react';
import {
  importProductsBatch,
  type BatchImportResult,
} from '../db/warehouseDatabase';
import type {ParsedPdfProduct} from '../services/pdfProductImporter';
import {
  translations,
  type Language,
  type WarehouseProduct,
} from '../types/warehouse';

interface ImportProductsPdfModalProps {
  open: boolean;
  fileName: string;
  initialRows: ParsedPdfProduct[];
  existingProducts: WarehouseProduct[];
  suggestedCategories: string[];
  lang: Language;
  onClose: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

function normalizeNameKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export const ImportProductsPdfModal: React.FC<ImportProductsPdfModalProps> = ({
  open,
  fileName,
  initialRows,
  existingProducts,
  suggestedCategories,
  lang,
  onClose,
  onNotify,
}) => {
  const t = translations[lang] || translations.pt;
  const [rows, setRows] = useState<ParsedPdfProduct[]>(initialRows);
  const [duplicateMode, setDuplicateMode] = useState<'skip' | 'update'>('skip');
  const [importing, setImporting] = useState(false);
  const [summary, setSummary] = useState<BatchImportResult | null>(null);

  const existingByName = useMemo(() => {
    const map = new Map<string, WarehouseProduct>();
    for (const p of existingProducts) {
      const key = normalizeNameKey(p.name);
      if (key && !map.has(key)) {
        map.set(key, p);
      }
    }
    return map;
  }, [existingProducts]);

  const rowStats = useMemo(() => {
    const selectedRows = rows.filter((r) => r.selected && r.name.trim().length > 0);
    const seen = new Set<string>();
    let newCount = 0;
    let dupCount = 0;
    let lowStockCount = 0;

    for (const r of selectedRows) {
      if (r.stock <= r.minStock) {
        lowStockCount += 1;
      }
      const key = normalizeNameKey(r.name);
      if (existingByName.has(key) || seen.has(key)) {
        dupCount += 1;
      } else {
        newCount += 1;
        seen.add(key);
      }
    }

    return {
      total: rows.length,
      selected: selectedRows.length,
      newCount,
      dupCount,
      lowStockCount,
      allChecked: rows.length > 0 && rows.every((r) => r.selected),
    };
  }, [rows, existingByName]);

  if (!open) return null;

  const updateRow = (
    id: string,
    patch: Partial<
      Pick<ParsedPdfProduct, 'name' | 'category' | 'stock' | 'minStock' | 'selected'>
    >,
  ) => {
    setRows((prev) => prev.map((r) => (r.id === id ? {...r, ...patch} : r)));
  };

  const toggleAll = () => {
    const nextVal = !rowStats.allChecked;
    setRows((prev) => prev.map((r) => ({...r, selected: nextVal})));
  };

  const handleConfirm = async () => {
    const selectedRows = rows.filter((r) => r.selected && r.name.trim().length > 0);
    if (selectedRows.length === 0) {
      onNotify(t.importPdfNoRowsSelected, 'error');
      return;
    }

    const uncheckedCount = rows.length - selectedRows.length;

    setImporting(true);
    try {
      const result = await importProductsBatch(
        selectedRows.map((r) => ({
          name: r.name.trim(),
          category: r.category.trim(),
          stock: Math.max(0, Math.floor(Number(r.stock) || 0)),
          minStock: Math.max(0, Math.floor(Number(r.minStock) || 0)),
        })),
        duplicateMode,
        lang,
      );
      const finalSummary: BatchImportResult = {
        imported: result.imported,
        updated: result.updated,
        ignored: result.ignored + uncheckedCount,
      };
      setSummary(finalSummary);
      onNotify(
        `${t.importPdfSummaryTitle}: ${finalSummary.imported} ${t.importPdfSummaryImported.toLowerCase()}, ${finalSummary.ignored} ${t.importPdfSummaryIgnored.toLowerCase()}.`,
        'success',
      );
    } catch {
      onNotify(t.errorSaveProduct, 'error');
    } finally {
      setImporting(false);
    }
  };

  // Result summary screen
  if (summary) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
        role="dialog"
        aria-modal="true"
      >
        <div className="animate-modal-zoom w-full max-w-sm space-y-5 rounded-2xl bg-white p-6 shadow-xl">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">{t.importPdfSummaryTitle}</h2>
              {fileName && (
                <p className="max-w-[210px] truncate text-xs text-slate-500">{fileName}</p>
              )}
            </div>
          </div>

          <div className="space-y-2 rounded-2xl bg-slate-50 p-4 text-sm tabular-nums">
            <div className="flex items-center justify-between">
              <span className="text-slate-600">{t.importPdfSummaryImported}</span>
              <span className="text-base font-extrabold text-brand">{summary.imported}</span>
            </div>
            {summary.updated > 0 && (
              <div className="flex items-center justify-between">
                <span className="text-slate-600">{t.importPdfSummaryUpdated}</span>
                <span className="text-base font-extrabold text-amber-700">{summary.updated}</span>
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="text-slate-600">{t.importPdfSummaryIgnored}</span>
              <span className="text-base font-extrabold text-slate-700">{summary.ignored}</span>
            </div>
          </div>

          <p className="text-xs text-slate-500">{t.importPdfSummaryNote}</p>

          <button
            type="button"
            onClick={onClose}
            className="flex h-12 w-full items-center justify-center rounded-xl bg-brand text-sm font-bold text-white hover:bg-brand-700"
          >
            {t.importPdfDoneBtn}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="animate-modal-zoom flex max-h-[94vh] w-full max-w-3xl flex-col rounded-t-3xl bg-white shadow-xl sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <FileText className="h-5 w-5 shrink-0 text-brand" />
              <h2 className="truncate text-lg font-bold text-slate-900">
                {t.importProductsPdfTitle}
              </h2>
            </div>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {fileName ? `${fileName} · ` : ''}
              {t.importProductsPdfSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
            aria-label={t.close}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Summary & Controls */}
        <div className="space-y-3 border-b border-slate-200 bg-slate-50/70 px-5 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold tabular-nums">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-white px-2.5 py-1 text-slate-700 ring-1 ring-slate-200">
                {t.importPdfFoundCount(rowStats.total)}
              </span>
              <span className="rounded-lg bg-brand-50 px-2.5 py-1 text-brand">
                {t.importPdfNewCount(rowStats.newCount)}
              </span>
              {rowStats.lowStockCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2.5 py-1 text-amber-900">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                  {t.importPdfLowStockCount(rowStats.lowStockCount)}
                </span>
              )}
              {rowStats.dupCount > 0 && (
                <span className="rounded-lg bg-slate-200 px-2.5 py-1 text-slate-800">
                  {t.importPdfDupCount(rowStats.dupCount)}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={toggleAll}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              {rowStats.allChecked ? t.importPdfDeselectAll : t.importPdfSelectAll}
            </button>
          </div>

          <p className="text-[11px] text-slate-500">{t.importPdfPriceIgnoredNote}</p>

          {/* Duplicate handling prompt */}
          {rowStats.dupCount > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
                <span>{t.importPdfDuplicateHeading}</span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDuplicateMode('skip')}
                  className={`h-10 rounded-xl border-2 px-3 text-xs font-bold transition-all ${
                    duplicateMode === 'skip'
                      ? 'border-amber-700 bg-white text-amber-950 shadow-sm'
                      : 'border-amber-200 bg-amber-100/50 text-amber-800 hover:bg-amber-100'
                  }`}
                >
                  {t.importPdfDuplicateSkip}
                </button>
                <button
                  type="button"
                  onClick={() => setDuplicateMode('update')}
                  className={`h-10 rounded-xl border-2 px-3 text-xs font-bold transition-all ${
                    duplicateMode === 'update'
                      ? 'border-amber-700 bg-white text-amber-950 shadow-sm'
                      : 'border-amber-200 bg-amber-100/50 text-amber-800 hover:bg-amber-100'
                  }`}
                >
                  {t.importPdfDuplicateUpdate}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Editable Rows List */}
        <div className="pos-scroll flex-1 overflow-y-auto px-4 py-3 sm:px-5">
          <div className="space-y-2.5">
            {rows.map((row) => {
              const key = normalizeNameKey(row.name);
              const existingMatch = key ? existingByName.get(key) : undefined;
              const isDup = Boolean(existingMatch);
              const isLowStock = row.stock <= row.minStock;

              return (
                <div
                  key={row.id}
                  className={`rounded-2xl border p-3 transition-colors ${
                    !row.selected
                      ? 'border-slate-200 bg-slate-50 opacity-60'
                      : isDup
                      ? 'border-amber-200 bg-amber-50/40'
                      : isLowStock
                      ? 'border-amber-200 bg-amber-50/20'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={row.selected}
                      onChange={(e) => updateRow(row.id, {selected: e.target.checked})}
                      className="mt-2.5 h-5 w-5 shrink-0 rounded border-slate-300 text-brand accent-brand focus:ring-brand"
                      aria-label={t.importPdfRemoveRow}
                    />

                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={row.name}
                          onChange={(e) => updateRow(row.id, {name: e.target.value})}
                          placeholder={t.importPdfNamePlaceholder}
                          className="h-10 min-w-[160px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                        />
                        {isLowStock && (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                            <AlertTriangle className="h-3 w-3 shrink-0 text-amber-700" />
                            {t.lowStock}
                          </span>
                        )}
                        {isDup && (
                          <span className="inline-flex shrink-0 items-center rounded-lg bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-800">
                            {t.importPdfDuplicateBadge}
                            {existingMatch
                              ? ` · ${t.importPdfCurrentStock}: ${existingMatch.stock}`
                              : ''}
                          </span>
                        )}
                        {!isDup && row.isInFileDuplicate && (
                          <span className="inline-flex shrink-0 items-center rounded-lg bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                            {t.importPdfInFileDupBadge}
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_104px_104px]">
                        <input
                          type="text"
                          list="pdf-import-category-suggestions"
                          value={row.category}
                          onChange={(e) => updateRow(row.id, {category: e.target.value})}
                          placeholder={t.importPdfCategoryPlaceholder}
                          className="h-9 min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-brand focus:outline-none"
                        />
                        <div className="grid grid-cols-2 gap-2 sm:contents">
                          <label className="flex flex-col">
                            <span className="mb-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                              {t.importPdfStockLabel}
                            </span>
                            <input
                              type="number"
                              min={0}
                              step={1}
                              inputMode="numeric"
                              value={row.stock}
                              onChange={(e) => {
                                const val = Math.max(0, Math.floor(Number(e.target.value) || 0));
                                updateRow(row.id, {stock: val});
                              }}
                              className={`h-9 w-full rounded-xl border bg-white px-2.5 text-right text-xs font-bold tabular-nums focus:outline-none ${
                                isLowStock
                                  ? 'border-amber-400 text-amber-900 focus:border-amber-600'
                                  : 'border-slate-200 text-slate-900 focus:border-brand'
                              }`}
                              aria-label={t.importPdfStockLabel}
                            />
                          </label>
                          <label className="flex flex-col">
                            <span className="mb-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                              {t.importPdfMinStockLabel}
                            </span>
                            <input
                              type="number"
                              min={0}
                              step={1}
                              inputMode="numeric"
                              value={row.minStock}
                              onChange={(e) => {
                                const val = Math.max(0, Math.floor(Number(e.target.value) || 0));
                                updateRow(row.id, {minStock: val});
                              }}
                              className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-right text-xs font-bold text-slate-700 tabular-nums focus:border-brand focus:outline-none"
                              aria-label={t.importPdfMinStockLabel}
                            />
                          </label>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <datalist id="pdf-import-category-suggestions">
            {suggestedCategories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>

        {/* Footer */}
        <div className="flex gap-2.5 border-t border-slate-200 p-4">
          <button
            type="button"
            onClick={onClose}
            className="h-12 flex-1 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-700 hover:bg-slate-50"
          >
            {t.cancel}
          </button>
          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={importing || rowStats.selected === 0}
            className="h-12 flex-[2] rounded-xl bg-brand px-4 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-50"
          >
            {importing
              ? t.importPdfImporting
              : t.importPdfConfirmBtn(
                  duplicateMode === 'skip' ? rowStats.newCount : rowStats.selected,
                )}
          </button>
        </div>
      </div>
    </div>
  );
};
