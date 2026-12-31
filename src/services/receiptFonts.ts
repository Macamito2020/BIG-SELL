import {
  normalizeReceiptFont,
  translations,
  type Language,
  type ReceiptFontStyle,
} from '../types/warehouse';

export interface ReceiptFontConfig {
  id: ReceiptFontStyle;
  cssFamily: string;
  canvasFamily: string;
  brandWeight: number;
  subWeight: number;
  bannerWeight: number;
  numberWeight: number;
  bodyWeight: number;
  qtyWeight: number;
  pdfFont: 'helvetica' | 'courier' | 'times';
  baseScale: number;
}

export const RECEIPT_FONT_MAP: Record<ReceiptFontStyle, ReceiptFontConfig> = {
  default: {
    id: 'default',
    cssFamily: '"Manrope", system-ui, -apple-system, "Segoe UI", sans-serif',
    canvasFamily: '"Manrope", system-ui, sans-serif',
    brandWeight: 800,
    subWeight: 500,
    bannerWeight: 700,
    numberWeight: 800,
    bodyWeight: 600,
    qtyWeight: 800,
    pdfFont: 'helvetica',
    baseScale: 1,
  },
  mono: {
    id: 'mono',
    cssFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    canvasFamily: '"JetBrains Mono", monospace',
    brandWeight: 700,
    subWeight: 400,
    bannerWeight: 700,
    numberWeight: 700,
    bodyWeight: 400,
    qtyWeight: 700,
    pdfFont: 'courier',
    baseScale: 0.94,
  },
  serif: {
    id: 'serif',
    cssFamily: '"PT Serif", Georgia, "Times New Roman", serif',
    canvasFamily: '"PT Serif", Georgia, serif',
    brandWeight: 700,
    subWeight: 400,
    bannerWeight: 700,
    numberWeight: 700,
    bodyWeight: 400,
    qtyWeight: 700,
    pdfFont: 'times',
    baseScale: 1,
  },
  condensed: {
    id: 'condensed',
    cssFamily: '"Barlow Condensed", "Arial Narrow", system-ui, sans-serif',
    canvasFamily: '"Barlow Condensed", sans-serif',
    brandWeight: 700,
    subWeight: 400,
    bannerWeight: 700,
    numberWeight: 700,
    bodyWeight: 600,
    qtyWeight: 700,
    pdfFont: 'helvetica',
    baseScale: 1.12,
  },
  heavy: {
    id: 'heavy',
    cssFamily: '"Montserrat", system-ui, -apple-system, sans-serif',
    canvasFamily: '"Montserrat", sans-serif',
    brandWeight: 900,
    subWeight: 700,
    bannerWeight: 900,
    numberWeight: 900,
    bodyWeight: 700,
    qtyWeight: 900,
    pdfFont: 'helvetica',
    baseScale: 0.98,
  },
  nunito: {
    id: 'nunito',
    cssFamily: '"Nunito", system-ui, -apple-system, sans-serif',
    canvasFamily: '"Nunito", sans-serif',
    brandWeight: 700,
    subWeight: 400,
    bannerWeight: 700,
    numberWeight: 700,
    bodyWeight: 600,
    qtyWeight: 700,
    pdfFont: 'helvetica',
    baseScale: 1.03,
  },
  lora: {
    id: 'lora',
    cssFamily: '"Lora", Georgia, "Times New Roman", serif',
    canvasFamily: '"Lora", Georgia, serif',
    brandWeight: 700,
    subWeight: 400,
    bannerWeight: 700,
    numberWeight: 700,
    bodyWeight: 400,
    qtyWeight: 700,
    pdfFont: 'times',
    baseScale: 1.0,
  },
  robotoMono: {
    id: 'robotoMono',
    cssFamily: '"Roboto Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    canvasFamily: '"Roboto Mono", monospace',
    brandWeight: 700,
    subWeight: 400,
    bannerWeight: 700,
    numberWeight: 700,
    bodyWeight: 400,
    qtyWeight: 700,
    pdfFont: 'courier',
    baseScale: 0.92,
  },
  merriweather: {
    id: 'merriweather',
    cssFamily: '"Merriweather", Georgia, "Times New Roman", serif',
    canvasFamily: '"Merriweather", Georgia, serif',
    brandWeight: 700,
    subWeight: 400,
    bannerWeight: 700,
    numberWeight: 700,
    bodyWeight: 400,
    qtyWeight: 700,
    pdfFont: 'times',
    baseScale: 0.93,
  },
};

export const RECEIPT_FONT_ORDER: ReceiptFontStyle[] = [
  'default',
  'mono',
  'serif',
  'condensed',
  'heavy',
  'nunito',
  'lora',
  'robotoMono',
  'merriweather',
];

export function getReceiptFontLabel(style: ReceiptFontStyle, lang: Language): string {
  const t = translations[lang] || translations.pt;
  switch (style) {
    case 'mono':
      return t.receiptFontMonoName;
    case 'serif':
      return t.receiptFontSerifName;
    case 'condensed':
      return t.receiptFontCondensedName;
    case 'heavy':
      return t.receiptFontHeavyName;
    case 'nunito':
      return t.receiptFontNunitoName;
    case 'lora':
      return t.receiptFontLoraName;
    case 'robotoMono':
      return t.receiptFontRobotoMonoName;
    case 'merriweather':
      return t.receiptFontMerriweatherName;
    case 'default':
    default:
      return t.receiptFontDefaultName;
  }
}

export function getReceiptFontConfig(style?: string): ReceiptFontConfig {
  return RECEIPT_FONT_MAP[normalizeReceiptFont(style)];
}

export async function ensureReceiptFontLoaded(style?: ReceiptFontStyle): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  const cfg = getReceiptFontConfig(style);
  const weights = Array.from(
    new Set([cfg.subWeight, cfg.bodyWeight, cfg.brandWeight, cfg.numberWeight]),
  );

  try {
    await Promise.race([
      Promise.all([
        document.fonts.ready,
        ...weights.map((w) =>
          document.fonts.load(`${w} 24px ${cfg.canvasFamily}`, 'Armazém Recibo Nº 000128 çãéõ'),
        ),
      ]),
      new Promise((resolve) => setTimeout(resolve, 600)),
    ]);
  } catch {
    // Ignore if font loading API rejects in restricted WebViews
  }
}
