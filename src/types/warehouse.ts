import type {Product, StoreSettings} from './pos';

export type Language = 'pt' | 'en';

export type AuditAction = 'create' | 'update' | 'stock_entry' | 'sale' | 'sale_void';

export interface ProductAuditLog {
  id?: number;
  productId: number;
  productName?: string;
  action: AuditAction;
  description: string;
  quantityDelta?: number;
  receiptNumber?: string;
  meta?: {
    field?: string;
    oldValue?: string;
    newValue?: string;
    reason?: string;
  };
  createdAt: string;
}

export interface WarehouseProduct extends Product {
  initialStock?: number;
}

export type ReceiptFontStyle =
  | 'default'
  | 'mono'
  | 'serif'
  | 'condensed'
  | 'heavy'
  | 'nunito'
  | 'lora'
  | 'robotoMono'
  | 'merriweather';

export type ReceiptTemplateId = 'cafe' | 'loja' | 'restaurante' | 'pagamento';

export type ReceiptFontSize = 'small' | 'normal' | 'large';

export interface WarehouseSettings extends StoreSettings {
  language: Language;
  migratedFromLegacy?: boolean;
  printerHasAutoCut?: boolean;
  receiptFont?: ReceiptFontStyle;
  receiptTemplate?: ReceiptTemplateId;
  receiptFontSize?: ReceiptFontSize;
  receiptOperator?: string;
  receiptRegister?: string;
}

export interface WarehouseSaleItem {
  productId: number;
  name: string;
  category: string;
  quantity: number;
}

export interface WarehouseSale {
  id?: number;
  receiptNumber: string;
  sequenceNumber?: number;
  createdAt: string;
  items: WarehouseSaleItem[];
  status: 'completed' | 'voided';
  voidReason?: string;
  voidedAt?: string;
}

export interface WarehouseCartItem {
  productId: number;
  name: string;
  category: string;
  quantity: number;
  maxStock: number;
}

export interface BackupPayload {
  app: string;
  version: number;
  exportedAt: string;
  settings: WarehouseSettings;
  products: WarehouseProduct[];
  sales: WarehouseSale[];
  auditLogs: ProductAuditLog[];
}

export interface TranslationStrings {
  // App & nav
  appTitle: string;
  preparingApp: string;
  navSales: string;
  navProducts: string;
  navHistory: string;
  navReports: string;
  navSettings: string;
  offline: string;
  updateAvailable: string;
  later: string;
  updateNow: string;
  dailyBackupReminder: string;
  exportJson: string;
  remindTomorrow: string;
  close: string;
  cancel: string;
  back: string;
  confirmQuestion: string;
  yesConfirm: string;
  save: string;
  saving: string;
  search: string;
  clearSearch: string;
  all: string;
  units: string;
  unit: string;
  unitShort: string;
  items: string;
  item: string;
  noResults: string;
  tryAnotherSearch: string;
  lowStock: string;
  outOfStock: string;
  availableStock: string;
  minLabel: string;
  noCode: string;
  codeLabel: string;
  unknownDate: string;

  // PosView (Vendas)
  tabNewSale: string;
  tabSalesHistory: string;
  searchProductOrCode: string;
  scanCode: string;
  scanBarcodeTitle: string;
  emptyCatalogTitle: string;
  emptyCatalogHint: string;
  addProduct: string;
  cart: string;
  viewCart: string;
  cartEmpty: string;
  cartEmptyHint: string;
  clearCart: string;
  clearCartConfirm: string;
  yesClear: string;
  remove: string;
  registerSale: string;
  registeringSale: string;
  confirmSaleDesc: string;
  stockLimitReached: string;
  barcodeNotFound: string;
  successSaleRegistered: string;
  errorInsufficientStock: string;
  errorRegisterSale: string;
  newPickup: string;
  decreaseQty: string;
  increaseQty: string;
  addOneUnit: string;
  closeCart: string;
  noSalesYetTitle: string;
  noSalesYetHint: string;
  stockDisp: string;

  // ProductsView
  productsTitle: string;
  productsActiveCount: string;
  productsLowCount: string;
  productsOutCount: string;
  newProduct: string;
  editProduct: string;
  stockReplenishAlert: string;
  viewAlerts: string;
  searchProductsPlaceholder: string;
  filterActive: string;
  filterLowStock: string;
  filterOutOfStock: string;
  filterArchived: string;
  noProductsInView: string;
  addStock: string;
  edit: string;
  archive: string;
  reactivate: string;
  archiveConfirm: string;
  reactivateConfirm: string;
  productNameLabel: string;
  productNamePlaceholder: string;
  categoryLabel: string;
  categoryPlaceholder: string;
  barcodeLabel: string;
  barcodePlaceholder: string;
  initialStockLabel: string;
  currentStockLabel: string;
  minStockAlertLabel: string;
  saveChanges: string;
  createProduct: string;
  quantityToAdd: string;
  stockEntryDesc: string;
  updatingStock: string;
  errorProductNameRequired: string;
  errorBarcodeDuplicate: string;
  errorSaveProduct: string;
  errorInvalidQuantity: string;
  errorAddStock: string;
  successStockAdded: string;
  successProductCreated: string;
  successProductUpdated: string;
  productArchived: string;
  productReactivated: string;
  tapNameForDetails: string;
  stockEntryNote: string;
  importProductsPdfBtn: string;
  readingPdfProducts: string;
  importProductsPdfTitle: string;
  importProductsPdfSubtitle: string;
  importPdfFoundCount: (n: number) => string;
  importPdfSelectedCount: (n: number) => string;
  importPdfNewCount: (n: number) => string;
  importPdfDupCount: (n: number) => string;
  importPdfSelectAll: string;
  importPdfDeselectAll: string;
  importPdfDuplicateHeading: string;
  importPdfDuplicateSkip: string;
  importPdfDuplicateUpdate: string;
  importPdfDuplicateBadge: string;
  importPdfInFileDupBadge: string;
  importPdfCurrentStock: string;
  importPdfNamePlaceholder: string;
  importPdfCategoryPlaceholder: string;
  importPdfConfirmBtn: (count: number) => string;
  importPdfImporting: string;
  importPdfNoRowsSelected: string;
  importPdfScannedError: string;
  importPdfEmptyError: string;
  importPdfReadError: string;
  importPdfPasswordError: string;
  importPdfSummaryTitle: string;
  importPdfSummaryImported: string;
  importPdfSummaryUpdated: string;
  importPdfSummaryIgnored: string;
  importPdfSummaryNote: string;
  importPdfDoneBtn: string;
  importPdfRemoveRow: string;
  importPdfPriceIgnoredNote: string;
  importPdfNoMatchesHint: string;
  importPdfStockLabel: string;
  importPdfMinStockLabel: string;
  importPdfLowStockCount: (n: number) => string;

  // ProductDetailModal
  productDetails: string;
  dateRegistered: string;
  initialStock: string;
  totalEntries: string;
  totalSold: string;
  remainingStock: string;
  voidedReturned: string;
  auditHistory: string;
  noAuditLogs: string;
  openReceipt: string;
  actionCreate: string;
  actionUpdate: string;
  actionStockEntry: string;
  actionSale: string;
  actionSaleVoid: string;

  // HistoryView
  historyTitle: string;
  historySummary: string;
  searchHistoryPlaceholder: string;
  periodAll: string;
  periodToday: string;
  period7d: string;
  period30d: string;
  statusAll: string;
  statusCompleted: string;
  statusVoided: string;
  voidedBadge: string;
  details: string;
  reprint: string;
  voidAction: string;
  noReceiptsFound: string;
  receiptDetailsTitle: string;
  productsForPickup: string;
  reprintPdf: string;
  voidReceiptTitle: string;
  voidReceiptDesc: string;
  voidReasonLabel: string;
  voidReasonPlaceholder: string;
  voidReasonRequired: string;
  voiding: string;
  confirmVoid: string;
  receiptVoidedNotice: string;
  receiptVoidedSuccess: string;
  reasonLabel: string;
  voidedAtLabel: string;
  quickVoidReasons: string[];

