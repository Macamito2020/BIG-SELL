import React, {useEffect, useRef, useState} from 'react';
import {
  AlertCircle,
  Bluetooth,
  BluetoothConnected,
  CheckCircle2,
  Database,
  Download,
  HardDrive,
  Printer,
  Save,
  ShieldCheck,
  Store,
  Upload,
} from 'lucide-react';
import {
  db,
  exportFullBackup,
  importFullBackup,
  requestPersistentStorage,
  validateBackupPayload,
} from '../db/database';
import {
  bluetoothPrinter,
  type PrinterConnectionState,
} from '../services/bluetoothPrinter';
import {buildTestPrintEscPos} from '../services/escpos';
import type {BackupPayload, StoreSettings} from '../types/pos';
import {detectCapabilities} from '../utils/capabilities';
import {formatDateTime, toLocalDateInputValue} from '../utils/format';
import {PWAInstallButton} from '../components/PWAInstallButton';

interface SettingsViewProps {
  settings: StoreSettings;
  productsCount: number;
  salesCount: number;
  storagePersisted: boolean | null;
  onStoragePersistedChange: (val: boolean) => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  productsCount,
  salesCount,
  storagePersisted,
  onStoragePersistedChange,
  onNotify,
}) => {
  const [storeName, setStoreName] = useState(settings.storeName);
  const [nuit, setNuit] = useState(settings.nuit);
  const [address, setAddress] = useState(settings.address);
  const [phone, setPhone] = useState(settings.phone);
  const [receiptFooter, setReceiptFooter] = useState(settings.receiptFooter);
  const [savingStore, setSavingStore] = useState(false);

  const [printerState, setPrinterState] = useState<PrinterConnectionState>(
    bluetoothPrinter.getState(),
  );
  const [printerBusy, setPrinterBusy] = useState(false);
  const [printerMsg, setPrinterMsg] = useState<string | null>(null);

  const [pendingImport, setPendingImport] = useState<BackupPayload | null>(null);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const caps = detectCapabilities();

  useEffect(() => {
    setStoreName(settings.storeName);
    setNuit(settings.nuit);
    setAddress(settings.address);
    setPhone(settings.phone);
    setReceiptFooter(settings.receiptFooter);
  }, [settings]);

  useEffect(() => {
    return bluetoothPrinter.subscribe(setPrinterState);
  }, []);

  const handleSaveStore = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingStore(true);
    try {
      await db.settings.put({
        ...settings,
        storeName: storeName.trim() || 'Caixa Verde PDV',
        nuit: nuit.trim(),
        address: address.trim(),
        phone: phone.trim(),
        receiptFooter: receiptFooter.trim() || 'Obrigado pela sua preferência!',
      });
      onNotify('Dados do estabelecimento guardados.', 'success');
    } catch {
      onNotify('Erro ao guardar os dados da loja.', 'error');
    } finally {
      setSavingStore(false);
    }
  };

  const handleConnectPrinter = async () => {
    setPrinterBusy(true);
    setPrinterMsg(null);
    try {
      const state = await bluetoothPrinter.connect();
      await db.settings.put({
        ...settings,
        lastPrinterName: state.deviceName,
      });
      onNotify(`Impressora "${state.deviceName || 'BLE 58mm'}" ligada.`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao ligar impressora.';
      setPrinterMsg(msg);
      onNotify(msg, 'error');
    } finally {
      setPrinterBusy(false);
    }
  };

  const handleTestPrint = async () => {
    setPrinterBusy(true);
    setPrinterMsg(null);
    try {
      const bytes = buildTestPrintEscPos(settings);
      await bluetoothPrinter.writeBytes(bytes);
      onNotify('Teste de impressão enviado para a térmica 58 mm.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha no teste de impressão.';
      setPrinterMsg(msg);
      onNotify(msg, 'error');
    } finally {
      setPrinterBusy(false);
    }
  };

  const handleRequestPersist = async () => {
    const res = await requestPersistentStorage();
    onStoragePersistedChange(res.persisted);
    if (!res.supported) {
      onNotify(
        'Este navegador não suporta storage.persist. Faça cópias de segurança JSON regularmente.',
        'info',
      );
    } else if (res.persisted) {
      onNotify('Armazenamento persistente activado neste aparelho.', 'success');
    } else {
      onNotify(
        'O navegador não garantiu persistência automática. Instale o PWA no ecrã inicial e faça cópias JSON.',
        'info',
      );
    }
  };

  const handleExportJson = async () => {
    try {
      const payload = await exportFullBackup();
      const json = JSON.stringify(payload, null, 2);
      const blob = new Blob([json], {type: 'application/json;charset=utf-8'});
      const stamp = toLocalDateInputValue(new Date());
      const filename = `copia-caixa-verde-${stamp}.json`;

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 400);

      onNotify(`Cópia de segurança exportada (${filename}).`, 'success');
    } catch {
      onNotify('Erro ao gerar a cópia de segurança JSON.', 'error');
    }
  };

  const handleSelectImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const validated = validateBackupPayload(parsed);
      setPendingImport(validated);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'O ficheiro seleccionado não é válido.',
        'error',
      );
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingImport) return;
    setImporting(true);
    try {
      await importFullBackup(pendingImport);
      onNotify(
        `Cópia restaurada: ${pendingImport.products.length} produtos e ${pendingImport.sales.length} vendas.`,
        'success',
      );
      setPendingImport(null);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Erro ao importar cópia de segurança.',
        'error',
      );
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="pos-scroll flex-1 overflow-y-auto p-4 pb-24 md:p-6 md:pb-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Definições</h1>
            <p className="mt-0.5 text-sm text-slate-500">
              Estabelecimento, impressora térmica 58 mm, dados offline e cópias de segurança.
            </p>
          </div>
          <PWAInstallButton compact />
        </div>

        {/* Thermal Printer 58mm Section */}
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Printer className="h-5 w-5 text-brand" />
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Impressora Térmica 58 mm (Bluetooth BLE · ESC/POS)
                </h2>
                <p className="text-xs text-slate-500">
                  Recibos e fecho de caixa sem fios em impressoras térmicas de 58 mm.
                </p>
              </div>
            </div>
          </div>

          {!caps.hasBluetooth ? (
            <div className="mt-4 flex items-start gap-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <div>
                <p className="font-bold">Bluetooth não suportado neste navegador</p>
                <p className="mt-1 text-xs leading-relaxed">
                  O Safari (iPhone/iPad) e alguns navegadores não expõem Web Bluetooth. O PDV
                  continua a funcionar normalmente: todos os recibos e fechos de caixa podem ser
                  partilhados ou impressos em formato <strong>PDF 58 mm</strong>.
                </p>
              </div>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 text-sm">
                <div className="flex items-center gap-2.5">
                  {printerState.connected ? (
                    <BluetoothConnected className="h-5 w-5 text-brand" />
                  ) : (
                    <Bluetooth className="h-5 w-5 text-slate-400" />
                  )}
                  <div>
                    <p className="font-bold text-slate-900">
                      {printerState.connected
                        ? `Ligada: ${printerState.deviceName || 'Impressora BLE'}`
                        : 'Nenhuma impressora ligada'}
                    </p>
                    {!printerState.connected && settings.lastPrinterName && (
                      <p className="text-xs text-slate-500">
                        Última utilizada: {settings.lastPrinterName}
                      </p>
                    )}
                  </div>
                </div>

                {printerState.connected && (
                  <button
                    type="button"
                    onClick={() => bluetoothPrinter.disconnect()}
                    className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-100"
                  >
                    Desligar
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleConnectPrinter()}
                  disabled={printerBusy}
                  className="flex h-12 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-60"
                >
                  <Bluetooth className="h-4 w-4" />
                  {printerState.connected ? 'Trocar Impressora' : 'Ligar Impressora Bluetooth'}
                </button>

                <button
                  type="button"
                  onClick={() => void handleTestPrint()}
                  disabled={printerBusy}
                  className="flex h-12 items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                >
                  <Printer className="h-4 w-4" />
                  {printerBusy ? 'A comunicar...' : 'Teste de Impressão'}
                </button>
              </div>

              {printerMsg && (
                <p className="text-xs font-medium text-amber-800">{printerMsg}</p>
              )}
            </div>
          )}
        </section>

        {/* Data, Storage Persist & JSON Backup */}
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <Database className="h-5 w-5 text-brand" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Dados Locais e Cópia de Segurança (JSON)
              </h2>
              <p className="text-xs text-slate-500 tabular-nums">
                IndexedDB local · {productsCount} produtos · {salesCount} vendas guardadas
              </p>
            </div>
          </div>

          {/* Storage Persist Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3">
            <div className="flex items-center gap-2.5 text-sm">
              {storagePersisted ? (
                <ShieldCheck className="h-5 w-5 shrink-0 text-brand" />
              ) : (
                <HardDrive className="h-5 w-5 shrink-0 text-amber-700" />
              )}
              <div>
                <p className="font-bold text-slate-900">
                  {storagePersisted
                    ? 'Armazenamento persistente protegido'
                    : 'Armazenamento local padrão'}
                </p>
                <p className="text-xs text-slate-500">
                  {settings.lastBackupAt
                    ? `Última cópia JSON: ${formatDateTime(settings.lastBackupAt)}`
                    : 'Ainda não foi feita nenhuma cópia de segurança JSON.'}
                </p>
              </div>
            </div>
            {!storagePersisted && (
              <button
                type="button"
                onClick={() => void handleRequestPersist()}
                className="h-10 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
              >
                Pedir Persistência
              </button>
            )}
          </div>

          {/* Export & Import Buttons */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => void handleExportJson()}
              className="flex h-12 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-bold text-white hover:bg-brand-700"
            >
              <Download className="h-4 w-4" />
              Exportar Cópia Completa (JSON)
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex h-12 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50"
            >
              <Upload className="h-4 w-4" />
              Importar Cópia (JSON)
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleSelectImportFile(e)}
              className="hidden"
            />
          </div>

          {pendingImport && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 space-y-3">
              <div className="font-bold">Confirmar restauro da cópia de segurança?</div>
              <p className="text-xs leading-relaxed tabular-nums">
                Ficheiro exportado em{' '}
                <strong>{formatDateTime(pendingImport.exportedAt)}</strong> contendo{' '}
                <strong>{pendingImport.products.length} produtos</strong> e{' '}
                <strong>{pendingImport.sales.length} vendas</strong>. Os dados actuais deste
                aparelho serão substituídos.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPendingImport(null)}
                  className="h-10 rounded-xl border border-amber-300 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmImport()}
                  disabled={importing}
                  className="h-10 rounded-xl bg-amber-700 px-4 text-xs font-bold text-white hover:bg-amber-800 disabled:opacity-60"
                >
                  {importing ? 'A restaurar...' : 'Substituir e Restaurar'}
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Store Profile for Receipts */}
        <form
          onSubmit={handleSaveStore}
          className="rounded-2xl border border-slate-200/90 bg-white p-5 space-y-4"
        >
          <div className="flex items-center gap-2.5">
            <Store className="h-5 w-5 text-brand" />
            <div>
              <h2 className="text-base font-bold text-slate-900">Dados do Recibo e Loja</h2>
              <p className="text-xs text-slate-500">
                Aparecem no cabeçalho e rodapé dos recibos 58 mm e relatórios PDF.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Nome da Loja
              </label>
              <input
                type="text"
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                className="h-12 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">NUIT</label>
              <input
                type="text"
                value={nuit}
                onChange={(e) => setNuit(e.target.value)}
                className="h-12 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900 tabular-nums focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">Morada</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="h-12 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">Telefone</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="h-12 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-700">
              Mensagem de Rodapé do Recibo
            </label>
            <input
              type="text"
              value={receiptFooter}
              onChange={(e) => setReceiptFooter(e.target.value)}
              className="h-12 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>

          <button
            type="submit"
            disabled={savingStore}
            className="flex h-12 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {savingStore ? 'A guardar...' : 'Guardar Dados da Loja'}
          </button>
        </form>

        {/* Device Capabilities Summary */}
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5">
          <h2 className="text-base font-bold text-slate-900">Compatibilidade deste Aparelho</h2>
          <div className="mt-3 grid grid-cols-1 gap-2.5 text-sm sm:grid-cols-2">
            {[
              {
                label: 'Câmara (código de barras)',
                ok: caps.hasCamera,
                fallback: 'Alternativa activa: digitação manual / leitor USB',
              },
              {
                label: 'Web Bluetooth (térmica 58 mm)',
                ok: caps.hasBluetooth,
                fallback: 'Alternativa activa: recibo PDF 58 mm',
              },
              {
                label: 'Partilha nativa de PDF',
                ok: caps.hasFileShare,
                fallback: 'Alternativa activa: descarga directa do PDF',
              },
              {
                label: 'Armazenamento persistente',
                ok: Boolean(storagePersisted),
                fallback: 'Use cópia de segurança JSON diária',
              },
            ].map((row) => (
              <div
                key={row.label}
                className="flex items-start gap-2.5 rounded-xl bg-slate-50 px-3.5 py-2.5"
              >
                {row.ok ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                )}
                <div>
                  <div className="font-semibold text-slate-900">{row.label}</div>
                  <div className="text-xs text-slate-500">
                    {row.ok ? 'Disponível' : row.fallback}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
