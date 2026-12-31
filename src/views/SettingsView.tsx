import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  Bluetooth,
  BluetoothConnected,
  Check,
  CheckCircle2,
  Database,
  Download,
  Globe,
  HardDrive,
  Printer,
  Receipt,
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
} from '../db/warehouseDatabase';
import {
  bluetoothPrinter,
  type PrinterConnectionState,
} from '../services/bluetoothPrinter';
import {buildWarehouseTestPrintRasterEscPos} from '../services/warehouseEscpos';
import {
  createBackupPdf,
  extractBackupDataFromPdf,
  shareOrDownloadPdf,
} from '../services/pdfService';
import {
  getReceiptFontSizeLabel,
  getReceiptTemplateDescription,
  getReceiptTemplateLabel,
  getReceiptTemplateMeta,
  RECEIPT_FONT_SIZE_ORDER,
  RECEIPT_TEMPLATE_ORDER,
} from '../services/receiptTemplates';
import {
  getReceiptFontConfig,
  getReceiptFontLabel,
  RECEIPT_FONT_ORDER,
} from '../services/receiptFonts';
import {createSampleReceiptSale} from '../services/receiptRaster';
import {
  normalizeReceiptFont,
  normalizeReceiptFontSize,
  normalizeReceiptTemplate,
  translations,
  type BackupPayload,
  type Language,
  type ReceiptFontSize,
  type ReceiptFontStyle,
  type ReceiptTemplateId,
  type WarehouseSettings,
} from '../types/warehouse';
import {detectCapabilities} from '../utils/capabilities';
import {formatDateTime, toLocalDateInputValue} from '../utils/format';
import {PWAInstallButton} from '../components/PWAInstallButton';
import {ReceiptPreviewCard} from '../components/ReceiptPreviewCard';