  // ReportsView (Calendar)
  calendarTitle: string;
  calendarSubtitle: string;
  prevMonth: string;
  nextMonth: string;
  today: string;
  goToToday: string;
  monthNames: string[];
  weekdaysShort: string[];
  activityFor: string;
  selectDayPrompt: string;
  noActivityDay: string;
  legendSales: string;
  legendStock: string;
  legendProducts: string;
  sectionReceipts: string;
  sectionRegistrations: string;
  sectionEdits: string;
  sectionStockEntries: string;
  sectionVoided: string;
  viewReceipt: string;
  dayReceiptsCount: string;
  dayEventsCount: string;
  tapReceiptHint: string;
  exportPdf: string;
  exportingPdf: string;
  dailyReportTitle: string;
  dailyReportPdfSuccess: string;
  dailyReportPdfError: string;
  dailyReportNoSales: string;
  dailyReportValidReceipts: string;
  dailyReportVoidedReceipts: string;
  dailyReportTotalUnits: string;
  dailyReportReceiptTotalUnits: string;
  dailyReportDeliveryStatus: string;
  dailyReportStatusValid: string;
  dailyReportStatusVoided: string;
  dailyReportPage: string;
  dailyReportOf: string;
  dailyReportIssuedAt: string;

  // ReceiptModal & ESC/POS & PDF
  receiptTitle: string;
  receiptNoShort: string;
  receiptBannerText: string;
  receiptBannerEscPos: string;
  receiptNumberHeader: string;
  dateAndTime: string;
  dateLabel: string;
  warehousePickupHeading: string;
  productCol: string;
  qtyCol: string;
  defaultFooter: string;
  modelBFooter: string;
  reprintNotice: string;
  voidedReceiptBanner: string;
  print58mm: string;
  printing: string;
  sharePdf: string;
  savePdf: string;
  downloadPdf: string;
  shareReceiptPdf: string;
  bluetoothUnavailableShort: string;
  receiptSentToPrinter: string;
  receiptPdfGenerated: string;
  receiptPdfError: string;
  saleSavedReadyPrint: string;
  stockUpdatedBeforePrint: string;
  printTestTitle: string;
  printTestWidth: string;
  printTestLeft: string;
  printTestRight: string;
  printTestReady: string;
  printTestSent: string;
  printTestError: string;
  defaultStoreName: string;
  phoneLabel: string;

  // SettingsView
  settingsTitle: string;
  settingsSubtitle: string;
  languageTitle: string;
  languageDesc: string;
  languageSaved: string;
  portuguese: string;
  english: string;
  bluetoothPrinterTitle: string;
  bluetoothPrinterDesc: string;
  bluetoothNotSupported: string;
  bluetoothNotSupportedDesc: string;
  printerConnected: string;
  printerDisconnected: string;
  lastUsedPrinter: string;
  disconnect: string;
  connectPrinter: string;
  changePrinter: string;
  testPrint: string;
  communicating: string;
  printerConnectedToast: string;
  printerErrorToast: string;
  printerAutoCutLabel: string;
  printerAutoCutDesc: string;
  printerAutoCutSaved: string;
  receiptSectionTitle: string;
  receiptFontTitle: string;
  receiptFontDesc: string;
  receiptFontPreviewLabel: string;
  receiptFontPendingSave: string;
  receiptFontSaveBtn: string;
  receiptFontSavedBadge: string;
  receiptFontSavedToast: string;
  receiptFontDefaultName: string;
  receiptFontMonoName: string;
  receiptFontSerifName: string;
  receiptFontCondensedName: string;
  receiptFontHeavyName: string;
  receiptFontNunitoName: string;
  receiptFontLoraName: string;
  receiptFontRobotoMonoName: string;
  receiptFontMerriweatherName: string;
  receiptTemplateTitle: string;
  receiptTemplateDesc: string;
  receiptTemplateCafeName: string;
  receiptTemplateCafeDesc: string;
  receiptTemplateLojaName: string;
  receiptTemplateLojaDesc: string;
  receiptTemplateRestauranteName: string;
  receiptTemplateRestauranteDesc: string;
  receiptTemplatePagamentoName: string;
  receiptTemplatePagamentoDesc: string;
  receiptFontSizeLabel: string;
  receiptFontSizeSmall: string;
  receiptFontSizeNormal: string;
  receiptFontSizeLarge: string;
  receiptTemplatePreviewLabel: string;
  receiptTemplatePendingSave: string;
  receiptTemplateSaveBtn: string;
  receiptTemplateSavedBadge: string;
  receiptTemplateSavedToast: string;
  defaultOperator: string;
  defaultRegister: string;
  operatorInputLabel: string;
  registerInputLabel: string;
  cafeClosedDivider: string;
  lojaReceiptTitle: string;
  lojaItemsCol: string;
  lojaQtyCol: string;
  registerLabel: string;
  operatorLabel: string;
  operShortLabel: string;
  orderLabel: string;
  totalUnitsLabel: string;
  distinctItemsLabel: string;
  pagamentoTitle: string;
  pagamentoSummaryTitle: string;
  timeLabel: string;
  statusLabel: string;
  statusValidText: string;
  statusVoidedText: string;
  totalItemsLabel: (count: number) => string;
  backupTitle: string;
  backupStats: string;
  persistentStorageOn: string;
  persistentStorageOff: string;
  lastBackupLabel: string;
  noBackupYet: string;
  requestPersistence: string;
  persistenceActivated: string;
  persistenceStandard: string;
  persistenceUnsupported: string;
  exportBackupBtn: string;
  importBackupBtn: string;
  backupExported: string;
  backupExportError: string;
  confirmRestoreTitle: string;
  confirmRestoreDesc: string;
  confirmRestoreBtn: string;
  restoring: string;
  backupRestored: string;
  backupInvalidFile: string;
  backupRestoreError: string;
  storeProfileTitle: string;
  storeProfileDesc: string;
  storeNameLabel: string;
  nuitLabel: string;
  addressLabel: string;
  phoneInputLabel: string;
  footerLabel: string;
  saveSettings: string;
  settingsSaved: string;
  settingsSaveError: string;
  compatibilityTitle: string;
  compatCamera: string;
  compatCameraFallback: string;
  compatBluetooth: string;
  compatBluetoothFallback: string;
  compatShare: string;
  compatShareFallback: string;
  compatPersist: string;
  compatPersistFallback: string;
  compatAvailable: string;

  // BarcodeScannerModal
  cameraUnavailable: string;
  cameraDenied: string;
  cameraStartError: string;
  startingCamera: string;
  manualFallbackLabel: string;
  manualCodePlaceholder: string;
  confirmBtn: string;
  closeScanner: string;

  // PWAInstallButton
  installApp: string;
  installIOS: string;
  installIOSTitle: string;
  iosStep1: string;
  iosStep2: string;
  iosStep3: string;
  understood: string;
  shareWord: string;
  homeScreenWord: string;
  addWord: string;

  // Audit descriptions (for newly created logs)
  auditInitialCreate: (stock: number) => string;
  auditSaleDesc: (qty: number) => string;
  auditStockEntryDesc: (qty: number) => string;
  auditVoidDesc: (receiptNumber: string, qty: number) => string;
  auditGenericUpdate: string;
}

