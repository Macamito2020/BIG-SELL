import React, {useMemo, useState} from 'react';
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  Share2,
} from 'lucide-react';
import type {ReportPeriod, Sale, StoreSettings} from '../types/pos';
import {buildReportSummary} from '../services/reports';
import {
  createCashClosingPdf,
  createReportA4Pdf,
  exportReportCsv,
  shareOrDownloadPdf,
} from '../services/pdfService';
import {bluetoothPrinter} from '../services/bluetoothPrinter';
import {buildCashClosingEscPos} from '../services/escpos';
import {detectCapabilities} from '../utils/capabilities';
import {formatMT, paymentMethodLabel, toLocalDateInputValue} from '../utils/format';

interface ReportsViewProps {
  sales: Sale[];
  settings: StoreSettings;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({sales, settings, onNotify}) => {
  const today = toLocalDateInputValue(new Date());
  const [period, setPeriod] = useState<ReportPeriod>('day');
  const [customStart, setCustomStart] = useState(today);
  const [customEnd, setCustomEnd] = useState(today);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const caps = detectCapabilities();

  const summary = useMemo(
    () => buildReportSummary(sales, period, customStart, customEnd),
    [sales, period, customStart, customEnd],
  );

  const salesInPeriod = useMemo(() => {
    const startMs = summary.startDate.getTime();
    const endMs = summary.endDate.getTime();
    return sales
      .filter((s) => {
        const t = new Date(s.createdAt).getTime();
        return t >= startMs && t <= endMs;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [sales, summary.startDate, summary.endDate]);

  const handleExportReportPdf = async () => {
    setBusyAction('pdf');
    try {
      const doc = createReportA4Pdf(summary, settings);
      const stamp = toLocalDateInputValue(new Date());
      const res = await shareOrDownloadPdf(
        doc,
        `relatorio-${stamp}.pdf`,
        `Relatório de Vendas — ${summary.periodLabel}`,
        false,
      );
      onNotify(
        res === 'shared' ? 'Relatório PDF partilhado.' : 'Relatório PDF descarregado.',
        'success',
      );
    } catch {
      onNotify('Não foi possível gerar o PDF do relatório.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportCsv = () => {
    try {
      exportReportCsv(summary, salesInPeriod);
      onNotify('Relatório CSV exportado.', 'success');
    } catch {
      onNotify('Erro ao exportar ficheiro CSV.', 'error');
    }
  };

  const handlePrintCashClosing = async () => {
    setBusyAction('closing-bt');
    try {
      const bytes = buildCashClosingEscPos(summary, settings);
      await bluetoothPrinter.writeBytes(bytes);
      onNotify('Fecho de caixa enviado para a impressora térmica 58 mm.', 'success');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Erro ao imprimir fecho de caixa via Bluetooth.';
      onNotify(msg, 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleShareCashClosingPdf = async () => {
    setBusyAction('closing-pdf');
    try {
      const doc = createCashClosingPdf(summary, settings);
      const stamp = toLocalDateInputValue(new Date());
      const res = await shareOrDownloadPdf(
        doc,
        `fecho-caixa-${stamp}.pdf`,
        `Fecho de Caixa — ${summary.periodLabel}`,
        caps.hasFileShare,
      );
      onNotify(
        res === 'shared'
          ? 'Fecho de caixa 58 mm pronto para partilha.'
          : 'Fecho de caixa 58 mm guardado em PDF.',
        'success',
      );
    } catch {
      onNotify('Erro ao gerar o PDF do fecho de caixa.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="pos-scroll flex-1 overflow-y-auto p-4 pb-24 md:p-6 md:pb-8">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header & Export Actions */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Relatórios</h1>
            <p className="mt-0.5 text-sm text-slate-500">
              {summary.periodLabel} · Vendas anuladas excluídas dos totais
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              <FileSpreadsheet className="h-4 w-4 text-brand" />
              Exportar CSV
            </button>
            <button
              type="button"
              onClick={() => void handleExportReportPdf()}
              disabled={busyAction === 'pdf'}
              className="flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50 whitespace-nowrap disabled:opacity-60"
            >
              <FileText className="h-4 w-4 text-brand" />
              Exportar PDF
            </button>
            {caps.hasBluetooth ? (
              <button
                type="button"
                onClick={() => void handlePrintCashClosing()}
                disabled={busyAction === 'closing-bt'}
                className="flex h-11 items-center gap-2 rounded-xl bg-brand px-4 text-sm font-bold text-white hover:bg-brand-700 whitespace-nowrap disabled:opacity-60"
              >
                <Printer className="h-4 w-4" />
                {busyAction === 'closing-bt' ? 'A imprimir...' : 'Fecho 58 mm'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleShareCashClosingPdf()}
                disabled={busyAction === 'closing-pdf'}
                className="flex h-11 items-center gap-2 rounded-xl bg-brand px-4 text-sm font-bold text-white hover:bg-brand-700 whitespace-nowrap disabled:opacity-60"
              >
                {caps.hasFileShare ? (
                  <Share2 className="h-4 w-4" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                Fecho PDF 58 mm
              </button>
            )}
          </div>
        </div>

        {/* Period Selector */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex items-center gap-1 rounded-2xl bg-slate-200/60 p-1">
            {(
              [
                {id: 'day', label: 'Dia'},
                {id: 'week', label: 'Semana'},
                {id: 'month', label: 'Mês'},
                {id: 'custom', label: 'Intervalo'},
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPeriod(tab.id)}
                className={`h-10 rounded-xl px-4 text-sm font-bold transition-colors whitespace-nowrap ${
                  period === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {period === 'custom' && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                aria-label="Data inicial"
                className="h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 tabular-nums focus:border-brand focus:outline-none"
              />
              <span className="text-xs font-semibold text-slate-500">até</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                aria-label="Data final"
                className="h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 tabular-nums focus:border-brand focus:outline-none"
              />
            </div>
          )}
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-4">
            <p className="text-xs font-semibold text-slate-500">Total de Vendas</p>
            <p className="mt-1.5 text-xl font-extrabold text-brand tabular-nums sm:text-2xl">
              {formatMT(summary.revenue)}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {summary.salesCount} vendas · {summary.itemsSold} artigos
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-4">
            <p className="text-xs font-semibold text-slate-500">Lucro Bruto</p>
            <p className="mt-1.5 text-xl font-extrabold text-slate-900 tabular-nums sm:text-2xl">
              {formatMT(summary.profit)}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              Margem: {summary.marginPercent.toFixed(1)}%
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-4">
            <p className="text-xs font-semibold text-slate-500">Custo das Vendas</p>
            <p className="mt-1.5 text-xl font-extrabold text-slate-900 tabular-nums sm:text-2xl">
              {formatMT(summary.cost)}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              Ticket médio: {formatMT(summary.averageTicket)}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-4">
            <p className="text-xs font-semibold text-slate-500">Descontos e Anuladas</p>
            <p className="mt-1.5 text-xl font-extrabold text-slate-900 tabular-nums sm:text-2xl">
              {formatMT(summary.discounts)}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {summary.voidedCount} anuladas ({formatMT(summary.voidedTotal)})
            </p>
          </div>
        </div>

        {/* Two Column Breakdown: Payment Methods & Top Products */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Payment Methods */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 lg:col-span-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Métodos de Pagamento</h2>
              {caps.hasBluetooth && (
                <button
                  type="button"
                  onClick={() => void handleShareCashClosingPdf()}
                  className="text-xs font-semibold text-brand hover:underline"
                >
                  Fecho em PDF
                </button>
              )}
            </div>

            <div className="mt-4 space-y-4">
              {summary.paymentBreakdown.map((row) => (
                <div key={row.method} className="space-y-1.5">
                  <div className="flex items-baseline justify-between text-sm tabular-nums">
                    <div>
                      <span className="font-bold text-slate-900">
                        {paymentMethodLabel(row.method)}
                      </span>
                      <span className="ml-2 text-xs text-slate-500">
                        {row.count} {row.count === 1 ? 'venda' : 'vendas'}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="font-bold text-slate-900">{formatMT(row.total)}</span>
                      <span className="ml-2 text-xs text-slate-500">
                        {row.percentage.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-brand transition-all"
                      style={{width: `${Math.min(100, row.percentage)}%`}}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Top Selling Products */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 lg:col-span-7">
            <h2 className="text-base font-bold text-slate-900">Produtos Mais Vendidos</h2>

            {summary.topProducts.length === 0 ? (
              <div className="py-10 text-center">
                <BarChart3 className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-2 text-sm text-slate-500">
                  Sem vendas concluídas neste período.
                </p>
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th className="pb-2.5 pr-3">Produto</th>
                      <th className="pb-2.5 px-2 text-right">Qtd</th>
                      <th className="pb-2.5 px-2 text-right">Receita</th>
                      <th className="pb-2.5 pl-2 text-right">Lucro</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {summary.topProducts.map((item, idx) => (
                      <tr key={`${item.productId}-${idx}`} className="hover:bg-slate-50/70">
                        <td className="py-2.5 pr-3">
                          <div className="font-semibold text-slate-900">{item.name}</div>
                          <div className="text-xs text-slate-500">{item.category}</div>
                        </td>
                        <td className="py-2.5 px-2 text-right font-bold text-slate-800">
                          {item.quantity}
                        </td>
                        <td className="py-2.5 px-2 text-right font-semibold text-slate-900">
                          {formatMT(item.revenue)}
                        </td>
                        <td className="py-2.5 pl-2 text-right font-bold text-brand">
                          {formatMT(item.profit)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
