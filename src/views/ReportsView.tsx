import React, {useMemo, useState} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {
  ArrowDownLeft,
  Ban,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  PackagePlus,
  Printer,
  Receipt,
  RotateCcw,
} from 'lucide-react';
import {db, DEFAULT_WAREHOUSE_SETTINGS} from '../db/warehouseDatabase';
import {
  createDailyWarehouseReportPdf,
  shareOrDownloadPdf,
} from '../services/pdfService';
import {
  formatLargeReceiptNumber,
  translations,
  type Language,
  type ProductAuditLog,
  type WarehouseSale,
  type WarehouseSettings,
} from '../types/warehouse';
import {formatDateShort, formatTimeShort, toLocalDateInputValue} from '../utils/format';

interface ReportsViewProps {
  sales: WarehouseSale[];
  settings?: WarehouseSettings;
  onOpenReceipt: (sale: WarehouseSale) => void;
  onOpenProductDetail: (productId: number) => void;
  onNotify?: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  lang: Language;
}

interface DayFlags {
  sales: number;
  entries: number;
  products: number; // create or update
  voids: number;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  sales,
  settings = DEFAULT_WAREHOUSE_SETTINGS,
  onOpenReceipt,
  onOpenProductDetail,
  onNotify,
  lang,
}) => {
  const t = translations[lang] || translations.pt;
  const todayStr = toLocalDateInputValue(new Date());

  const [currentDate, setCurrentDate] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDayStr, setSelectedDayStr] = useState<string>(todayStr);
  const [exportingPdf, setExportingPdf] = useState(false);

  // Live query so calendar immediately reflects any creation, edit, stock entry, sale, or void
  const allAudits = useLiveQuery(() => db.auditLogs.toArray(), [], [] as ProductAuditLog[]);
  const allProducts = useLiveQuery(() => db.products.toArray(), [], []);

  const productNameMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const p of allProducts) {
      if (p.id) map.set(p.id, p.name);
    }
    return map;
  }, [allProducts]);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  // Map active days using LOCAL timezone YYYY-MM-DD
  const dayFlagsMap = useMemo(() => {
    const map = new Map<string, DayFlags>();

    const ensure = (key: string): DayFlags => {
      let existing = map.get(key);
      if (!existing) {
        existing = {sales: 0, entries: 0, products: 0, voids: 0};
        map.set(key, existing);
      }
      return existing;
    };

    for (const s of sales) {
      if (!s.createdAt) continue;
      const d = new Date(s.createdAt);
      if (Number.isNaN(d.getTime())) continue;
      const key = toLocalDateInputValue(d);
      const flags = ensure(key);
      flags.sales += 1;
    }

    for (const a of allAudits) {
      if (!a.createdAt) continue;
      const d = new Date(a.createdAt);
      if (Number.isNaN(d.getTime())) continue;
      const key = toLocalDateInputValue(d);
      const flags = ensure(key);
      if (a.action === 'stock_entry') flags.entries += 1;
      else if (a.action === 'create' || a.action === 'update') flags.products += 1;
      else if (a.action === 'sale_void') flags.voids += 1;
    }

    return map;
  }, [sales, allAudits]);

  // Calendar grid (Monday-first, fully local-timezone safe)
  const calendarDays = useMemo(() => {
    const firstDayIndex = new Date(year, month, 1).getDay();
    const adjustedStart = (firstDayIndex + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const days: {dateStr: string; dayNum: number; isCurrentMonth: boolean}[] = [];

    for (let i = adjustedStart - 1; i >= 0; i--) {
      const prevDate = new Date(year, month, -i);
      days.push({
        dateStr: toLocalDateInputValue(prevDate),
        dayNum: prevDate.getDate(),
        isCurrentMonth: false,
      });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const curDate = new Date(year, month, d);
      days.push({
        dateStr: toLocalDateInputValue(curDate),
        dayNum: d,
        isCurrentMonth: true,
      });
    }

    const totalCells = days.length <= 35 ? 35 : 42;
    const remaining = totalCells - days.length;
    for (let d = 1; d <= remaining; d++) {
      const nextDate = new Date(year, month + 1, d);
      days.push({
        dateStr: toLocalDateInputValue(nextDate),
        dayNum: d,
        isCurrentMonth: false,
      });
    }

    return days;
  }, [year, month]);

  const selectedDayData = useMemo(() => {
    const daySales = sales
      .filter((s) => s.createdAt && toLocalDateInputValue(new Date(s.createdAt)) === selectedDayStr)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const dayAudits = allAudits
      .filter((a) => a.createdAt && toLocalDateInputValue(new Date(a.createdAt)) === selectedDayStr)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const registrations = dayAudits.filter((a) => a.action === 'create');
    const edits = dayAudits.filter((a) => a.action === 'update');
    const stockEntries = dayAudits.filter((a) => a.action === 'stock_entry');
    const voids = dayAudits.filter((a) => a.action === 'sale_void');

    return {
      sales: daySales,
      registrations,
      edits,
      stockEntries,
      voids,
      totalEvents:
        daySales.length +
        registrations.length +
        edits.length +
        stockEntries.length +
        voids.length,
    };
  }, [selectedDayStr, sales, allAudits]);

  const handleSelectCell = (cell: {dateStr: string; isCurrentMonth: boolean}) => {
    setSelectedDayStr(cell.dateStr);
    if (!cell.isCurrentMonth) {
      const [y, m] = cell.dateStr.split('-').map(Number);
      if (y && m) {
        setCurrentDate(new Date(y, m - 1, 1));
      }
    }
  };

  const handleGoToday = () => {
    const now = new Date();
    setCurrentDate(new Date(now.getFullYear(), now.getMonth(), 1));
    setSelectedDayStr(toLocalDateInputValue(now));
  };

  const selectedDisplayDate = (() => {
    const [y, m, d] = selectedDayStr.split('-').map(Number);
    if (!y || !m || !d) return selectedDayStr;
    return formatDateShort(new Date(y, m - 1, d, 12, 0, 0).toISOString());
  })();

  const getProductLabel = (log: ProductAuditLog) =>
    productNameMap.get(log.productId) || log.productName || `#${log.productId}`;

  const handleExportDailyPdf = async () => {
    setExportingPdf(true);
    try {
      const doc = createDailyWarehouseReportPdf({
        displayDate: selectedDisplayDate,
        sales: selectedDayData.sales,
        settings,
        lang,
      });
      const filename = `relatorio-diario-${selectedDayStr}.pdf`;
      const title = `${t.dailyReportTitle} — ${selectedDisplayDate}`;
      await shareOrDownloadPdf(doc, filename, title, true);
      onNotify?.(t.dailyReportPdfSuccess, 'success');
    } catch {
      onNotify?.(t.dailyReportPdfError, 'error');
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="pos-scroll flex-1 overflow-y-auto p-4 pb-24 md:p-6 md:pb-8">
      <div className="mx-auto max-w-5xl space-y-5">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              {t.calendarTitle}
            </h1>
            <p className="mt-0.5 text-sm text-slate-500">{t.calendarSubtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleGoToday}
              className="h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              {t.today}
            </button>
            <div className="flex items-center gap-1 rounded-2xl border border-slate-200 bg-white px-2 py-1.5 shadow-sm">
              <button
                type="button"
                onClick={() => setCurrentDate(new Date(year, month - 1, 1))}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100"
                aria-label={t.prevMonth}
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <span className="min-w-[138px] text-center text-sm font-bold text-slate-900">
                {t.monthNames[month]} {year}
              </span>
              <button
                type="button"
                onClick={() => setCurrentDate(new Date(year, month + 1, 1))}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100"
                aria-label={t.nextMonth}
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Monthly Calendar Card */}
        <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-3 shadow-sm sm:p-5">
          {/* Weekday headers */}
          <div className="grid grid-cols-7 gap-1 pb-2 text-center text-[11px] font-bold text-slate-500 sm:text-xs">
            {t.weekdaysShort.map((wd) => (
              <span key={wd}>{wd}</span>
            ))}
          </div>

          {/* Days grid */}
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {calendarDays.map((cell, idx) => {
              const flags = dayFlagsMap.get(cell.dateStr);
              const hasActivity = Boolean(
                flags && (flags.sales > 0 || flags.entries > 0 || flags.products > 0 || flags.voids > 0),
              );
              const isSelected = selectedDayStr === cell.dateStr;
              const isToday = cell.dateStr === todayStr;

              return (
                <button
                  key={`${cell.dateStr}-${idx}`}
                  type="button"
                  onClick={() => handleSelectCell(cell)}
                  className={`relative flex h-14 flex-col items-center justify-between rounded-xl border p-1.5 transition-all sm:h-20 sm:items-start sm:p-2 ${
                    !cell.isCurrentMonth
                      ? 'border-transparent bg-slate-50/60 text-slate-400 opacity-60'
                      : isSelected
                      ? 'border-brand bg-brand-50/80 shadow-sm ring-2 ring-brand/25'
                      : isToday
                      ? 'border-brand/50 bg-white hover:bg-slate-50'
                      : 'border-slate-200/80 bg-white hover:border-brand/40 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                      isSelected
                        ? 'bg-brand text-white'
                        : isToday
                        ? 'bg-slate-900 text-white'
                        : cell.isCurrentMonth
                        ? 'text-slate-800'
                        : 'text-slate-400'
                    }`}
                  >
                    {cell.dayNum}
                  </span>

                  {hasActivity && flags && (
                    <div className="flex flex-wrap items-center justify-center gap-1 sm:justify-start">
                      {flags.sales > 0 && (
                        <span
                          className="h-2 w-2 rounded-full bg-brand"
                          title={`${flags.sales} ${t.legendSales}`}
                        />
                      )}
                      {flags.entries > 0 && (
                        <span
                          className="h-2 w-2 rounded-full bg-sky-500"
                          title={`${flags.entries} ${t.legendStock}`}
                        />
                      )}
                      {flags.products > 0 && (
                        <span
                          className="h-2 w-2 rounded-full bg-amber-500"
                          title={`${flags.products} ${t.legendProducts}`}
                        />
                      )}
                      {flags.voids > 0 && (
                        <span className="h-2 w-2 rounded-full bg-red-500" title={t.voidedBadge} />
                      )}
                      {flags.sales > 0 && (
                        <span className="hidden text-[10px] font-bold text-brand tabular-nums sm:inline">
                          {flags.sales}
                        </span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Legend */}
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-slate-100 pt-3 text-[11px] font-semibold text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-brand" />
              {t.legendSales}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-sky-500" />
              {t.legendStock}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              {t.legendProducts}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-red-500" />
              {t.voidedBadge}
            </span>
          </div>
        </div>

        {/* Selected Day Details */}
        <div className="space-y-4 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2.5">
              <CalendarIcon className="h-5 w-5 text-brand" />
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {t.activityFor} {selectedDisplayDate}
                </h2>
                <p className="text-xs text-slate-500 tabular-nums">
                  {selectedDayData.sales.length} {t.dayReceiptsCount} ·{' '}
                  {selectedDayData.totalEvents} {t.dayEventsCount}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleExportDailyPdf()}
              disabled={exportingPdf}
              className="flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-xs font-bold text-white shadow-sm hover:bg-brand-700 disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              {exportingPdf ? t.exportingPdf : t.exportPdf}
            </button>
          </div>

          {selectedDayData.totalEvents === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">{t.noActivityDay}</div>
          ) : (
            <div className="space-y-5">
              {/* Sales & Receipts */}
              {selectedDayData.sales.length > 0 && (
                <div>
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                    {t.sectionReceipts} ({selectedDayData.sales.length})
                  </h3>
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {selectedDayData.sales.map((s) => {
                      const isVoided = s.status === 'voided';
                      const bigNum = formatLargeReceiptNumber(s.receiptNumber, s.sequenceNumber);
                      return (
                        <div
                          key={s.id}
                          className={`flex flex-col gap-2 p-3.5 sm:flex-row sm:items-center sm:justify-between ${
                            isVoided ? 'bg-red-50/40' : 'hover:bg-slate-50/70'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Receipt
                                className={`h-4 w-4 shrink-0 ${
                                  isVoided ? 'text-red-600' : 'text-brand'
                                }`}
                              />
                              <span className="font-mono text-sm font-extrabold text-brand tabular-nums">
                                {bigNum}
                              </span>
                              <span className="font-mono text-xs text-slate-500 tabular-nums">
                                {s.receiptNumber}
                              </span>
                              <span className="text-xs font-semibold text-slate-500 tabular-nums">
                                · {formatTimeShort(s.createdAt)}
                              </span>
                              {isVoided && (
                                <span className="inline-flex items-center gap-1 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                                  <Ban className="h-3 w-3" />
                                  {t.voidedBadge}
                                </span>
                              )}
                            </div>
                            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                              {s.items.map((item, idx) => (
                                <span key={`${item.productId}-${idx}`} className="inline-flex items-baseline gap-1">
                                  <strong className="text-slate-600 tabular-nums">
                                    {item.quantity}x
                                  </strong>
                                  <button
                                    type="button"
                                    onClick={() => onOpenProductDetail(item.productId)}
                                    className="font-semibold text-slate-900 hover:text-brand"
                                  >
                                    {item.name}
                                  </button>
                                </span>
                              ))}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => onOpenReceipt(s)}
                            className="flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-800 hover:bg-slate-50"
                          >
                            <Printer className="h-4 w-4 text-brand" />
                            {t.viewReceipt}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Stock Entries */}
              {selectedDayData.stockEntries.length > 0 && (
                <div>
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                    {t.sectionStockEntries} ({selectedDayData.stockEntries.length})
                  </h3>
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {selectedDayData.stockEntries.map((log) => (
                      <div key={log.id} className="flex items-center justify-between gap-3 p-3 text-xs">
                        <div className="flex min-w-0 items-start gap-2.5">
                          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
                            <ArrowDownLeft className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => onOpenProductDetail(log.productId)}
                              className="text-left font-bold text-slate-900 hover:text-brand"
                            >
                              {getProductLabel(log)}
                            </button>
                            <p className="text-slate-600">{log.description}</p>
                          </div>
                        </div>
                        <div className="shrink-0 text-right tabular-nums">
                          {typeof log.quantityDelta === 'number' && (
                            <div className="font-extrabold text-brand">
                              +{log.quantityDelta} {t.unitShort}
                            </div>
                          )}
                          <div className="text-[11px] text-slate-500">
                            {formatTimeShort(log.createdAt)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Product Registrations */}
              {selectedDayData.registrations.length > 0 && (
                <div>
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                    {t.sectionRegistrations} ({selectedDayData.registrations.length})
                  </h3>
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {selectedDayData.registrations.map((log) => (
                      <div key={log.id} className="flex items-center justify-between gap-3 p-3 text-xs">
                        <div className="flex min-w-0 items-start gap-2.5">
                          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                            <PackagePlus className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => onOpenProductDetail(log.productId)}
                              className="text-left font-bold text-slate-900 hover:text-brand"
                            >
                              {getProductLabel(log)}
                            </button>
                            <p className="text-slate-600">{log.description}</p>
                          </div>
                        </div>
                        <div className="shrink-0 text-right tabular-nums">
                          {typeof log.quantityDelta === 'number' && (
                            <div className="font-bold text-slate-800">
                              {log.quantityDelta} {t.unitShort}
                            </div>
                          )}
                          <div className="text-[11px] text-slate-500">
                            {formatTimeShort(log.createdAt)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Product Edits */}
              {selectedDayData.edits.length > 0 && (
                <div>
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                    {t.sectionEdits} ({selectedDayData.edits.length})
                  </h3>
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {selectedDayData.edits.map((log) => (
                      <div key={log.id} className="flex items-center justify-between gap-3 p-3 text-xs">
                        <div className="flex min-w-0 items-start gap-2.5">
                          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                            <Edit3 className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => onOpenProductDetail(log.productId)}
                              className="text-left font-bold text-slate-900 hover:text-brand"
                            >
                              {getProductLabel(log)}
                            </button>
                            <p className="text-slate-600">{log.description}</p>
                          </div>
                        </div>
                        <span className="shrink-0 text-[11px] text-slate-500 tabular-nums">
                          {formatTimeShort(log.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Voided receipts logs */}
              {selectedDayData.voids.length > 0 && (
                <div>
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                    {t.sectionVoided} ({selectedDayData.voids.length})
                  </h3>
                  <div className="divide-y divide-slate-100 rounded-xl border border-red-200 bg-red-50/30">
                    {selectedDayData.voids.map((log) => (
                      <div key={log.id} className="flex items-center justify-between gap-3 p-3 text-xs">
                        <div className="flex min-w-0 items-start gap-2.5">
                          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-red-100 text-red-700">
                            <RotateCcw className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => onOpenProductDetail(log.productId)}
                              className="text-left font-bold text-slate-900 hover:text-brand"
                            >
                              {getProductLabel(log)}
                            </button>
                            <p className="text-red-700">{log.description}</p>
                            {log.meta?.reason && (
                              <p className="text-slate-600">
                                {t.reasonLabel}: {log.meta.reason}
                              </p>
                            )}
                          </div>
                        </div>
                        <span className="shrink-0 text-[11px] text-slate-500 tabular-nums">
                          {formatTimeShort(log.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
