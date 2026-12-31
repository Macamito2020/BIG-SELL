import {
  formatReceiptNumberPadded,
  normalizeReceiptFontSize,
  normalizeReceiptTemplate,
  resolveReceiptFooterText,
  resolveReceiptOperator,
  resolveReceiptRegister,
  resolveWarehouseDisplayName,
  translations,
  type Language,
  type ReceiptFontSize,
  type ReceiptTemplateId,
  type WarehouseSale,
  type WarehouseSettings,
} from '../types/warehouse';
import {formatDateShort, formatTimeShort} from '../utils/format';

export interface ReceiptTemplateMeta {
  id: ReceiptTemplateId;
  cssFamily: string;
  canvasFamily: string;
  pdfFont: 'helvetica' | 'courier' | 'times';
  boldWeight: number;
  mediumWeight: number;
  regularWeight: number;
  baseScale: number;
}

export const RECEIPT_TEMPLATE_ORDER: ReceiptTemplateId[] = [
  'cafe',
  'loja',
  'restaurante',
  'pagamento',
];

export const RECEIPT_FONT_SIZE_ORDER: ReceiptFontSize[] = [
  'small',
  'normal',
  'large',
];

export const RECEIPT_TEMPLATE_MAP: Record<ReceiptTemplateId, ReceiptTemplateMeta> = {
  cafe: {
    id: 'cafe',
    cssFamily: '"Barlow Condensed", "Manrope", "Arial Narrow", sans-serif',
    canvasFamily: '"Barlow Condensed", "Manrope", sans-serif',
    pdfFont: 'helvetica',
    boldWeight: 700,
    mediumWeight: 600,
    regularWeight: 400,
    baseScale: 1.18,
  },
  loja: {
    id: 'loja',
    cssFamily: '"Manrope", system-ui, -apple-system, "Segoe UI", sans-serif',
    canvasFamily: '"Manrope", system-ui, sans-serif',
    pdfFont: 'helvetica',
    boldWeight: 800,
    mediumWeight: 600,
    regularWeight: 400,
    baseScale: 1.06,
  },
  restaurante: {
    id: 'restaurante',
    cssFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    canvasFamily: '"JetBrains Mono", monospace',
    pdfFont: 'courier',
    boldWeight: 700,
    mediumWeight: 700,
    regularWeight: 400,
    baseScale: 0.98,
  },
  pagamento: {
    id: 'pagamento',
    cssFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    canvasFamily: '"JetBrains Mono", monospace',
    pdfFont: 'courier',
    boldWeight: 700,
    mediumWeight: 400,
    regularWeight: 400,
    baseScale: 0.96,
  },
};

export const FONT_SIZE_MULTIPLIER: Record<ReceiptFontSize, number> = {
  small: 1.06,
  normal: 1.28,
  large: 1.44,
};

export function getReceiptTemplateMeta(template?: string): ReceiptTemplateMeta {
  return RECEIPT_TEMPLATE_MAP[normalizeReceiptTemplate(template)];
}

export function getReceiptFontSizeScale(size?: string): number {
  return FONT_SIZE_MULTIPLIER[normalizeReceiptFontSize(size)];
}

export function getReceiptTemplateLabel(
  template: ReceiptTemplateId,
  lang: Language,
): string {
  const t = translations[lang] || translations.pt;
  switch (template) {
    case 'loja':
      return t.receiptTemplateLojaName;
    case 'restaurante':
      return t.receiptTemplateRestauranteName;
    case 'pagamento':
      return t.receiptTemplatePagamentoName;
    case 'cafe':
    default:
      return t.receiptTemplateCafeName;
  }
}

export function getReceiptTemplateDescription(
  template: ReceiptTemplateId,
  lang: Language,
): string {
  const t = translations[lang] || translations.pt;
  switch (template) {
    case 'loja':
      return t.receiptTemplateLojaDesc;
    case 'restaurante':
      return t.receiptTemplateRestauranteDesc;
    case 'pagamento':
      return t.receiptTemplatePagamentoDesc;
    case 'cafe':
    default:
      return t.receiptTemplateCafeDesc;
  }
}

export function getReceiptFontSizeLabel(
  size: ReceiptFontSize,
  lang: Language,
): string {
  const t = translations[lang] || translations.pt;
  switch (size) {
    case 'small':
      return t.receiptFontSizeSmall;
    case 'large':
      return t.receiptFontSizeLarge;
    case 'normal':
    default:
      return t.receiptFontSizeNormal;
  }
}

export interface ReceiptViewData {
  receiptNum: string;
  warehouseName: string;
  address: string;
  phone: string;
  nuit: string;
  operator: string;
  register: string;
  dateStr: string;
  timeStr: string;
  dateTimeStr: string;
  totalUnits: number;
  itemCount: number;
  footerText: string;
  isVoided: boolean;
  isReprint: boolean;
  voidReason?: string;
}

export function buildReceiptViewData(
  sale: WarehouseSale,
  settings: WarehouseSettings,
  lang: Language,
  isReprint: boolean,
): ReceiptViewData {
  const totalUnits = sale.items.reduce((sum, item) => sum + item.quantity, 0);
  const dateStr = formatDateShort(sale.createdAt);
  const timeStr = formatTimeShort(sale.createdAt);
  const isVoided = sale.status === 'voided';
  return {
    receiptNum: formatReceiptNumberPadded(sale.receiptNumber, sale.sequenceNumber),
    warehouseName: resolveWarehouseDisplayName(settings, lang),
    address: (settings.address || '').trim(),
    phone: (settings.phone || '').trim(),
    nuit: (settings.nuit || '').trim(),
    operator: resolveReceiptOperator(settings, lang),
    register: resolveReceiptRegister(settings, lang),
    dateStr,
    timeStr,
    dateTimeStr: `${dateStr} · ${timeStr}`,
    totalUnits,
    itemCount: sale.items.length,
    footerText: resolveReceiptFooterText(settings, lang),
    isVoided,
    isReprint: isReprint && !isVoided,
    voidReason: sale.voidReason,
  };
}

export async function ensureTemplateFontsLoaded(
  template?: ReceiptTemplateId,
): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  const meta = getReceiptTemplateMeta(template);
  const weights = Array.from(
    new Set([meta.regularWeight, meta.mediumWeight, meta.boldWeight]),
  );

  try {
    await Promise.race([
      Promise.all([
        document.fonts.ready,
        ...weights.map((w) =>
          document.fonts.load(`${w} 20px ${meta.canvasFamily}`, 'Armazém Recibo 000128'),
        ),
      ]),
      new Promise((resolve) => setTimeout(resolve, 600)),
    ]);
  } catch {
    // Ignore if font loading API rejects in restricted WebViews
  }
}
