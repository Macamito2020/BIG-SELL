import React from 'react';
import {
  normalizeReceiptFont,
  normalizeReceiptFontSize,
  normalizeReceiptTemplate,
  translations,
  type Language,
  type ReceiptFontSize,
  type ReceiptFontStyle,
  type ReceiptTemplateId,
  type WarehouseSale,
  type WarehouseSettings,
} from '../types/warehouse';
import {
  buildReceiptViewData,
  getReceiptFontSizeScale,
} from '../services/receiptTemplates';
import {getReceiptFontConfig} from '../services/receiptFonts';

interface ReceiptPreviewCardProps {
  sale: WarehouseSale;
  settings: WarehouseSettings;
  lang: Language;
  isNewSale?: boolean;
  templateId?: ReceiptTemplateId;
  fontSize?: ReceiptFontSize;
  fontStyle?: ReceiptFontStyle;
  onProductClick?: (productId: number) => void;
}

export const ReceiptPreviewCard: React.FC<ReceiptPreviewCardProps> = ({
  sale,
  settings,
  lang,
  isNewSale = true,
  templateId,
  fontSize,
  fontStyle,
  onProductClick,
}) => {
  const t = translations[lang] || translations.pt;
  const activeTemplate = normalizeReceiptTemplate(templateId ?? settings.receiptTemplate);
  const activeSize = normalizeReceiptFontSize(fontSize ?? settings.receiptFontSize);
  const activeFont = normalizeReceiptFont(fontStyle ?? settings.receiptFont);
  const fontCfg = getReceiptFontConfig(activeFont);
  const meta = {
    cssFamily: fontCfg.cssFamily,
    boldWeight: fontCfg.brandWeight,
    mediumWeight: fontCfg.bodyWeight,
    regularWeight: fontCfg.subWeight,
  };
  const scale = getReceiptFontSizeScale(activeSize) * fontCfg.baseScale;
  const data = buildReceiptViewData(sale, settings, lang, !isNewSale);

  const fz = (px: number) => `${(px * scale).toFixed(2)}px`;

  const renderStatusBlock = (compact = false) => {
    if (data.isVoided) {
      return (
        <div
          className={`${compact ? 'my-1.5' : 'my-2'} border border-red-600 bg-red-50 px-2 py-1 text-center font-bold text-red-700`}
          style={{fontSize: fz(10.5)}}
        >
          *** {t.voidedReceiptBanner} ***
          {data.voidReason && (
            <div className="mt-0.5 font-normal text-red-600">
              {t.reasonLabel}: {data.voidReason}
            </div>
          )}
        </div>
      );
    }
    if (data.isReprint) {
      return (
        <div
          className={`${compact ? 'my-1' : 'my-1.5'} text-center font-bold tracking-wider text-slate-700`}
          style={{fontSize: fz(10)}}
        >
          {t.reprintNotice}
        </div>
      );
    }
    return null;
  };

  const renderItemName = (
    name: string,
    productId: number,
    className: string,
    fontWeight?: number,
  ) => {
    if (onProductClick) {
      return (
        <button
          type="button"
          onClick={() => onProductClick(productId)}
          className={`min-w-0 flex-1 break-words text-left hover:text-brand ${className}`}
          style={fontWeight ? {fontWeight} : undefined}
        >
          {name}
        </button>
      );
    }
    return (
      <span
        className={`min-w-0 flex-1 break-words ${className}`}
        style={fontWeight ? {fontWeight} : undefined}
      >
        {name}
      </span>
    );
  };

  // 1. CAFÉ — centered header, dashed dividers, qty + product list, total units, final message
  if (activeTemplate === 'cafe') {
    return (
      <div
        className="mx-auto max-w-[300px] rounded-md border border-slate-200 bg-white px-3.5 py-3 text-black shadow-sm"
        style={{fontFamily: meta.cssFamily}}
      >
        <div className="text-center leading-tight">
          <div style={{fontSize: fz(17.5), fontWeight: meta.boldWeight}}>
            {data.warehouseName}
          </div>
          {data.address && (
            <div className="mt-0.5 text-slate-800" style={{fontSize: fz(12.5)}}>
              {data.address}
            </div>
          )}
          {data.phone && (
            <div className="text-slate-800 tabular-nums" style={{fontSize: fz(12.5)}}>
              {t.phoneLabel}: {data.phone}
            </div>
          )}
        </div>

        <div
          className="mt-2 flex items-center justify-between gap-2 text-slate-900"
          style={{fontSize: fz(12)}}
        >
          <span className="truncate">{data.operator}</span>
          <span className="shrink-0 tabular-nums">{data.register}</span>
        </div>

        <div className="my-1.5 border-t border-dashed border-black" />

        <div className="text-center leading-tight">
          <div
            className="tabular-nums text-black"
            style={{fontSize: fz(14), fontWeight: meta.boldWeight}}
          >
            {t.receiptNoShort} {data.receiptNum}
          </div>
          <div
            className="mt-0.5 tabular-nums text-slate-800"
            style={{fontSize: fz(12.5)}}
          >
            {data.dateTimeStr}
          </div>
        </div>

        {renderStatusBlock(true)}

        <div className="my-1.5 border-t border-dashed border-black" />

        <ul className="space-y-1 py-1 leading-snug" style={{fontSize: fz(14)}}>
          {sale.items.map((item, idx) => (
            <li key={`${item.productId}-${idx}`} className="flex items-start gap-2">
              <span
                className="min-w-[2rem] shrink-0 text-right tabular-nums text-black"
                style={{fontWeight: meta.boldWeight}}
              >
                {item.quantity}
              </span>
              {renderItemName(item.name, item.productId, 'text-slate-900', meta.regularWeight)}
            </li>
          ))}
        </ul>

        <div
          className="mt-1.5 flex items-center justify-between border-t border-dotted border-slate-400 pt-1.5 text-black tabular-nums"
          style={{fontSize: fz(14), fontWeight: meta.boldWeight}}
        >
          <span>{t.totalUnitsLabel}</span>
          <span>{data.totalUnits}</span>
        </div>

        <div className="my-2 flex items-center gap-1.5 text-slate-800" style={{fontSize: fz(11.5)}}>
          <span className="flex-1 border-t border-dashed border-black" />
          <span className="shrink-0">{t.cafeClosedDivider}</span>
          <span className="flex-1 border-t border-dashed border-black" />
        </div>

        <div
          className="text-center leading-snug text-slate-800"
          style={{fontSize: fz(12.5)}}
        >
          {data.footerText}
        </div>
      </div>
    );
  }

  // 2. LOJA — sans-serif, bold name & title, number/register/operator, solid-line Items | Qty table
  if (activeTemplate === 'loja') {
    return (
      <div
        className="mx-auto max-w-[300px] rounded-md border border-slate-200 bg-white px-3.5 py-3 text-black shadow-sm"
        style={{fontFamily: meta.cssFamily}}
      >
        <div className="text-center leading-tight">
          <div style={{fontSize: fz(15.5), fontWeight: meta.boldWeight}}>
            {data.warehouseName}
          </div>
          {data.address && (
            <div className="mt-0.5 text-slate-700" style={{fontSize: fz(11)}}>
              {data.address}
            </div>
          )}
          {data.phone && (
            <div className="text-slate-700 tabular-nums" style={{fontSize: fz(11)}}>
              {data.phone}
            </div>
          )}
          <div
            className="mt-2 text-black"
            style={{fontSize: fz(14), fontWeight: meta.boldWeight}}
          >
            {t.lojaReceiptTitle}
          </div>
          <div className="mt-0.5 tabular-nums text-slate-700" style={{fontSize: fz(11)}}>
            {data.dateTimeStr}
          </div>
        </div>

        {renderStatusBlock()}

        <div
          className="mt-2.5 space-y-0.5 text-slate-900"
          style={{fontSize: fz(11.5)}}
        >
          <div className="tabular-nums">
            {t.receiptNoShort}: {data.receiptNum}
          </div>
          <div>
            {t.registerLabel}: {data.register}
          </div>
          <div>
            {t.operatorLabel}: {data.operator}
          </div>
        </div>

        {/* Table Header */}
        <div
          className="mt-2.5 flex items-center justify-between border-b border-black pb-1 text-black"
          style={{fontSize: fz(11.5), fontWeight: meta.boldWeight}}
        >
          <span>{t.lojaItemsCol}</span>
          <span>{t.lojaQtyCol}</span>
        </div>

        {/* Table Body */}
        <ul className="space-y-1.5 py-2 leading-snug" style={{fontSize: fz(11.5)}}>
          {sale.items.map((item, idx) => (
            <li key={`${item.productId}-${idx}`} className="flex items-start justify-between gap-2">
              {renderItemName(item.name, item.productId, 'text-slate-900', meta.mediumWeight)}
              <span
                className="shrink-0 text-right tabular-nums text-black"
                style={{fontWeight: meta.boldWeight}}
              >
                {item.quantity}
              </span>
            </li>
          ))}
        </ul>

        {/* Table Bottom Solid Line + Summary */}
        <div
          className="flex items-center justify-between border-t border-black pt-1.5 text-black tabular-nums"
          style={{fontSize: fz(12), fontWeight: meta.boldWeight}}
        >
          <span>{t.totalUnitsLabel}</span>
          <span>{data.totalUnits}</span>
        </div>

        <div className="mt-2 border-t border-slate-900 pt-2 text-center leading-snug text-slate-800" style={{fontSize: fz(11)}}>
          {data.footerText}
        </div>
      </div>
    );
  }

  // 3. RESTAURANTE — monospace, centered order number, double dividers (====), moderate total units
  if (activeTemplate === 'restaurante') {
    return (
      <div
        className="mx-auto max-w-[300px] rounded-md border border-slate-200 bg-white px-3 py-3 text-black shadow-sm"
        style={{fontFamily: meta.cssFamily}}
      >
        <div className="text-center leading-tight">
          <div style={{fontSize: fz(13.5), fontWeight: meta.boldWeight}}>
            {data.warehouseName}
          </div>
          {data.address && (
            <div className="mt-0.5 text-slate-800" style={{fontSize: fz(10.5)}}>
              {data.address}
            </div>
          )}
          {data.phone && (
            <div className="text-slate-800 tabular-nums" style={{fontSize: fz(10.5)}}>
              {t.phoneLabel}: {data.phone}
            </div>
          )}
        </div>

        <div
          className="my-2 text-center tabular-nums text-black"
          style={{fontSize: fz(13.5), fontWeight: meta.boldWeight}}
        >
          {t.orderLabel} {data.receiptNum}
        </div>

        {renderStatusBlock(true)}

        <div className="space-y-0.5 text-slate-900" style={{fontSize: fz(10.5)}}>
          <div className="tabular-nums">
            {t.dateAndTime}: {data.dateStr} {data.timeStr}
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="truncate">
              {t.operatorLabel}: {data.operator}
            </span>
            <span className="shrink-0 tabular-nums">{data.register}</span>
          </div>
        </div>

        <div className="my-1.5 border-y-[1.5px] border-double border-black py-[1px] text-[0px] leading-none" />

        <ul className="space-y-1 py-1 leading-snug" style={{fontSize: fz(11.5)}}>
          {sale.items.map((item, idx) => (
            <li key={`${item.productId}-${idx}`} className="flex items-start justify-between gap-2">
              {renderItemName(item.name, item.productId, 'text-slate-900', meta.regularWeight)}
              <span
                className="shrink-0 text-right tabular-nums text-black"
                style={{fontWeight: meta.boldWeight}}
              >
                {item.quantity}x
              </span>
            </li>
          ))}
        </ul>

        <div className="my-1.5 border-t border-dashed border-black" />

        <div className="text-slate-900 tabular-nums" style={{fontSize: fz(11)}}>
          {t.totalItemsLabel(data.itemCount)}
        </div>

        <div className="my-1.5 border-y-[1.5px] border-double border-black py-[1px] text-[0px] leading-none" />

        <div
          className="flex items-center justify-between py-0.5 text-black tabular-nums"
          style={{fontSize: fz(13.5), fontWeight: meta.boldWeight}}
        >
          <span>{t.totalUnitsLabel}</span>
          <span>{data.totalUnits}</span>
        </div>

        <div
          className="mt-2 text-center leading-snug text-slate-800"
          style={{fontSize: fz(10.5)}}
        >
          {data.footerText}
        </div>
      </div>
    );
  }

  // 4. PAGAMENTO — monospace, title between ***, operator/date/number top, aligned column blocks, final message
  const statusText = data.isVoided ? t.statusVoidedText : t.statusValidText;
  return (
    <div
      className="mx-auto max-w-[300px] rounded-md border border-slate-200 bg-white px-3 py-3 text-black shadow-sm"
      style={{fontFamily: meta.cssFamily}}
    >
      <div className="text-center leading-tight">
        <div style={{fontSize: fz(12.5), fontWeight: meta.boldWeight}}>
          {data.warehouseName.toUpperCase()}
        </div>
        <div
          className="mt-0.5 text-black"
          style={{fontSize: fz(10.5), fontWeight: meta.boldWeight}}
        >
          *** {t.pagamentoTitle} ***
        </div>
      </div>

      {renderStatusBlock(true)}

      {/* Top metadata columns */}
      <div
        className="mt-2 space-y-0.5 tabular-nums text-slate-900"
        style={{fontSize: fz(10.5)}}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="truncate">
            {t.operShortLabel}: {data.operator}
          </span>
          <span className="shrink-0">{data.register}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span>
            {t.dateLabel}: {data.dateStr}
          </span>
          <span className="shrink-0 font-bold">Nº: {data.receiptNum}</span>
        </div>
      </div>

      {/* Block 1: Aligned item columns */}
      <div className="mt-2.5" style={{fontSize: fz(10.5)}}>
        <div
          className="grid grid-cols-[2rem_minmax(0,1fr)_2.5rem] gap-1 border-b border-dotted border-black pb-0.5 text-black"
          style={{fontWeight: meta.boldWeight}}
        >
          <span>#</span>
          <span>{t.productCol}</span>
          <span className="text-right">{t.lojaQtyCol}</span>
        </div>
        <ul className="space-y-1 py-1.5 leading-snug">
          {sale.items.map((item, idx) => (
            <li
              key={`${item.productId}-${idx}`}
              className="grid grid-cols-[2rem_minmax(0,1fr)_2.5rem] items-start gap-1"
            >
              <span className="tabular-nums text-slate-700">
                {String(idx + 1).padStart(2, '0')}
              </span>
              {renderItemName(item.name, item.productId, 'text-slate-900', meta.regularWeight)}
              <span
                className="text-right tabular-nums text-black"
                style={{fontWeight: meta.boldWeight}}
              >
                {item.quantity}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {/* Block 2: Summary detail aligned columns */}
      <div
        className="mt-1.5 space-y-0.5 border-t border-dotted border-black pt-1.5 tabular-nums text-slate-900"
        style={{fontSize: fz(10.5)}}
      >
        <div style={{fontWeight: meta.boldWeight}}>{t.pagamentoSummaryTitle}</div>
        <div className="flex items-center justify-between gap-2">
          <span>{t.distinctItemsLabel}</span>
          <span>{data.itemCount}</span>
        </div>
        <div
          className="flex items-center justify-between gap-2 text-black"
          style={{fontWeight: meta.boldWeight}}
        >
          <span>{t.totalUnitsLabel}</span>
          <span>{data.totalUnits}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span>{t.statusLabel}</span>
          <span>{statusText}</span>
        </div>
      </div>

      {/* Bottom date/time row */}
      <div
        className="mt-2 flex items-center justify-between gap-2 tabular-nums text-slate-800"
        style={{fontSize: fz(10.5)}}
      >
        <span>
          {t.dateLabel}: {data.dateStr}
        </span>
        <span>
          {t.timeLabel}: {data.timeStr}
        </span>
      </div>

      <div
        className="mt-2 text-center leading-snug text-slate-800"
        style={{fontSize: fz(10.5)}}
      >
        {data.footerText}
      </div>
    </div>
  );
};