interface SettingsViewProps {
  settings: WarehouseSettings;
  productsCount: number;
  salesCount: number;
  storagePersisted: boolean | null;
  onStoragePersistedChange: (val: boolean) => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  lang: Language;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  productsCount,
  salesCount,
  storagePersisted,
  onStoragePersistedChange,
  onNotify,
  lang,
}) => {
  const [storeName, setStoreName] = useState(settings.storeName);
  const [nuit, setNuit] = useState(settings.nuit);
  const [address, setAddress] = useState(settings.address);
  const [phone, setPhone] = useState(settings.phone);
  const [receiptFooter, setReceiptFooter] = useState(settings.receiptFooter);
  const [receiptOperator, setReceiptOperator] = useState(settings.receiptOperator ?? '');
  const [receiptRegister, setReceiptRegister] = useState(settings.receiptRegister ?? '');
  const [savingStore, setSavingStore] = useState(false);

  const savedTemplate = normalizeReceiptTemplate(settings.receiptTemplate);
  const savedFont = normalizeReceiptFont(settings.receiptFont);
  const savedFontSize = normalizeReceiptFontSize(settings.receiptFontSize);
  const [draftTemplate, setDraftTemplate] = useState<ReceiptTemplateId>(savedTemplate);
  const [draftFont, setDraftFont] = useState<ReceiptFontStyle>(savedFont);
  const [draftFontSize, setDraftFontSize] = useState<ReceiptFontSize>(savedFontSize);
  const [savingTemplate, setSavingTemplate] = useState(false);

  const [printerState, setPrinterState] = useState<PrinterConnectionState>(
    bluetoothPrinter.getState(),
  );
  const [printerBusy, setPrinterBusy] = useState(false);
  const [printerMsg, setPrinterMsg] = useState<string | null>(null);

  const [pendingImport, setPendingImport] = useState<BackupPayload | null>(null);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const caps = detectCapabilities();
  const t = translations[lang] || translations.pt;
  const sampleSale = useMemo(() => createSampleReceiptSale(lang), [lang]);

  useEffect(() => {
    setStoreName(settings.storeName);
    setNuit(settings.nuit);
    setAddress(settings.address);
    setPhone(settings.phone);
    setReceiptFooter(settings.receiptFooter);
    setReceiptOperator(settings.receiptOperator ?? '');
    setReceiptRegister(settings.receiptRegister ?? '');
    setDraftTemplate(normalizeReceiptTemplate(settings.receiptTemplate));
    setDraftFont(normalizeReceiptFont(settings.receiptFont));
    setDraftFontSize(normalizeReceiptFontSize(settings.receiptFontSize));
  }, [settings]);

  useEffect(() => {
    return bluetoothPrinter.subscribe(setPrinterState);
  }, []);

  const handleLanguageChange = async (nextLang: Language) => {
    if (nextLang === lang) return;
    try {
      await db.settings.put({
        ...settings,
        language: nextLang,
      });
      onNotify(translations[nextLang].languageSaved, 'success');
    } catch {
      onNotify(t.settingsSaveError, 'error');
    }
  };

  const handleSaveStore = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingStore(true);
    try {
      await db.settings.put({
        ...settings,
        storeName: storeName.trim() || t.defaultStoreName,
        nuit: nuit.trim(),
        address: address.trim(),
        phone: phone.trim(),
        receiptFooter: receiptFooter.trim() || t.defaultFooter,
        receiptOperator: receiptOperator.trim() || t.defaultOperator,
        receiptRegister: receiptRegister.trim() || t.defaultRegister,
      });
      onNotify(t.settingsSaved, 'success');
    } catch {
      onNotify(t.settingsSaveError, 'error');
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
      onNotify(`${t.printerConnectedToast} (${state.deviceName || 'BLE 58mm'})`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : t.printerErrorToast;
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
      const bytes = await buildWarehouseTestPrintRasterEscPos(
        settings,
        lang,
        draftTemplate,
        draftFontSize,
        draftFont,
      );
      await bluetoothPrinter.writeBytes(bytes, {chunkDelayMs: 8});
      onNotify(t.printTestSent, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : t.printTestError;
      setPrinterMsg(msg);
      onNotify(msg, 'error');
    } finally {
      setPrinterBusy(false);
    }
  };

  const handleSaveReceiptPreferences = async () => {
    setSavingTemplate(true);
    try {
      await db.settings.put({
        ...settings,
        receiptTemplate: draftTemplate,
        receiptFont: draftFont,
        receiptFontSize: draftFontSize,
      });
      onNotify(t.receiptTemplateSavedToast, 'success');
    } catch {
      onNotify(t.settingsSaveError, 'error');
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleToggleAutoCut = async (enabled: boolean) => {
    try {
      await db.settings.put({
        ...settings,
        printerHasAutoCut: enabled,
      });
      onNotify(t.printerAutoCutSaved, 'success');
    } catch {
      onNotify(t.settingsSaveError, 'error');
    }
  };

  const handleRequestPersist = async () => {
    const res = await requestPersistentStorage();
    onStoragePersistedChange(res.persisted);
    if (!res.supported) {
      onNotify(t.persistenceUnsupported, 'info');
    } else if (res.persisted) {
      onNotify(t.persistenceActivated, 'success');
    } else {
      onNotify(t.persistenceStandard, 'info');
    }
  };

  const handleExportPdfBackup = async () => {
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
      onNotify(`${t.backupExported} (${filename})`, 'success');
    } catch {
      onNotify(t.backupExportError, 'error');
    }
  };

  const handleSelectImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const parsed = await extractBackupDataFromPdf(file);
      const validated = validateBackupPayload(parsed);
      setPendingImport(validated);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : t.backupInvalidFile, 'error');
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingImport) return;
    setImporting(true);
    try {
      await importFullBackup(pendingImport);
      onNotify(t.backupRestored, 'success');
      setPendingImport(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : t.backupRestoreError, 'error');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="pos-scroll flex-1 overflow-y-auto p-4 pb-24 md:p-6 md:pb-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              {t.settingsTitle}
            </h1>
            <p className="mt-0.5 text-sm text-slate-500">{t.settingsSubtitle}</p>
          </div>
          <PWAInstallButton compact lang={lang} />
        </div>

        {/* Language Selection (saves immediately) */}
        <section className="space-y-4 rounded-2xl border border-slate-200/90 bg-white p-5">
          <div className="flex items-center gap-2.5">
            <Globe className="h-5 w-5 text-brand" />
            <div>
              <h2 className="text-base font-bold text-slate-900">{t.languageTitle}</h2>
              <p className="text-xs text-slate-500">{t.languageDesc}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => void handleLanguageChange('pt')}
              className={`flex h-12 items-center justify-center gap-2 rounded-xl border-2 text-sm font-bold transition-all ${
                lang === 'pt'
                  ? 'border-brand bg-brand-50 text-brand shadow-sm'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {t.portuguese}
            </button>
            <button
              type="button"
              onClick={() => void handleLanguageChange('en')}
              className={`flex h-12 items-center justify-center gap-2 rounded-xl border-2 text-sm font-bold transition-all ${
                lang === 'en'
                  ? 'border-brand bg-brand-50 text-brand shadow-sm'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {t.english}
            </button>
          </div>
        </section>

        {/* Thermal Printer 58mm */}
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5">
          <div className="flex items-center gap-2.5">
            <Printer className="h-5 w-5 text-brand" />
            <div>
              <h2 className="text-base font-bold text-slate-900">{t.bluetoothPrinterTitle}</h2>
              <p className="text-xs text-slate-500">{t.bluetoothPrinterDesc}</p>
            </div>
          </div>

          {!caps.hasBluetooth ? (
            <div className="mt-4 flex items-start gap-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <div>
                <p className="font-bold">{t.bluetoothNotSupported}</p>
                <p className="mt-1 text-xs leading-relaxed">{t.bluetoothNotSupportedDesc}</p>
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
                        ? `${t.printerConnected}: ${printerState.deviceName || 'BLE 58mm'}`
                        : t.printerDisconnected}
                    </p>
                    {!printerState.connected && settings.lastPrinterName && (
                      <p className="text-xs text-slate-500">
                        {t.lastUsedPrinter}: {settings.lastPrinterName}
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
                    {t.disconnect}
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
                  {printerState.connected ? t.changePrinter : t.connectPrinter}
                </button>

                <button
                  type="button"
                  onClick={() => void handleTestPrint()}
                  disabled={printerBusy}
                  className="flex h-12 items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                >
                  <Printer className="h-4 w-4" />
                  {printerBusy ? t.communicating : t.testPrint}
                </button>
              </div>

              {printerMsg && <p className="text-xs font-medium text-amber-800">{printerMsg}</p>}

              <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900">{t.printerAutoCutLabel}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{t.printerAutoCutDesc}</p>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(settings.printerHasAutoCut)}
                  onChange={(e) => void handleToggleAutoCut(e.target.checked)}
                  className="mt-1 h-5 w-5 shrink-0 rounded border-slate-300 text-brand accent-brand focus:ring-brand"
                />
              </label>
            </div>
          )}
        </section>

        {/* Receipt Template (4 models) + Font Size + Live Preview before saving */}
        <section className="space-y-4 rounded-2xl border border-slate-200/90 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Receipt className="h-5 w-5 text-brand" />
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {t.receiptSectionTitle} · {t.receiptTemplateTitle}
                </h2>
                <p className="text-xs text-slate-500">{t.receiptTemplateDesc}</p>
              </div>
            </div>
            {draftTemplate === savedTemplate &&
              draftFont === savedFont &&
              draftFontSize === savedFontSize && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {t.receiptTemplateSavedBadge}
                </span>
              )}
          </div>

          {/* 4 Templates */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {RECEIPT_TEMPLATE_ORDER.map((tplId) => {
              const meta = getReceiptTemplateMeta(tplId);
              const selected = draftTemplate === tplId;
              const label = getReceiptTemplateLabel(tplId, lang);
              const desc = getReceiptTemplateDescription(tplId, lang);
              return (
                <button
                  key={tplId}
                  type="button"
                  onClick={() => setDraftTemplate(tplId)}
                  className={`flex min-h-[76px] flex-col items-start justify-between rounded-xl border-2 px-3.5 py-3 text-left transition-all ${
                    selected
                      ? 'border-brand bg-brand-50/70 text-brand shadow-sm'
                      : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span
                      className="text-sm leading-tight"
                      style={{fontFamily: meta.cssFamily, fontWeight: meta.boldWeight}}
                    >
                      {label}
                    </span>
                    {selected && <Check className="h-4 w-4 shrink-0 text-brand" />}
                  </div>
                  <span className="mt-1 text-xs leading-snug text-slate-500">{desc}</span>
                </button>
              );
            })}
          </div>

          {/* Receipt Font Selector (9 offline fonts) */}
          <div className="space-y-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                {t.receiptFontTitle}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">{t.receiptFontDesc}</p>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {RECEIPT_FONT_ORDER.map((fontId) => {
                const cfg = getReceiptFontConfig(fontId);
                const selected = draftFont === fontId;
                return (
                  <button
                    key={fontId}
                    type="button"
                    onClick={() => setDraftFont(fontId)}
                    className={`flex min-h-[48px] items-center justify-between gap-2 rounded-xl border-2 px-3 py-2 text-left transition-all ${
                      selected
                        ? 'border-brand bg-brand-50/70 text-brand shadow-sm'
                        : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className="min-w-0 text-sm leading-tight"
                      style={{fontFamily: cfg.cssFamily, fontWeight: cfg.brandWeight}}
                    >
                      {getReceiptFontLabel(fontId, lang)}
                    </span>
                    {selected && <Check className="h-4 w-4 shrink-0 text-brand" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Font Size selector (Normal by default) */}
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
              {t.receiptFontSizeLabel}
            </p>
            <div className="grid grid-cols-3 gap-2.5">
              {RECEIPT_FONT_SIZE_ORDER.map((sizeId) => {
                const selected = draftFontSize === sizeId;
                return (
                  <button
                    key={sizeId}
                    type="button"
                    onClick={() => setDraftFontSize(sizeId)}
                    className={`flex h-11 items-center justify-center rounded-xl border-2 text-sm font-bold transition-all ${
                      selected
                        ? 'border-brand bg-brand-50/70 text-brand shadow-sm'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {getReceiptFontSizeLabel(sizeId, lang)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Receipt Preview BEFORE saving */}
          <div className="rounded-2xl border border-slate-200 bg-slate-100/80 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                {t.receiptTemplatePreviewLabel} · {getReceiptTemplateLabel(draftTemplate, lang)} ·{' '}
                {getReceiptFontLabel(draftFont, lang)}
              </span>
              {(draftTemplate !== savedTemplate ||
                draftFont !== savedFont ||
                draftFontSize !== savedFontSize) && (
                <span className="text-xs font-semibold text-amber-800">
                  {t.receiptTemplatePendingSave}
                </span>
              )}
            </div>
            <ReceiptPreviewCard
              sale={sampleSale}
              settings={settings}
              lang={lang}
              isNewSale={true}
              templateId={draftTemplate}
              fontSize={draftFontSize}
              fontStyle={draftFont}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => void handleSaveReceiptPreferences()}
              disabled={
                savingTemplate ||
                (draftTemplate === savedTemplate &&
                  draftFont === savedFont &&
                  draftFontSize === savedFontSize)
              }
              className="flex h-12 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-bold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
            >
              <Save className="h-4 w-4" />
              {savingTemplate ? t.saving : t.receiptTemplateSaveBtn}
            </button>
          </div>
        </section>

        {/* Data & JSON Backup */}
        <section className="space-y-4 rounded-2xl border border-slate-200/90 bg-white p-5">
          <div className="flex items-center gap-2.5">
            <Database className="h-5 w-5 text-brand" />
            <div>
              <h2 className="text-base font-bold text-slate-900">{t.backupTitle}</h2>
              <p className="text-xs text-slate-500 tabular-nums">
                {t.backupStats} · {productsCount} {t.productsTitle.toLowerCase()} · {salesCount}{' '}
                {t.dayReceiptsCount}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3">
            <div className="flex items-center gap-2.5 text-sm">
              {storagePersisted ? (
                <ShieldCheck className="h-5 w-5 shrink-0 text-brand" />
              ) : (
                <HardDrive className="h-5 w-5 shrink-0 text-amber-700" />
              )}
              <div>
                <p className="font-bold text-slate-900">
                  {storagePersisted ? t.persistentStorageOn : t.persistentStorageOff}
                </p>
                <p className="text-xs text-slate-500 tabular-nums">
                  {settings.lastBackupAt
                    ? `${t.lastBackupLabel}: ${formatDateTime(settings.lastBackupAt)}`
                    : t.noBackupYet}
                </p>
              </div>
            </div>
            {!storagePersisted && (
              <button
                type="button"
                onClick={() => void handleRequestPersist()}
                className="h-10 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-800"
              >
                {t.requestPersistence}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => void handleExportPdfBackup()}
              className="flex h-12 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-bold text-white hover:bg-brand-700"
            >
              <Download className="h-4 w-4" />
              {t.exportBackupBtn}
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex h-12 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50"
            >
              <Upload className="h-4 w-4" />
              {t.importBackupBtn}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              onChange={(e) => void handleSelectImportFile(e)}
              className="hidden"
            />
          </div>

          {pendingImport && (
            <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
              <div className="font-bold">{t.confirmRestoreTitle}</div>
              <p className="text-xs leading-relaxed tabular-nums">
                {t.confirmRestoreDesc} ({pendingImport.products.length}{' '}
                {t.productsTitle.toLowerCase()}, {pendingImport.sales.length} {t.dayReceiptsCount})
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPendingImport(null)}
                  className="h-10 rounded-xl border border-amber-300 bg-white px-4 text-xs font-bold text-slate-700"
                >
                  {t.cancel}
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmImport()}
                  disabled={importing}
                  className="h-10 rounded-xl bg-amber-700 px-4 text-xs font-bold text-white disabled:opacity-60"
                >
                  {importing ? t.restoring : t.confirmRestoreBtn}
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Store Profile */}
        <form
          onSubmit={handleSaveStore}
          className="space-y-4 rounded-2xl border border-slate-200/90 bg-white p-5"
        >
          <div className="flex items-center gap-2.5">
            <Store className="h-5 w-5 text-brand" />
            <div>
              <h2 className="text-base font-bold text-slate-900">{t.storeProfileTitle}</h2>
              <p className="text-xs text-slate-500">{t.storeProfileDesc}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                {t.storeNameLabel}
              </label>
              <input
                type="text"
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                className="h-12 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900 focus:border-brand focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                {t.nuitLabel}
              </label>
              <input
                type="text"
                value={nuit}
                onChange={(e) => setNuit(e.target.value)}
                className="h-12 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900 tabular-nums focus:border-brand focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                {t.addressLabel}
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="h-12 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900 focus:border-brand focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                {t.phoneInputLabel}
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="h-12 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900 focus:border-brand focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                {t.operatorInputLabel}
              </label>
              <input
                type="text"
                value={receiptOperator}
                onChange={(e) => setReceiptOperator(e.target.value)}
                placeholder={t.defaultOperator}
                className="h-12 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900 focus:border-brand focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                {t.registerInputLabel}
              </label>
              <input
                type="text"
                value={receiptRegister}
                onChange={(e) => setReceiptRegister(e.target.value)}
                placeholder={t.defaultRegister}
                className="h-12 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900 focus:border-brand focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-700">
              {t.footerLabel}
            </label>
            <input
              type="text"
              value={receiptFooter}
              onChange={(e) => setReceiptFooter(e.target.value)}
              className="h-12 w-full rounded-xl border border-slate-300 px-3.5 text-slate-900 focus:border-brand focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={savingStore}
            className="flex h-12 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {savingStore ? t.saving : t.saveSettings}
          </button>
        </form>

        {/* Device Compatibility Summary */}
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5">
          <h2 className="text-base font-bold text-slate-900">{t.compatibilityTitle}</h2>
          <div className="mt-3 grid grid-cols-1 gap-2.5 text-sm sm:grid-cols-2">
            {[
              {label: t.compatCamera, ok: caps.hasCamera, fallback: t.compatCameraFallback},
              {
                label: t.compatBluetooth,
                ok: caps.hasBluetooth,
                fallback: t.compatBluetoothFallback,
              },
              {label: t.compatShare, ok: caps.hasFileShare, fallback: t.compatShareFallback},
              {
                label: t.compatPersist,
                ok: Boolean(storagePersisted),
                fallback: t.compatPersistFallback,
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
                    {row.ok ? t.compatAvailable : row.fallback}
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