export const translations: Record<Language, TranslationStrings> = {
  pt: {
    appTitle: 'Armazém Central',
    preparingApp: 'A preparar Armazém Central...',
    navSales: 'Vendas',
    navProducts: 'Produtos',
    navHistory: 'Histórico',
    navReports: 'Relatórios',
    navSettings: 'Definições',
    offline: 'Modo offline',
    updateAvailable: 'Nova versão disponível. Actualizar agora?',
    later: 'Mais tarde',
    updateNow: 'Actualizar',
    dailyBackupReminder: 'Lembrete diário: guarde uma cópia de segurança (PDF) dos seus dados.',
    exportJson: 'Exportar PDF',
    remindTomorrow: 'Lembrar amanhã',
    close: 'Fechar',
    cancel: 'Cancelar',
    back: 'Voltar',
    confirmQuestion: 'Confirmar?',
    yesConfirm: 'Sim, Confirmar',
    save: 'Guardar',
    saving: 'A guardar...',
    search: 'Pesquisar',
    clearSearch: 'Limpar Pesquisa',
    all: 'Todos',
    units: 'unidades',
    unit: 'unidade',
    unitShort: 'un.',
    items: 'artigos',
    item: 'artigo',
    noResults: 'Nenhum resultado encontrado',
    tryAnotherSearch: 'Tente pesquisar por outro nome ou código.',
    lowStock: 'Stock baixo',
    outOfStock: 'Sem stock',
    availableStock: 'Stock',
    minLabel: 'mín.',
    noCode: 'Sem código',
    codeLabel: 'Cód.',
    unknownDate: 'N/D',

    tabNewSale: 'Nova Venda',
    tabSalesHistory: 'Vendas Registadas',
    searchProductOrCode: 'Pesquisar produto ou código...',
    scanCode: 'Ler Código',
    scanBarcodeTitle: 'Ler Código de Barras',
    emptyCatalogTitle: 'Sem produtos no catálogo',
    emptyCatalogHint: 'Adicione o primeiro produto para começar a registar saídas.',
    addProduct: 'Adicionar Produto',
    cart: 'Carrinho',
    viewCart: 'Ver Carrinho',
    cartEmpty: 'Carrinho vazio',
    cartEmptyHint: 'Toque nos produtos para adicionar ao talão de levantamento.',
    clearCart: 'Limpar',
    clearCartConfirm: 'Tem certeza que pretende limpar todos os artigos do carrinho?',
    yesClear: 'Sim, Limpar',
    remove: 'Remover',
    registerSale: 'Registar Venda',
    registeringSale: 'A registar...',
    confirmSaleDesc: 'Pretende registar esta venda e emitir o recibo de levantamento com',
    stockLimitReached: 'Limite de stock atingido para',
    barcodeNotFound: 'Código não encontrado nos produtos activos.',
    successSaleRegistered: 'Venda registada e recibo gerado!',
    errorInsufficientStock: 'está sem stock.',
    errorRegisterSale: 'Erro ao registar a venda.',
    newPickup: 'Nova Venda',
    decreaseQty: 'Diminuir quantidade',
    increaseQty: 'Aumentar quantidade',
    addOneUnit: 'Adicionar 1 unidade',
    closeCart: 'Fechar carrinho',
    noSalesYetTitle: 'Ainda sem vendas registadas',
    noSalesYetHint: 'Quando registar uma venda no balcão, o recibo aparecerá aqui.',
    stockDisp: 'Stock disp.',

    productsTitle: 'Produtos',
    productsActiveCount: 'activos',
    productsLowCount: 'stock baixo',
    productsOutCount: 'sem stock',
    newProduct: 'Novo Produto',
    editProduct: 'Editar Produto',
    stockReplenishAlert: 'produto(s) precisam de reposição de stock.',
    viewAlerts: 'Ver alertas',
    searchProductsPlaceholder: 'Pesquisar por nome, categoria ou código...',
    filterActive: 'Activos',
    filterLowStock: 'Stock Baixo',
    filterOutOfStock: 'Sem Stock',
    filterArchived: 'Arquivados',
    noProductsInView: 'Nenhum produto encontrado nesta vista.',
    addStock: 'Entrada Stock',
    edit: 'Editar',
    archive: 'Arquivar',
    reactivate: 'Reactivar',
    archiveConfirm: 'arquivar',
    reactivateConfirm: 'reactivar',
    productNameLabel: 'Nome do Produto *',
    productNamePlaceholder: 'Ex.: Cimento 50kg',
    categoryLabel: 'Categoria *',
    categoryPlaceholder: 'Construção',
    barcodeLabel: 'Código de Barras',
    barcodePlaceholder: 'EAN / Código',
    initialStockLabel: 'Stock Inicial (un.) *',
    currentStockLabel: 'Stock Actual (un.) *',
    minStockAlertLabel: 'Alerta Stock Baixo',
    saveChanges: 'Guardar Alterações',
    createProduct: 'Criar Produto',
    quantityToAdd: 'Quantidade a dar entrada *',
    stockEntryDesc: 'Stock actual:',
    updatingStock: 'A actualizar...',
    errorProductNameRequired: 'Indique o nome do produto.',
    errorBarcodeDuplicate: 'Já existe um produto com este código de barras',
    errorSaveProduct: 'Erro ao guardar produto na base de dados.',
    errorInvalidQuantity: 'Indique uma quantidade válida maior que zero.',
    errorAddStock: 'Erro ao adicionar stock.',
    successStockAdded: 'Entrada de stock registada!',
    successProductCreated: 'Produto criado com sucesso!',
    successProductUpdated: 'Produto actualizado com sucesso!',
    productArchived: 'arquivado.',
    productReactivated: 'reactivado.',
    tapNameForDetails: 'Toque para ver detalhes e histórico',
    stockEntryNote: 'Use "Entrada Stock" para somar mercadoria com registo no histórico.',
    importProductsPdfBtn: 'Importar Produtos (PDF)',
    readingPdfProducts: 'A ler PDF...',
    importProductsPdfTitle: 'Pré-visualização de Importação (PDF)',
    importProductsPdfSubtitle: 'Edite, desmarque e confirme antes de gravar no aparelho.',
    importPdfFoundCount: (n) => `${n} encontrado(s)`,
    importPdfSelectedCount: (n) => `${n} seleccionado(s)`,
    importPdfNewCount: (n) => `${n} novo(s)`,
    importPdfDupCount: (n) => `${n} já existente(s)`,
    importPdfSelectAll: 'Marcar todos',
    importPdfDeselectAll: 'Desmarcar todos',
    importPdfDuplicateHeading: 'Produtos com o mesmo nome já existem:',
    importPdfDuplicateSkip: 'Ignorar duplicados',
    importPdfDuplicateUpdate: 'Actualizar existentes',
    importPdfDuplicateBadge: 'Já existe',
    importPdfInFileDupBadge: 'Repetido no PDF',
    importPdfCurrentStock: 'Actual',
    importPdfNamePlaceholder: 'Nome do produto',
    importPdfCategoryPlaceholder: 'Categoria',
    importPdfConfirmBtn: (count) => `Confirmar Importação (${count})`,
    importPdfImporting: 'A importar...',
    importPdfNoRowsSelected: 'Seleccione pelo menos um produto para importar.',
    importPdfScannedError:
      'Este PDF não contém texto seleccionável (parece ser uma foto ou documento digitalizado). Exporte um PDF com texto (ex.: a partir do Excel ou Word) e tente novamente.',
    importPdfEmptyError:
      'Não foi possível encontrar produtos ou listas válidas neste PDF. Verifique se o ficheiro tem tabelas "N.º, Produto, Preço, Stock" ou um produto por linha.',
    importPdfReadError: 'Não foi possível ler este ficheiro PDF. Verifique se não está corrompido.',
    importPdfPasswordError: 'Este PDF está protegido por palavra-passe. Remova a protecção e tente novamente.',
    importPdfSummaryTitle: 'Importação Concluída',
    importPdfSummaryImported: 'Importados (novos)',
    importPdfSummaryUpdated: 'Actualizados',
    importPdfSummaryIgnored: 'Ignorados',
    importPdfSummaryNote: 'Nenhum produto existente nem recibo foi apagado.',
    importPdfDoneBtn: 'Concluir',
    importPdfRemoveRow: 'Desmarcar produto',
    importPdfPriceIgnoredNote: 'N.º, preço e stock máximo do PDF são ignorados. Stock vazio fica em 0.',
    importPdfNoMatchesHint: 'Todos os produtos sem nome válido foram ignorados automaticamente.',
    importPdfStockLabel: 'Stock actual',
    importPdfMinStockLabel: 'Stock mínimo',
    importPdfLowStockCount: (n) => `${n} stock baixo`,

    productDetails: 'Detalhes do Produto',
    dateRegistered: 'Data de registo',
    initialStock: 'Stock inicial',
    totalEntries: 'Entradas',
    totalSold: 'Vendido',
    remainingStock: 'Restante',
    voidedReturned: 'devolvido por anulação',
    auditHistory: 'Histórico Cronológico',
    noAuditLogs: 'Sem registos no histórico deste produto.',
    openReceipt: 'Ver recibo',
    actionCreate: 'Registo',
    actionUpdate: 'Edição',
    actionStockEntry: 'Entrada',
    actionSale: 'Venda',
    actionSaleVoid: 'Anulação',

    historyTitle: 'Histórico de Vendas',
    historySummary: 'recibos válidos · anulados · unidades',
    searchHistoryPlaceholder: 'Pesquisar por número de recibo ou produto...',
    periodAll: 'Tudo',
    periodToday: 'Hoje',
    period7d: '7 dias',
    period30d: '30 dias',
    statusAll: 'Todas',
    statusCompleted: 'Válidas',
    statusVoided: 'Anuladas',
    voidedBadge: 'Anulado',
    details: 'Detalhes',
    reprint: 'Reimprimir',
    voidAction: 'Anular',
    noReceiptsFound: 'Nenhum recibo encontrado com estes filtros.',
    receiptDetailsTitle: 'Detalhes do Recibo',
    productsForPickup: 'Produtos para levantamento no armazém',
    reprintPdf: 'Reimprimir / PDF',
    voidReceiptTitle: 'Anular Recibo',
    voidReceiptDesc: 'não será apagado: ficará marcado como anulado e o stock será reposto automaticamente.',
    voidReasonLabel: 'Motivo da anulação *',
    voidReasonPlaceholder: 'Descreva o motivo...',
    voidReasonRequired: 'É obrigatório indicar o motivo da anulação.',
    voiding: 'A anular...',
    confirmVoid: 'Confirmar Anulação',
    receiptVoidedNotice: 'Recibo Anulado',
    receiptVoidedSuccess: 'anulado. Stock reposto automaticamente.',
    reasonLabel: 'Motivo',
    voidedAtLabel: 'Anulado em',
    quickVoidReasons: [
      'Erro de registo / produtos errados',
      'Cliente desistiu do levantamento',
      'Recibo emitido por lapso',
      'Devolução de mercadoria',
    ],

    calendarTitle: 'Relatórios',
    calendarSubtitle: 'Calendário mensal com toda a actividade do armazém.',
    prevMonth: 'Mês anterior',
    nextMonth: 'Mês seguinte',
    today: 'Hoje',
    goToToday: 'Ir para hoje',
    monthNames: [
      'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
      'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
    ],
    weekdaysShort: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'],
    activityFor: 'Actividade de',
    selectDayPrompt: 'Toque num dia do calendário para ver produtos registados, edições, entradas, vendas e recibos.',
    noActivityDay: 'Sem actividade registada neste dia.',
    legendSales: 'Vendas',
    legendStock: 'Entradas',
    legendProducts: 'Registos/Edições',
    sectionReceipts: 'Vendas e Recibos',
    sectionRegistrations: 'Produtos Registados',
    sectionEdits: 'Edições',
    sectionStockEntries: 'Entradas de Stock',
    sectionVoided: 'Recibos Anulados',
    viewReceipt: 'Abrir recibo',
    dayReceiptsCount: 'recibo(s)',
    dayEventsCount: 'movimento(s)',
    tapReceiptHint: 'Toque num recibo para ver os detalhes e reimprimir.',
    exportPdf: 'Exportar PDF',
    exportingPdf: 'A gerar PDF...',
    dailyReportTitle: 'Relatório Diário',
    dailyReportPdfSuccess: 'Relatório diário em PDF pronto.',
    dailyReportPdfError: 'Erro ao gerar relatório diário em PDF.',
    dailyReportNoSales: 'Sem vendas registadas neste dia.',
    dailyReportValidReceipts: 'Recibos válidos',
    dailyReportVoidedReceipts: 'Recibos anulados',
    dailyReportTotalUnits: 'Total de unidades',
    dailyReportReceiptTotalUnits: 'Total do recibo',
    dailyReportDeliveryStatus: 'Estado da entrega',
    dailyReportStatusValid: 'Válido',
    dailyReportStatusVoided: 'Anulado',
    dailyReportPage: 'Página',
    dailyReportOf: 'de',
    dailyReportIssuedAt: 'Emitido em',

    receiptTitle: 'Recibo',
    receiptNoShort: 'RECIBO Nº',
    receiptBannerText: 'RECIBO Nº',
    receiptBannerEscPos: 'RECIBO No.',
    receiptNumberHeader: 'NÚMERO DO RECIBO',
    dateAndTime: 'Data e hora',
    dateLabel: 'Data',
    warehousePickupHeading: 'LEVANTAMENTO NO ARMAZÉM',
    productCol: 'Produto',
    qtyCol: 'Qtd',
    defaultFooter: 'Apresente este recibo no armazém',
    modelBFooter: 'Apresente este recibo no armazém',
    reprintNotice: '2ª VIA / REIMPRESSÃO',
    voidedReceiptBanner: 'RECIBO ANULADO',
    print58mm: 'Imprimir 58 mm',
    printing: 'A imprimir...',
    sharePdf: 'Partilhar PDF',
    savePdf: 'Guardar PDF',
    downloadPdf: 'Descarregar PDF',
    shareReceiptPdf: 'Partilhar Recibo PDF',
    bluetoothUnavailableShort: 'Web Bluetooth não está disponível neste navegador (ex.: Safari/iOS). Partilhe ou guarde o recibo em PDF 58 mm.',
    receiptSentToPrinter: 'enviado para a impressora 58 mm.',
    receiptPdfGenerated: 'Recibo PDF pronto.',
    receiptPdfError: 'Erro ao gerar recibo em PDF.',
    saleSavedReadyPrint: 'Venda Guardada',
    stockUpdatedBeforePrint: 'Stock actualizado antes da impressão',
    printTestTitle: 'TESTE DE IMPRESSAO',
    printTestWidth: 'Largura: 58 mm (32 colunas)',
    printTestLeft: 'Alinhamento Esq.',
    printTestRight: 'Dir. OK',
    printTestReady: 'Impressora pronta a usar!',
    printTestSent: 'Teste de impressão enviado para a térmica 58 mm.',
    printTestError: 'Falha no teste de impressão.',
    defaultStoreName: 'Armazém Central',
    phoneLabel: 'Tel',

    settingsTitle: 'Definições',
    settingsSubtitle: 'Idioma, impressora térmica 58 mm, dados offline e cópias de segurança.',
    languageTitle: 'Idioma',
    languageDesc: 'Aplicado imediatamente a toda a interface e aos recibos (guardado no telefone).',
    languageSaved: 'Idioma actualizado para Português.',
    portuguese: 'Português',
    english: 'English',
    bluetoothPrinterTitle: 'Impressora Térmica 58 mm (Bluetooth BLE)',
    bluetoothPrinterDesc: 'Imprime recibos de levantamento com o número em destaque.',
    bluetoothNotSupported: 'Bluetooth não suportado neste navegador',
    bluetoothNotSupportedDesc: 'O Safari (iPhone/iPad) não suporta Web Bluetooth. Os recibos podem ser partilhados ou impressos em PDF 58 mm.',
    printerConnected: 'Ligada',
    printerDisconnected: 'Nenhuma impressora ligada',
    lastUsedPrinter: 'Última utilizada',
    disconnect: 'Desligar',
    connectPrinter: 'Ligar Impressora Bluetooth',
    changePrinter: 'Trocar Impressora',
    testPrint: 'Teste de Impressão',
    communicating: 'A comunicar...',
    printerConnectedToast: 'Impressora ligada.',
    printerErrorToast: 'Erro ao ligar impressora.',
    printerAutoCutLabel: 'A impressora tem corte automático',
    printerAutoCutDesc: 'Avança só o necessário antes de cortar. Se desligado, não envia o comando de corte.',
    printerAutoCutSaved: 'Definição de corte automático guardada.',
    receiptSectionTitle: 'Recibo',
    receiptFontTitle: 'Fonte do Recibo',
    receiptFontDesc: 'Escolha entre 9 estilos guardados offline no aparelho. Vale para o ecrã, PDF e impressora térmica Bluetooth (raster ESC/POS).',
    receiptFontPreviewLabel: 'Pré-visualização do recibo',
    receiptFontPendingSave: 'Pré-visualização activa — toque em Guardar para aplicar.',
    receiptFontSaveBtn: 'Guardar Preferência',
    receiptFontSavedBadge: 'Preferência guardada no aparelho',
    receiptFontSavedToast: 'Fonte do recibo guardada com sucesso.',
    receiptFontDefaultName: 'Padrão',
    receiptFontMonoName: 'Monoespaçada',
    receiptFontSerifName: 'Serifada',
    receiptFontCondensedName: 'Condensada',
    receiptFontHeavyName: 'Negrito forte',
    receiptFontNunitoName: 'Nunito',
    receiptFontLoraName: 'Lora',
    receiptFontRobotoMonoName: 'Roboto Mono',
    receiptFontMerriweatherName: 'Serifada (Merriweather)',
    receiptTemplateTitle: 'Modelo do Recibo',
    receiptTemplateDesc: 'Escolha entre 4 modelos para 58 mm e PDF. Na impressora térmica Bluetooth, o recibo sai idêntico em imagem (raster ESC/POS).',
    receiptTemplateCafeName: 'Café',
    receiptTemplateCafeDesc: 'Centrado, tracejado, quantidade + produto e total de unidades.',
    receiptTemplateLojaName: 'Loja',
    receiptTemplateLojaDesc: 'Sem serifa, negrito, tabela Artigos | Qtd com linhas sólidas.',
    receiptTemplateRestauranteName: 'Restaurante',
    receiptTemplateRestauranteDesc: 'Monoespaçada, pedido centrado, separadores duplos (====).',
    receiptTemplatePagamentoName: 'Pagamento',
    receiptTemplatePagamentoDesc: 'Monoespaçada, título entre ***, blocos em colunas.',
    receiptFontSizeLabel: 'Tamanho de letra',
    receiptFontSizeSmall: 'Pequeno',
    receiptFontSizeNormal: 'Normal',
    receiptFontSizeLarge: 'Grande',
    receiptTemplatePreviewLabel: 'Pré-visualização do recibo',
    receiptTemplatePendingSave: 'Pré-visualização activa — toque em Guardar para aplicar.',
    receiptTemplateSaveBtn: 'Guardar Preferência',
    receiptTemplateSavedBadge: 'Preferência guardada no aparelho',
    receiptTemplateSavedToast: 'Preferências do recibo guardadas com sucesso.',
    defaultOperator: 'Balcão',
    defaultRegister: 'Caixa 1',
    operatorInputLabel: 'Operador (no recibo)',
    registerInputLabel: 'Caixa / Balcão (no recibo)',
    cafeClosedDivider: 'Recibo Emitido',
    lojaReceiptTitle: 'Recibo',
    lojaItemsCol: 'Artigos',
    lojaQtyCol: 'Qtd',
    registerLabel: 'Caixa',
    operatorLabel: 'Operador',
    operShortLabel: 'Oper',
    orderLabel: 'Pedido Nº',
    totalUnitsLabel: 'Total de unidades',
    distinctItemsLabel: 'Artigos distintos',
    pagamentoTitle: 'RECIBO DE LEVANTAMENTO',
    pagamentoSummaryTitle: 'Detalhe do resumo',
    timeLabel: 'Hora',
    statusLabel: 'Estado',
    statusValidText: 'Válido',
    statusVoidedText: 'Anulado',
    totalItemsLabel: (count) => `Total ${count} ${count === 1 ? 'artigo' : 'artigos'}`,
    backupTitle: 'Dados Locais e Cópia de Segurança (PDF)',
    backupStats: 'IndexedDB offline',
    persistentStorageOn: 'Armazenamento persistente protegido',
    persistentStorageOff: 'Armazenamento local padrão',
    lastBackupLabel: 'Última cópia PDF',
    noBackupYet: 'Ainda não foi feita nenhuma cópia de segurança PDF.',
    requestPersistence: 'Pedir Persistência',
    persistenceActivated: 'Armazenamento persistente activado neste aparelho.',
    persistenceStandard: 'O navegador não garantiu persistência automática. Faça cópias PDF regularmente.',
    persistenceUnsupported: 'Este navegador não suporta storage.persist. Faça cópias PDF regularmente.',
    exportBackupBtn: 'Exportar Cópia Completa (PDF)',
    importBackupBtn: 'Importar Cópia (PDF)',
    backupExported: 'Cópia de segurança PDF exportada.',
    backupExportError: 'Erro ao gerar a cópia de segurança PDF.',
    confirmRestoreTitle: 'Confirmar restauro da cópia de segurança?',
    confirmRestoreDesc: 'Os dados actuais deste aparelho serão substituídos pelo ficheiro seleccionado.',
    confirmRestoreBtn: 'Substituir e Restaurar',
    restoring: 'A restaurar...',
    backupRestored: 'Cópia de segurança restaurada com sucesso.',
    backupInvalidFile: 'O ficheiro seleccionado não é válido.',
    backupRestoreError: 'Erro ao restaurar cópia de segurança.',
    storeProfileTitle: 'Dados do Estabelecimento e Recibo',
    storeProfileDesc: 'Aparecem no cabeçalho e rodapé dos recibos 58 mm e PDF.',
    storeNameLabel: 'Nome do Estabelecimento',
    nuitLabel: 'NUIT',
    addressLabel: 'Morada',
    phoneInputLabel: 'Telefone',
    footerLabel: 'Mensagem de Rodapé do Recibo',
    saveSettings: 'Guardar Definições',
    settingsSaved: 'Definições guardadas com sucesso.',
    settingsSaveError: 'Erro ao guardar definições.',
    compatibilityTitle: 'Compatibilidade deste Aparelho',
    compatCamera: 'Câmara (código de barras)',
    compatCameraFallback: 'Alternativa activa: digitação manual / leitor USB',
    compatBluetooth: 'Web Bluetooth (térmica 58 mm)',
    compatBluetoothFallback: 'Alternativa activa: recibo PDF 58 mm',
    compatShare: 'Partilha nativa de PDF',
    compatShareFallback: 'Alternativa activa: descarga directa do PDF',
    compatPersist: 'Armazenamento persistente',
    compatPersistFallback: 'Use cópia de segurança PDF diária',
    compatAvailable: 'Disponível',

    cameraUnavailable: 'Câmara não disponível neste aparelho ou navegador. Introduza o código manualmente abaixo.',
    cameraDenied: 'Permissão da câmara recusada. Pode activar nas definições ou digitar o código abaixo.',
    cameraStartError: 'Não foi possível iniciar a câmara. Pode continuar a usar o código manual ou leitor USB.',
    startingCamera: 'A iniciar câmara...',
    manualFallbackLabel: 'Alternativa manual / leitor USB',
    manualCodePlaceholder: 'Digite ou leia o código...',
    confirmBtn: 'Confirmar',
    closeScanner: 'Fechar leitor',

    installApp: 'Instalar App',
    installIOS: 'Instalar no iOS',
    installIOSTitle: 'Instalar no iPhone / iPad',
    iosStep1: 'Toque no botão',
    iosStep2: 'Deslize para baixo e escolha',
    iosStep3: 'Toque em',
    understood: 'Entendido',
    shareWord: 'Partilhar',
    homeScreenWord: 'Ecrã inicial',
    addWord: 'Adicionar',

    auditInitialCreate: (stock) => `Registo inicial (stock: ${stock})`,
    auditSaleDesc: (qty) => `Saída por venda (${qty} un.)`,
    auditStockEntryDesc: (qty) => `Entrada de stock (+${qty} un.)`,
    auditVoidDesc: (receiptNumber, qty) => `Anulação ${receiptNumber} (+${qty} un. reposto)`,
    auditGenericUpdate: 'Actualização de dados do produto',
  },
  en: {
    appTitle: 'Central Warehouse',
    preparingApp: 'Preparing Central Warehouse...',
    navSales: 'Sales',
    navProducts: 'Products',
    navHistory: 'History',
    navReports: 'Reports',
    navSettings: 'Settings',
    offline: 'Offline mode',
    updateAvailable: 'New version available. Update now?',
    later: 'Later',
    updateNow: 'Update',
    dailyBackupReminder: 'Daily reminder: export a PDF backup copy of your data.',
    exportJson: 'Export PDF',
    remindTomorrow: 'Remind tomorrow',
    close: 'Close',
    cancel: 'Cancel',
    back: 'Back',
    confirmQuestion: 'Confirm?',
    yesConfirm: 'Yes, Confirm',
    save: 'Save',
    saving: 'Saving...',
    search: 'Search',
    clearSearch: 'Clear Search',
    all: 'All',
    units: 'units',
    unit: 'unit',
    unitShort: 'pcs',
    items: 'items',
    item: 'item',
    noResults: 'No results found',
    tryAnotherSearch: 'Try searching by another name or barcode.',
    lowStock: 'Low stock',
    outOfStock: 'Out of stock',
    availableStock: 'Stock',
    minLabel: 'min.',
    noCode: 'No barcode',
    codeLabel: 'Code',
    unknownDate: 'N/A',

    tabNewSale: 'New Sale',
    tabSalesHistory: 'Recorded Sales',
    searchProductOrCode: 'Search product or barcode...',
    scanCode: 'Scan Code',
    scanBarcodeTitle: 'Scan Barcode',
    emptyCatalogTitle: 'No products in catalog',
    emptyCatalogHint: 'Add your first product to start recording warehouse pickups.',
    addProduct: 'Add Product',
    cart: 'Cart',
    viewCart: 'View Cart',
    cartEmpty: 'Cart is empty',
    cartEmptyHint: 'Tap products to add items to the pickup receipt.',
    clearCart: 'Clear',
    clearCartConfirm: 'Are you sure you want to clear all items from the cart?',
    yesClear: 'Yes, Clear',
    remove: 'Remove',
    registerSale: 'Register Sale',
    registeringSale: 'Registering...',
    confirmSaleDesc: 'Register this sale and issue a warehouse pickup receipt with',
    stockLimitReached: 'Stock limit reached for',
    barcodeNotFound: 'Barcode not found in active products.',
    successSaleRegistered: 'Sale registered and receipt generated!',
    errorInsufficientStock: 'is out of stock.',
    errorRegisterSale: 'Error registering sale.',
    newPickup: 'New Sale',
    decreaseQty: 'Decrease quantity',
    increaseQty: 'Increase quantity',
    addOneUnit: 'Add 1 unit',
    closeCart: 'Close cart',
    noSalesYetTitle: 'No sales recorded yet',
    noSalesYetHint: 'When you register a sale at the counter, the receipt will appear here.',
    stockDisp: 'Avail. stock',

    productsTitle: 'Products',
    productsActiveCount: 'active',
    productsLowCount: 'low stock',
    productsOutCount: 'out of stock',
    newProduct: 'New Product',
    editProduct: 'Edit Product',
    stockReplenishAlert: 'product(s) need stock replenishment.',
    viewAlerts: 'View alerts',
    searchProductsPlaceholder: 'Search by name, category, or barcode...',
    filterActive: 'Active',
    filterLowStock: 'Low Stock',
    filterOutOfStock: 'Out of Stock',
    filterArchived: 'Archived',
    noProductsInView: 'No products found in this view.',
    addStock: 'Stock Entry',
    edit: 'Edit',
    archive: 'Archive',
    reactivate: 'Reactivate',
    archiveConfirm: 'archive',
    reactivateConfirm: 'reactivate',
    productNameLabel: 'Product Name *',
    productNamePlaceholder: 'E.g.: Cement 50kg',
    categoryLabel: 'Category *',
    categoryPlaceholder: 'Construction',
    barcodeLabel: 'Barcode',
    barcodePlaceholder: 'EAN / Code',
    initialStockLabel: 'Initial Stock (pcs) *',
    currentStockLabel: 'Current Stock (pcs) *',
    minStockAlertLabel: 'Low Stock Alert',
    saveChanges: 'Save Changes',
    createProduct: 'Create Product',
    quantityToAdd: 'Quantity to add *',
    stockEntryDesc: 'Current stock:',
    updatingStock: 'Updating...',
    errorProductNameRequired: 'Please enter the product name.',
    errorBarcodeDuplicate: 'A product with this barcode already exists',
    errorSaveProduct: 'Error saving product to the database.',
    errorInvalidQuantity: 'Enter a valid quantity greater than zero.',
    errorAddStock: 'Error adding stock.',
    successStockAdded: 'Stock entry recorded!',
    successProductCreated: 'Product created successfully!',
    successProductUpdated: 'Product updated successfully!',
    productArchived: 'archived.',
    productReactivated: 'reactivated.',
    tapNameForDetails: 'Tap to view details and history',
    stockEntryNote: 'Use "Stock Entry" to add incoming stock with history tracking.',
    importProductsPdfBtn: 'Import Products (PDF)',
    readingPdfProducts: 'Reading PDF...',
    importProductsPdfTitle: 'PDF Import Preview',
    importProductsPdfSubtitle: 'Edit, uncheck, and confirm before saving on this device.',
    importPdfFoundCount: (n) => `${n} found`,
    importPdfSelectedCount: (n) => `${n} selected`,
    importPdfNewCount: (n) => `${n} new`,
    importPdfDupCount: (n) => `${n} already exist`,
    importPdfSelectAll: 'Select all',
    importPdfDeselectAll: 'Deselect all',
    importPdfDuplicateHeading: 'Products with the same name already exist:',
    importPdfDuplicateSkip: 'Skip duplicates',
    importPdfDuplicateUpdate: 'Update existing',
    importPdfDuplicateBadge: 'Already exists',
    importPdfInFileDupBadge: 'Duplicate in PDF',
    importPdfCurrentStock: 'Current',
    importPdfNamePlaceholder: 'Product name',
    importPdfCategoryPlaceholder: 'Category',
    importPdfConfirmBtn: (count) => `Confirm Import (${count})`,
    importPdfImporting: 'Importing...',
    importPdfNoRowsSelected: 'Select at least one product to import.',
    importPdfScannedError:
      'This PDF contains no selectable text (it appears to be a scanned photo or image). Export a text-based PDF (e.g. from Excel or Word) and try again.',
    importPdfEmptyError:
      'No valid products or lists were found in this PDF. Make sure it has tables with "No., Product, Price, Stock" or one product per line.',
    importPdfReadError: 'Could not read this PDF file. Please verify it is not corrupted.',
    importPdfPasswordError: 'This PDF is password-protected. Remove the password and try again.',
    importPdfSummaryTitle: 'Import Complete',
    importPdfSummaryImported: 'Imported (new)',
    importPdfSummaryUpdated: 'Updated',
    importPdfSummaryIgnored: 'Ignored',
    importPdfSummaryNote: 'No existing products or receipts were deleted.',
    importPdfDoneBtn: 'Done',
    importPdfRemoveRow: 'Uncheck product',
    importPdfPriceIgnoredNote: 'No., price, and max stock from the PDF are ignored. Blank stock defaults to 0.',
    importPdfNoMatchesHint: 'Rows without a valid product name were automatically skipped.',
    importPdfStockLabel: 'Current stock',
    importPdfMinStockLabel: 'Min. stock',
    importPdfLowStockCount: (n) => `${n} low stock`,

    productDetails: 'Product Details',
    dateRegistered: 'Registered on',
    initialStock: 'Initial stock',
    totalEntries: 'Entries',
    totalSold: 'Sold',
    remainingStock: 'Remaining',
    voidedReturned: 'returned from voided',
    auditHistory: 'Chronological History',
    noAuditLogs: 'No history records for this product yet.',
    openReceipt: 'Open receipt',
    actionCreate: 'Created',
    actionUpdate: 'Edited',
    actionStockEntry: 'Entry',
    actionSale: 'Sale',
    actionSaleVoid: 'Voided',

    historyTitle: 'Sales History',
    historySummary: 'valid receipts · voided · units',
    searchHistoryPlaceholder: 'Search by receipt number or product...',
    periodAll: 'All',
    periodToday: 'Today',
    period7d: '7 days',
    period30d: '30 days',
    statusAll: 'All',
    statusCompleted: 'Valid',
    statusVoided: 'Voided',
    voidedBadge: 'Voided',
    details: 'Details',
    reprint: 'Reprint',
    voidAction: 'Void',
    noReceiptsFound: 'No receipts found with these filters.',
    receiptDetailsTitle: 'Receipt Details',
    productsForPickup: 'Products for warehouse pickup',
    reprintPdf: 'Reprint / PDF',
    voidReceiptTitle: 'Void Receipt',
    voidReceiptDesc: 'will not be deleted: it will be marked as voided and stock will be restored automatically.',
    voidReasonLabel: 'Reason for voiding *',
    voidReasonPlaceholder: 'Describe the reason...',
    voidReasonRequired: 'A reason is required to void this receipt.',
    voiding: 'Voiding...',
    confirmVoid: 'Confirm Void',
    receiptVoidedNotice: 'Voided Receipt',
    receiptVoidedSuccess: 'voided. Stock restored automatically.',
    reasonLabel: 'Reason',
    voidedAtLabel: 'Voided on',
    quickVoidReasons: [
      'Entry error / wrong products',
      'Customer cancelled pickup',
      'Issued by mistake',
      'Merchandise returned',
    ],

    calendarTitle: 'Reports',
    calendarSubtitle: 'Monthly calendar showing all warehouse activity.',
    prevMonth: 'Previous month',
    nextMonth: 'Next month',
    today: 'Today',
    goToToday: 'Go to today',
    monthNames: [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ],
    weekdaysShort: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    activityFor: 'Activity for',
    selectDayPrompt: 'Tap a day on the calendar to inspect registered products, edits, stock entries, sales, and receipts.',
    noActivityDay: 'No activity recorded on this day.',
    legendSales: 'Sales',
    legendStock: 'Entries',
    legendProducts: 'Created/Edited',
    sectionReceipts: 'Sales & Receipts',
    sectionRegistrations: 'Products Registered',
    sectionEdits: 'Product Edits',
    sectionStockEntries: 'Stock Entries',
    sectionVoided: 'Voided Receipts',
    viewReceipt: 'Open receipt',
    dayReceiptsCount: 'receipt(s)',
    dayEventsCount: 'event(s)',
    tapReceiptHint: 'Tap a receipt to view details and reprint.',
    exportPdf: 'Export PDF',
    exportingPdf: 'Generating PDF...',
    dailyReportTitle: 'Daily Report',
    dailyReportPdfSuccess: 'Daily PDF report ready.',
    dailyReportPdfError: 'Error generating daily PDF report.',
    dailyReportNoSales: 'No sales recorded on this day.',
    dailyReportValidReceipts: 'Valid receipts',
    dailyReportVoidedReceipts: 'Voided receipts',
    dailyReportTotalUnits: 'Total units',
    dailyReportReceiptTotalUnits: 'Receipt total',
    dailyReportDeliveryStatus: 'Delivery status',
    dailyReportStatusValid: 'Valid',
    dailyReportStatusVoided: 'Voided',
    dailyReportPage: 'Page',
    dailyReportOf: 'of',
    dailyReportIssuedAt: 'Issued on',

    receiptTitle: 'Receipt',
    receiptNoShort: 'RECEIPT NO.',
    receiptBannerText: 'RECEIPT NO.',
    receiptBannerEscPos: 'RECEIPT NO.',
    receiptNumberHeader: 'RECEIPT NUMBER',
    dateAndTime: 'Date & time',
    dateLabel: 'Date',
    warehousePickupHeading: 'WAREHOUSE PICKUP',
    productCol: 'Product',
    qtyCol: 'Qty',
    defaultFooter: 'Present this receipt at the warehouse',
    modelBFooter: 'Present this receipt at the warehouse',
    reprintNotice: 'COPY / REPRINT',
    voidedReceiptBanner: 'VOIDED RECEIPT',
    print58mm: 'Print 58 mm',
    printing: 'Printing...',
    sharePdf: 'Share PDF',
    savePdf: 'Save PDF',
    downloadPdf: 'Download PDF',
    shareReceiptPdf: 'Share Receipt PDF',
    bluetoothUnavailableShort: 'Web Bluetooth is not available in this browser (e.g., Safari/iOS). Share or save the receipt as a 58 mm PDF.',
    receiptSentToPrinter: 'sent to 58 mm printer.',
    receiptPdfGenerated: 'PDF receipt ready.',
    receiptPdfError: 'Error generating PDF receipt.',
    saleSavedReadyPrint: 'Sale Saved',
    stockUpdatedBeforePrint: 'Stock updated before printing',
    printTestTitle: 'TEST PRINT',
    printTestWidth: 'Width: 58 mm (32 columns)',
    printTestLeft: 'Left align',
    printTestRight: 'Right OK',
    printTestReady: 'Printer ready to use!',
    printTestSent: 'Test print sent to 58 mm thermal printer.',
    printTestError: 'Test print failed.',
    defaultStoreName: 'Central Warehouse',
    phoneLabel: 'Phone',

    settingsTitle: 'Settings',
    settingsSubtitle: 'Language, 58 mm thermal printer, offline data, and backups.',
    languageTitle: 'Language',
    languageDesc: 'Applied immediately across the entire interface and receipts (saved on device).',
    languageSaved: 'Language updated to English.',
    portuguese: 'Português',
    english: 'English',
    bluetoothPrinterTitle: '58 mm Thermal Printer (Bluetooth BLE)',
    bluetoothPrinterDesc: 'Prints warehouse pickup receipts with a large receipt number.',
    bluetoothNotSupported: 'Bluetooth not supported in this browser',
    bluetoothNotSupportedDesc: 'Safari (iPhone/iPad) does not support Web Bluetooth. Receipts can be shared or printed as 58 mm PDF.',
    printerConnected: 'Connected',
    printerDisconnected: 'No printer connected',
    lastUsedPrinter: 'Last used',
    disconnect: 'Disconnect',
    connectPrinter: 'Connect Bluetooth Printer',
    changePrinter: 'Switch Printer',
    testPrint: 'Test Print',
    communicating: 'Communicating...',
    printerConnectedToast: 'Printer connected.',
    printerErrorToast: 'Error connecting printer.',
    printerAutoCutLabel: 'Printer has auto-cutter',
    printerAutoCutDesc: 'Advances just enough to clear the blade before cutting. When off, no cut command is sent.',
    printerAutoCutSaved: 'Auto-cutter setting saved.',
    receiptSectionTitle: 'Receipt',
    receiptFontTitle: 'Receipt Font',
    receiptFontDesc: 'Choose from 9 offline font styles saved on device. Applies to screen, PDF, and Bluetooth thermal printing (ESC/POS raster).',
    receiptFontPreviewLabel: 'Receipt preview',
    receiptFontPendingSave: 'Preview active — tap Save to apply.',
    receiptFontSaveBtn: 'Save Preference',
    receiptFontSavedBadge: 'Preference saved on device',
    receiptFontSavedToast: 'Receipt font style saved.',
    receiptFontDefaultName: 'Default',
    receiptFontMonoName: 'Monospace',
    receiptFontSerifName: 'Serif',
    receiptFontCondensedName: 'Condensed',
    receiptFontHeavyName: 'Heavy Bold',
    receiptFontNunitoName: 'Nunito',
    receiptFontLoraName: 'Lora',
    receiptFontRobotoMonoName: 'Roboto Mono',
    receiptFontMerriweatherName: 'Serif (Merriweather)',
    receiptTemplateTitle: 'Receipt Template',
    receiptTemplateDesc: 'Choose from 4 layouts for 58 mm and PDF. Bluetooth thermal printing renders this exact look as an ESC/POS raster image.',
    receiptTemplateCafeName: 'Cafe',
    receiptTemplateCafeDesc: 'Centered, dashed dividers, qty + product and total units.',
    receiptTemplateLojaName: 'Store',
    receiptTemplateLojaDesc: 'Sans-serif, bold title, solid-line Items | Qty table.',
    receiptTemplateRestauranteName: 'Restaurant',
    receiptTemplateRestauranteDesc: 'Monospace, centered order, double dividers (====).',
    receiptTemplatePagamentoName: 'Payment',
    receiptTemplatePagamentoDesc: 'Monospace, *** title, aligned column blocks.',
    receiptFontSizeLabel: 'Font size',
    receiptFontSizeSmall: 'Small',
    receiptFontSizeNormal: 'Normal',
    receiptFontSizeLarge: 'Large',
    receiptTemplatePreviewLabel: 'Receipt preview',
    receiptTemplatePendingSave: 'Preview active — tap Save to apply.',
    receiptTemplateSaveBtn: 'Save Preference',
    receiptTemplateSavedBadge: 'Preference saved on device',
    receiptTemplateSavedToast: 'Receipt preferences saved.',
    defaultOperator: 'Counter',
    defaultRegister: 'Register 1',
    operatorInputLabel: 'Operator (on receipt)',
    registerInputLabel: 'Register / Counter (on receipt)',
    cafeClosedDivider: 'Receipt Issued',
    lojaReceiptTitle: 'Receipt',
    lojaItemsCol: 'Items',
    lojaQtyCol: 'Qty',
    registerLabel: 'Register',
    operatorLabel: 'Operator',
    operShortLabel: 'Oper',
    orderLabel: 'Order #',
    totalUnitsLabel: 'Total units',
    distinctItemsLabel: 'Distinct items',
    pagamentoTitle: 'PICKUP RECEIPT',
    pagamentoSummaryTitle: 'Summary detail',
    timeLabel: 'Time',
    statusLabel: 'Status',
    statusValidText: 'Valid',
    statusVoidedText: 'Voided',
    totalItemsLabel: (count) => `Total ${count} ${count === 1 ? 'item' : 'items'}`,
    backupTitle: 'Local Data & Backup (PDF)',
    backupStats: 'Offline IndexedDB',
    persistentStorageOn: 'Persistent storage protected',
    persistentStorageOff: 'Standard local storage',
    lastBackupLabel: 'Last PDF backup',
    noBackupYet: 'No PDF backup created yet.',
    requestPersistence: 'Request Persistence',
    persistenceActivated: 'Persistent storage enabled on this device.',
    persistenceStandard: 'The browser did not grant automatic persistence. Export PDF backups regularly.',
    persistenceUnsupported: 'This browser does not support storage.persist. Export PDF backups regularly.',
    exportBackupBtn: 'Export Full Backup (PDF)',
    importBackupBtn: 'Import Backup (PDF)',
    backupExported: 'PDF backup exported successfully.',
    backupExportError: 'Error exporting PDF backup.',
    confirmRestoreTitle: 'Confirm backup restore?',
    confirmRestoreDesc: 'Current data on this device will be replaced by the selected file.',
    confirmRestoreBtn: 'Replace & Restore',
    restoring: 'Restoring...',
    backupRestored: 'Backup restored successfully.',
    backupInvalidFile: 'The selected file is not valid.',
    backupRestoreError: 'Error restoring backup.',
    storeProfileTitle: 'Business & Receipt Details',
    storeProfileDesc: 'Displayed on the header and footer of 58 mm and PDF receipts.',
    storeNameLabel: 'Business Name',
    nuitLabel: 'Tax ID / NUIT',
    addressLabel: 'Address',
    phoneInputLabel: 'Phone',
    footerLabel: 'Receipt Footer Message',
    saveSettings: 'Save Settings',
    settingsSaved: 'Settings saved successfully.',
    settingsSaveError: 'Error saving settings.',
    compatibilityTitle: 'Device Compatibility',
    compatCamera: 'Camera (barcode scanner)',
    compatCameraFallback: 'Active fallback: manual entry / USB scanner',
    compatBluetooth: 'Web Bluetooth (58 mm thermal)',
    compatBluetoothFallback: 'Active fallback: 58 mm PDF receipt',
    compatShare: 'Native PDF sharing',
    compatShareFallback: 'Active fallback: direct PDF download',
    compatPersist: 'Persistent storage',
    compatPersistFallback: 'Use daily PDF backup',
    compatAvailable: 'Available',

    cameraUnavailable: 'Camera unavailable on this device or browser. Enter the barcode manually below.',
    cameraDenied: 'Camera permission denied. Enable it in settings or type the barcode below.',
    cameraStartError: 'Could not start the camera. You can still use manual entry or a USB scanner.',
    startingCamera: 'Starting camera...',
    manualFallbackLabel: 'Manual entry / USB scanner',
    manualCodePlaceholder: 'Type or scan barcode...',
    confirmBtn: 'Confirm',
    closeScanner: 'Close scanner',

    installApp: 'Install App',
    installIOS: 'Install on iOS',
    installIOSTitle: 'Install on iPhone / iPad',
    iosStep1: 'Tap the',
    iosStep2: 'Scroll down and choose',
    iosStep3: 'Tap',
    understood: 'Got it',
    shareWord: 'Share',
    homeScreenWord: 'Add to Home Screen',
    addWord: 'Add',

    auditInitialCreate: (stock) => `Initial registration (stock: ${stock})`,
    auditSaleDesc: (qty) => `Sold / pickup (${qty} pcs)`,
    auditStockEntryDesc: (qty) => `Stock entry (+${qty} pcs)`,
    auditVoidDesc: (receiptNumber, qty) => `Voided ${receiptNumber} (+${qty} pcs restored)`,
    auditGenericUpdate: 'Product details updated',
  },
};

