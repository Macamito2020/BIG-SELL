import React from 'react';
import {
  formatReceiptNumberPadded,
  resolveReceiptFooterText,
  resolveWarehouseDisplayName,
  translations,
  type Language,
  type ReceiptFontStyle,
  type WarehouseSale,
  type WarehouseSettings,
} from '../types/warehouse';
import {formatDateShort, formatTimeShort} from '../utils/format';
import {getReceiptFontConfig} from '../services/receiptFonts';

interface ReceiptPreviewCardProps {
  sale: WarehouseSale;
  settings: WarehouseSettings;
  lang: Language;
  isNewSale?: boolean;
  fontStyle?: ReceiptFontStyle;
  onProductClick?: (productId: number) => void;
}

export const ReceiptPreviewCard: React.FC<ReceiptPreviewCardProps> = ({
  sale,
  settings,
  lang,
  isNewSale = true,
  fontStyle,
  onProductClick,
}) => {
  const t = translations[lang] || translations.pt;
  const activeFont = fontStyle ?? settings.receiptFont ?? 'default';
  const cfg = getReceiptFontConfig(activeFont);

  const receiptNum = formatReceiptNumberPadded(sale.receiptNumber, sale.sequenceNumber);
  const warehouseName = resolveWarehouseDisplayName(settings, lang);
  const footerText = resolveReceiptFooterText(settings, lang);
  const formattedDateTime = `${formatDateShort(sale.createdAt)} · ${formatTimeShort(sale.createdAt)}`;

  return (
    <div
      className="mx-auto max-w-[270px] rounded-md border border-slate-200 bg-white px-4 py-3 text-black shadow-sm"
      style={{fontFamily: cfg.cssFamily}}
    >
      {/* Warehouse */}
      <div className="text-center leading-tight">
        <div
          className="text-[14px] text-black tracking-[0.02em]"
          style={{fontWeight: cfg.brandWeight}}
        >
          {warehouseName}
        </div>
      </div>

      {sale.status === 'voided' ? (
        <div className="mt-2 border border-red-600 bg-red-50 px-2 py-1 text-center text-[11px] font-bold text-red-700">
          *** {t.voidedReceiptBanner} ***
          {sale.voidReason && (
            <div className="mt-0.5 font-normal text-red-600">
              {t.reasonLabel}: {sale.voidReason}
            </div>
          )}
        </div>
      ) : !isNewSale ? (
        <div className="mt-1.5 text-center text-[10px] font-bold tracking-wider text-slate-500">
          {t.reprintNotice}
        </div>
      ) : null}

      {/* Solid black banner */}
      <div
        className="mt-2.5 bg-black py-1.5 text-center text-[11px] tracking-[0.12em] text-white"
        style={{fontWeight: cfg.bannerWeight}}
      >
        {t.receiptBannerText}
      </div>

      {/* Huge receipt number */}
      <div
        className="py-2 text-center text-[40px] leading-none tracking-[0.06em] text-black tabular-nums"
        style={{fontWeight: cfg.numberWeight}}
      >
        {receiptNum}
      </div>

      {/* Date & time */}
      <div
        className="pb-2 text-center text-[10.5px] text-slate-600 tabular-nums"
        style={{fontWeight: cfg.subWeight}}
      >
        {formattedDateTime}
      </div>

      {/* Dashed divider */}
      <div className="border-t border-dashed border-black" />

      {/* Items: qty x name */}
      <ul
        className="space-y-1.5 py-2.5 text-[12px] leading-snug"
        style={{fontWeight: cfg.bodyWeight}}
      >
        {sale.items.map((item, idx) => (
          <li key={`${item.productId}-${idx}`} className="flex items-start gap-2">
            <span
              className="min-w-[2.4rem] shrink-0 text-black tabular-nums"
              style={{fontWeight: cfg.qtyWeight}}
            >
              {item.quantity}×
            </span>
            {onProductClick ? (
              <button
                type="button"
                onClick={() => onProductClick(item.productId)}
                className="min-w-0 flex-1 break-words text-left text-slate-900 hover:text-brand"
                style={{fontWeight: cfg.bodyWeight}}
              >
                {item.name}
              </button>
            ) : (
              <span className="min-w-0 flex-1 break-words text-slate-900">
                {item.name}
              </span>
            )}
          </li>
        ))}
      </ul>

      {/* Dashed divider */}
      <div className="border-t border-dashed border-black" />

      {/* Footer */}
      <div
        className="pt-2 text-center text-[10.5px] leading-tight text-slate-700"
        style={{fontWeight: cfg.subWeight}}
      >
        {footerText}
      </div>
    </div>
  );
};