export function extractReceiptSequence(receiptNumber: string, fallback?: number): number {
  if (typeof fallback === 'number' && Number.isFinite(fallback) && fallback > 0) {
    return fallback;
  }
  const match = receiptNumber.match(/(\d+)$/);
  if (match) {
    const parsed = Number.parseInt(match[1], 10);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return 0;
}

export function formatLargeReceiptNumber(receiptNumber: string, seq?: number): string {
  const num = extractReceiptSequence(receiptNumber, seq);
  if (num > 0) {
    return `#${String(num).padStart(4, '0')}`;
  }
  return receiptNumber;
}

export function formatReceiptNumberPadded(receiptNumber: string, seq?: number): string {
  const num = extractReceiptSequence(receiptNumber, seq);
  if (num > 0) {
    return String(num).padStart(6, '0');
  }
  return receiptNumber;
}

const DEFAULT_STORE_NAMES = new Set([
  'armazém central',
  'armazem central',
  'central warehouse',
]);

const DEFAULT_RECEIPT_FOOTERS = new Set([
  'apresente este recibo no armazém',
  'apresente este recibo no armazem',
  'apresente este recibo no armazém para conferência manual.',
  'apresente este recibo no armazem para conferencia manual.',
  'present this receipt at the warehouse',
  'present this receipt at the warehouse for manual verification.',
  'obrigado pela sua preferência!',
  'obrigado pela preferencia!',
]);

export function resolveWarehouseDisplayName(
  settings: WarehouseSettings,
  lang: Language,
): string {
  const t = translations[lang] || translations.pt;
  const raw = (settings.storeName || '').trim();
  if (!raw || DEFAULT_STORE_NAMES.has(raw.toLowerCase())) {
    return t.defaultStoreName;
  }
  return raw;
}

export function normalizeReceiptFont(value?: string): ReceiptFontStyle {
  if (
    value === 'default' ||
    value === 'mono' ||
    value === 'serif' ||
    value === 'condensed' ||
    value === 'heavy' ||
    value === 'nunito' ||
    value === 'lora' ||
    value === 'robotoMono' ||
    value === 'merriweather'
  ) {
    return value;
  }
  return 'default';
}

export function normalizeReceiptTemplate(value?: string): ReceiptTemplateId {
  if (
    value === 'cafe' ||
    value === 'loja' ||
    value === 'restaurante' ||
    value === 'pagamento'
  ) {
    return value;
  }
  return 'cafe';
}

export function normalizeReceiptFontSize(value?: string): ReceiptFontSize {
  if (value === 'small' || value === 'normal' || value === 'large') {
    return value;
  }
  return 'normal';
}

const DEFAULT_OPERATORS = new Set(['balcão', 'balcao', 'counter']);
const DEFAULT_REGISTERS = new Set(['caixa 1', 'register 1']);

export function resolveReceiptOperator(
  settings: WarehouseSettings,
  lang: Language,
): string {
  const t = translations[lang] || translations.pt;
  const raw = (settings.receiptOperator || '').trim();
  if (!raw || DEFAULT_OPERATORS.has(raw.toLowerCase())) {
    return t.defaultOperator;
  }
  return raw;
}

export function resolveReceiptRegister(
  settings: WarehouseSettings,
  lang: Language,
): string {
  const t = translations[lang] || translations.pt;
  const raw = (settings.receiptRegister || '').trim();
  if (!raw || DEFAULT_REGISTERS.has(raw.toLowerCase())) {
    return t.defaultRegister;
  }
  return raw;
}

export function resolveReceiptFooterText(
  settings: WarehouseSettings,
  lang: Language,
): string {
  const t = translations[lang] || translations.pt;
  const raw = (settings.receiptFooter || '').trim();
  if (!raw || DEFAULT_RECEIPT_FOOTERS.has(raw.toLowerCase())) {
    return t.modelBFooter;
  }
  return raw;
}
