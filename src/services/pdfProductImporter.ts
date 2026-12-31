import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import type {Language} from '../types/warehouse';

// Configure offline bundled worker (no CDN)
if (pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
}

export type PdfImportErrorCode =
  | 'NO_TEXT_SCANNED'
  | 'PASSWORD_PROTECTED'
  | 'INVALID_PDF'
  | 'NO_PRODUCTS_FOUND';

export class PdfProductImportError extends Error {
  readonly code: PdfImportErrorCode;
  constructor(code: PdfImportErrorCode, message?: string) {
    super(message || code);
    this.name = 'PdfProductImportError';
    this.code = code;
  }
}

export interface ParsedPdfProduct {
  id: string;
  name: string;
  category: string;
  stock: number;
  minStock: number;
  selected: boolean;
  isInFileDuplicate: boolean;
}

interface RawToken {
  str: string;
  x: number;
  endX: number;
  y: number;
  height: number;
}

interface MergedCell {
  text: string;
  x: number;
  endX: number;
  centerX: number;
  height: number;
}

interface PdfRow {
  y: number;
  maxHeight: number;
  cells: MergedCell[];
  fullText: string;
}

type ColumnRole = 'index' | 'name' | 'price' | 'stock' | 'minStock' | 'maxStock';

interface TableColumnSpec {
  role: ColumnRole;
  minX: number;
  maxX: number;
  centerX: number;
}

interface HeaderDetectionResult {
  columns: TableColumnSpec[];
  consumedNextRow: boolean;
  categoryFromHeader: string | null;
}

// Required fallback regex: group 1 = row number (ignore), group 2 = name, group 3 = stock actual, group 4 = stock mínimo
const ROW_4COL_RE = /^\s*(\d+)\s+(.+?)\s+(\d+)\s+(\d+)\s*$/;

// Single-line merged header regex where 2nd column is the category name (e.g. "N.º Higiene e bebé Stock actual Stock mínimo")
const MERGED_HEADER_RE =
  /^\s*(?:n[.\s]*[ºª°o]?\.?|no\.?|nr\.?|#)\s+(.+?)\s+(?:stock\s*(?:actual|atual)|stock|qtd|qty|quantidade)\s+(?:stock\s*(?:m[ií]nimo|min)|m[ií]nimo|min)(?:\s+(?:stock\s*(?:m[aá]ximo|max)|m[aá]ximo|max))?\s*$/i;

function normalizeHeaderToken(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[ºª°#.:/\\()[\]-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isGenericProductColumnLabel(raw: string): boolean {
  const norm = normalizeHeaderToken(raw);
  return (
    /^(produto|produtos|product|products|artigo|artigos|item|items|nome|name|descricao|description|designacao|material|mercadoria|desc)$/.test(
      norm,
    ) ||
    norm === 'nome do produto' ||
    norm === 'descricao do produto'
  );
}

function classifyHeaderText(raw: string): ColumnRole | null {
  const norm = normalizeHeaderToken(raw);
  if (!norm) return null;

  // Row number / index (ignored): N°, Nº, N.º, No., Nr., #, ID, Cód.
  if (
    /^(n|no|nr|num|numero|ord|ordem|id|cod|codigo|item\s*n)$/.test(norm) ||
    raw.trim() === '#' ||
    /^n[.\s]*[ºª°o]\.?$/i.test(raw.trim())
  ) {
    return 'index';
  }

  // Generic product column name
  if (isGenericProductColumnLabel(raw)) {
    return 'name';
  }

  // Price (ignored)
  if (
    /^(preco|precos|price|prices|valor|pvp|custo|cost|mt|mzn|unitario|preco\s*unit|p\s*unit|preco\s*unitario|unit\s*price|preco\s*venda|price\s*mt)$/.test(
      norm,
    ) ||
    norm.startsWith('preco ') ||
    norm.startsWith('price ') ||
    norm.startsWith('valor ')
  ) {
    return 'price';
  }

  // Check MIN stock BEFORE generic stock ("Stock mínimo", "Stock min", "Mínimo")
  if (
    /\b(minimo|minima|minimum)\b/.test(norm) ||
    /^(min|stock\s*min|min\s*stock|estoque\s*min|qtd\s*min|qt\s*min|qty\s*min|alerta|ponto\s*de\s*encomenda|reorder)$/.test(
      norm,
    ) ||
    /\bstock\s+min\b/.test(norm) ||
    /\bmin\s+stock\b/.test(norm)
  ) {
    return 'minStock';
  }

  // Check MAX stock BEFORE generic stock ("Stock máximo", "Stock max", "Máximo") — IGNORED
  if (
    /\b(maximo|maxima|maximum)\b/.test(norm) ||
    /^(max|stock\s*max|max\s*stock|estoque\s*max|qtd\s*max|qt\s*max|qty\s*max)$/.test(norm) ||
    /\bstock\s+max\b/.test(norm) ||
    /\bmax\s+stock\b/.test(norm)
  ) {
    return 'maxStock';
  }

  // Current / generic stock ("Stock actual", "Stock atual", "Stock", "Qtd", etc.)
  if (
    /^(stock|estoque|qtd|qt|qty|quant|quantidade|quantity|existencia|existencias|saldo|unidades|units|un|disponivel|disp|atual|actual|current|stock\s*atual|stock\s*actual|stock\s*inicial|current\s*stock)$/.test(
      norm,
    ) ||
    norm.startsWith('stock ') ||
    norm.startsWith('estoque ') ||
    norm.startsWith('qtd ') ||
    norm.startsWith('quant ') ||
    norm.startsWith('current ')
  ) {
    return 'stock';
  }

  return null;
}

function isHeaderContinuationToken(raw: string): boolean {
  const norm = normalizeHeaderToken(raw);
  return /^(actual|atual|current|min|minimo|minima|minimum|max|maximo|maxima|maximum|unit|unitario|venda|inicial|disp|disponivel)$/.test(
    norm,
  );
}

function isPageNoiseLine(text: string): boolean {
  const clean = text.trim();
  if (!clean) return true;
  if (/^[-=_*•·\s]{2,}$/.test(clean)) return true;
  if (/^(p[aá]gina|page)\s*\d+(\s*(de|of|\/)\s*\d+)?$/i.test(clean)) return true;
  if (/^\d+\s*\/\s*\d+$/.test(clean)) return true;
  if (/^(emitido|gerado|impresso|data|date|printed|generated)\s*:/i.test(clean)) return true;
  if (/^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}(\s+\d{1,2}:\d{2})?$/.test(clean)) return true;
  if (/^https?:\/\//i.test(clean)) return true;
  if (/^(\+?\d[\d\s()-]{7,})$/.test(clean)) return true;
  return false;
}

function isSummaryOrFooterRow(text: string): boolean {
  const norm = normalizeHeaderToken(text);
  if (!norm) return true;
  return /^(total|subtotal|sub total|total geral|total de itens|total de produtos|total de artigos|total stock|grand total|observacoes|observacao|nota|notas|notes|assinatura|signature|fim|total unidade|total unidades|legenda|resumo)\b/.test(
    norm,
  );
}

function isLikelyPriceText(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (/\b(mt|mzn|usd|eur|zar|aoa|r\$|\$|€|£)\b/i.test(trimmed)) return true;
  if (/^\d{1,3}([.\s]\d{3})*,\d{2}$/.test(trimmed)) return true;
  if (/^\d+\.\d{2}$/.test(trimmed)) return true;
  return false;
}

function parseStockValue(text: string): number {
  const trimmed = text.trim();
  if (!trimmed || trimmed === '-' || trimmed === '—' || trimmed === '–' || trimmed === 'n/a') {
    return 0;
  }
  if (isLikelyPriceText(trimmed)) {
    return 0;
  }
  const cleaned = trimmed
    .replace(/\b(un|und|unid|unidades?|pcs?|cx|kg|l|lt|m|sacos?|caixas?)\.?\b/gi, '')
    .trim();
  if (!cleaned) return 0;

  const compact = cleaned.replace(/\s+/g, '');
  if (/^\d+,\d{1,2}$/.test(compact)) {
    const val = Math.floor(Number.parseFloat(compact.replace(',', '.')));
    return Number.isFinite(val) && val > 0 ? val : 0;
  }
  if (/^\d+\.\d{1,2}$/.test(compact)) {
    const val = Math.floor(Number.parseFloat(compact));
    return Number.isFinite(val) && val > 0 ? val : 0;
  }
  const digitsOnly = compact.replace(/[^\d]/g, '');
  if (!digitsOnly) return 0;
  const parsed = Number.parseInt(digitsOnly, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return parsed;
}

function isPureIndexText(text: string): boolean {
  return /^\d{1,4}[.)ºª°]?$/.test(text.trim());
}

function isPureIntegerText(text: string): boolean {
  return /^\d+$/.test(text.trim());
}

function stripLeadingListMarker(text: string): string {
  return text
    .replace(/^[•·▪▸►◦‣*\-–—]\s+/, '')
    .replace(/^\d{1,4}\s*[.)-]\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Removes a stray leading row number (e.g. "22 Gel de banho" -> "Gel de banho")
 * while keeping internal numbers like "Água 5 L" or "Aveia 500 g".
 */
function stripStrayLeadingRowNumber(text: string): string {
  return text
    .replace(/^\s*\d{1,4}(?:\s*[.)-])?\s+(?=[A-Za-zÀ-ÿ])/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isGenericDocumentTitle(text: string): boolean {
  const norm = normalizeHeaderToken(text);
  return /^(lista de precos|lista de produtos|tabela de precos|catalogo|catalogo de produtos|inventario|lista de stock|stock|relatorio|armazem|price list|product list|inventory|catalog|catalogue|stock list|warehouse)/.test(
    norm,
  );
}

function cleanCategoryTitle(raw: string): string {
  return raw
    .replace(/[:\-–—]+\s*$/, '')
    .replace(/^\d{1,2}\s*[.)-]\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function looksLikePlainListHeading(row: PdfRow, medianHeight: number): boolean {
  const text = row.fullText.trim();
  if (!text || text.length < 2 || text.length > 64) return false;
  if (isPageNoiseLine(text) || isSummaryOrFooterRow(text) || isGenericDocumentTitle(text)) {
    return false;
  }
  if (/^[\d\s.,/-]+$/.test(text)) return false;

  const letterChars = text.replace(/[^a-zA-ZÀ-ÿ]/g, '');
  if (letterChars.length < 2) return false;

  const isAllCaps = letterChars.length >= 3 && letterChars === letterChars.toUpperCase();
  const endsWithColon = text.endsWith(':') && row.cells.length <= 2;
  const isTaller = medianHeight > 0 && row.maxHeight >= medianHeight * 1.15;
  return isAllCaps || endsWithColon || isTaller;
}

function buildRowsFromTokens(tokens: RawToken[]): PdfRow[] {
  if (tokens.length === 0) return [];

  const sorted = [...tokens].sort((a, b) => {
    const dy = b.y - a.y;
    if (Math.abs(dy) > 2) return dy;
    return a.x - b.x;
  });

  const groups: RawToken[][] = [];
  for (const tok of sorted) {
    const lastGroup = groups[groups.length - 1];
    if (!lastGroup) {
      groups.push([tok]);
      continue;
    }
    const avgY = lastGroup.reduce((s, item) => s + item.y, 0) / lastGroup.length;
    const avgH = lastGroup.reduce((s, item) => s + item.height, 0) / lastGroup.length;
    const tolerance = Math.max(3, avgH * 0.45);
    if (Math.abs(tok.y - avgY) <= tolerance) {
      lastGroup.push(tok);
    } else {
      groups.push([tok]);
    }
  }

  const rows: PdfRow[] = [];
  for (const group of groups) {
    const byX = group.sort((a, b) => a.x - b.x);
    const cells: MergedCell[] = [];
    for (const tok of byX) {
      const text = tok.str.replace(/\s+/g, ' ').trim();
      if (!text) continue;
      const lastCell = cells[cells.length - 1];
      if (!lastCell) {
        cells.push({
          text,
          x: tok.x,
          endX: tok.endX,
          centerX: (tok.x + tok.endX) / 2,
          height: tok.height,
        });
        continue;
      }

      const gap = tok.x - lastCell.endX;
      const refH = Math.max(lastCell.height, tok.height, 8);
      // Tight threshold keeps separate table columns distinct while still joining words inside a cell
      const mergeThreshold = Math.max(3.5, refH * 0.55);
      if (gap <= mergeThreshold) {
        const needsSpace = gap > 0.9 && !lastCell.text.endsWith('-') && !/^[,.;:)]/.test(text);
        lastCell.text = needsSpace ? `${lastCell.text} ${text}` : `${lastCell.text}${text}`;
        lastCell.endX = Math.max(lastCell.endX, tok.endX);
        lastCell.centerX = (lastCell.x + lastCell.endX) / 2;
        lastCell.height = Math.max(lastCell.height, tok.height);
      } else {
        cells.push({
          text,
          x: tok.x,
          endX: tok.endX,
          centerX: (tok.x + tok.endX) / 2,
          height: tok.height,
        });
      }
    }

    if (cells.length === 0) continue;
    const avgY = byX.reduce((s, item) => s + item.y, 0) / byX.length;
    const maxHeight = Math.max(...cells.map((c) => c.height));
    const fullText = cells.map((c) => c.text).join(' ').replace(/\s+/g, ' ').trim();
    rows.push({y: avgY, maxHeight, cells, fullText});
  }

  return rows;
}

function buildColumnSpecsFromMatches(
  matched: {role: ColumnRole; cell: MergedCell}[],
): TableColumnSpec[] {
  const sorted = [...matched].sort((a, b) => a.cell.x - b.cell.x);
  return sorted.map((entry, idx) => {
    const prev = sorted[idx - 1];
    const next = sorted[idx + 1];
    const minX = prev ? (prev.cell.endX + entry.cell.x) / 2 : -Infinity;
    const maxX = next ? (entry.cell.endX + next.cell.x) / 2 : Infinity;
    return {
      role: entry.role,
      minX,
      maxX,
      centerX: entry.cell.centerX,
    };
  });
}

function mergeContinuationHeaderRow(
  row: PdfRow,
  nextRow?: PdfRow,
): {enrichedCells: MergedCell[]; consumedNextRow: boolean} {
  const enrichedCells: MergedCell[] = row.cells.map((c) => ({...c}));
  if (
    !nextRow ||
    nextRow.cells.length === 0 ||
    Math.abs(row.y - nextRow.y) > Math.max(row.maxHeight, nextRow.maxHeight) * 2.4 ||
    !nextRow.cells.every((c) => isHeaderContinuationToken(c.text))
  ) {
    return {enrichedCells, consumedNextRow: false};
  }

  for (const contCell of nextRow.cells) {
    let bestIdx = -1;
    let bestDist = Infinity;
    for (let i = 0; i < enrichedCells.length; i++) {
      const dist = Math.abs(enrichedCells[i].centerX - contCell.centerX);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    if (bestIdx >= 0) {
      enrichedCells[bestIdx].text = `${enrichedCells[bestIdx].text} ${contCell.text}`;
      enrichedCells[bestIdx].x = Math.min(enrichedCells[bestIdx].x, contCell.x);
      enrichedCells[bestIdx].endX = Math.max(enrichedCells[bestIdx].endX, contCell.endX);
      enrichedCells[bestIdx].centerX =
        (enrichedCells[bestIdx].x + enrichedCells[bestIdx].endX) / 2;
    }
  }
  return {enrichedCells, consumedNextRow: true};
}

function detectTableHeader(row: PdfRow, nextRow?: PdfRow): HeaderDetectionResult | null {
  // 1. Multi-cell header detection (handles both generic "Produto" AND category-named 2nd column like "Higiene e bebé")
  if (row.cells.length >= 2) {
    const {enrichedCells, consumedNextRow} = mergeContinuationHeaderRow(row, nextRow);
    const classified = enrichedCells.map((cell) => ({
      cell,
      role: classifyHeaderText(cell.text),
    }));

    const matched: {role: ColumnRole; cell: MergedCell}[] = [];
    let categoryFromHeader: string | null = null;

    for (const item of classified) {
      if (item.role) {
        matched.push({role: item.role, cell: item.cell});
      }
    }

    const hasIndex = matched.some((m) => m.role === 'index');
    const hasName = matched.some((m) => m.role === 'name');
    const hasNumericCol = matched.some(
      (m) => m.role === 'stock' || m.role === 'minStock' || m.role === 'maxStock' || m.role === 'price',
    );

    // Case A: Category-named 2nd column! E.g. [N.º] [Higiene e bebé] [Stock actual] [Stock mínimo]
    // Also handles merged cell 0 like ["N.º Higiene e bebé"] ["Stock actual"] ["Stock mínimo"].
    if (!hasName && hasNumericCol && classified.length >= 2) {
      const idxPos = classified.findIndex((c) => c.role === 'index');
      const nameCandidatePos = idxPos >= 0 ? idxPos + 1 : 0;
      const candidate = classified[nameCandidatePos];
      if (
        candidate &&
        candidate.role === null &&
        candidate.cell.text.trim().length >= 2 &&
        !isPureIntegerText(candidate.cell.text)
      ) {
        const mergedIdxPrefix = candidate.cell.text.match(
          /^\s*(?:n[.\s]*[ºª°o]?\.?|no\.?|nr\.?|#)\s+(.+)$/i,
        );
        const rawCandidateName = mergedIdxPrefix?.[1] ?? candidate.cell.text;
        const cleanedCat = cleanCategoryTitle(rawCandidateName);
        if (cleanedCat && !isGenericProductColumnLabel(cleanedCat)) {
          categoryFromHeader = cleanedCat;
        }
        matched.push({role: 'name', cell: candidate.cell});
      }
    }

    const finalHasName = matched.some((m) => m.role === 'name');
    const uniqueRoles = new Set(matched.map((m) => m.role));

    if (finalHasName && uniqueRoles.size >= 2 && (hasNumericCol || hasIndex)) {
      return {
        columns: buildColumnSpecsFromMatches(matched),
        consumedNextRow,
        categoryFromHeader,
      };
    }
  }

  // 2. Single merged text line header: "N.º Higiene e bebé Stock actual Stock mínimo"
  const mergedMatch = row.fullText.match(MERGED_HEADER_RE);
  if (mergedMatch) {
    const rawCat = cleanCategoryTitle(mergedMatch[1] || '');
    const categoryFromHeader =
      rawCat && !isGenericProductColumnLabel(rawCat) ? rawCat : null;
    return {
      columns: [],
      consumedNextRow: false,
      categoryFromHeader,
    };
  }

  return null;
}

function assignCellToRole(cell: MergedCell, columns: TableColumnSpec[]): ColumnRole {
  for (const col of columns) {
    if (cell.centerX >= col.minX && cell.centerX < col.maxX) {
      return col.role;
    }
  }
  for (const col of columns) {
    if (cell.x >= col.minX && cell.x < col.maxX) {
      return col.role;
    }
  }
  let best = columns[0];
  let bestDist = Infinity;
  for (const col of columns) {
    const d = Math.abs(cell.centerX - col.centerX);
    if (d < bestDist) {
      bestDist = d;
      best = col;
    }
  }
  return best.role;
}

function parseRowWith4ColRegex(
  text: string,
  category: string,
): {name: string; category: string; stock: number; minStock: number} | null {
  const m = text.match(ROW_4COL_RE);
  if (!m) return null;
  // m[1] = row number (ignored), m[2] = product name, m[3] = stock actual, m[4] = stock mínimo
  const name = m[2].replace(/\s+/g, ' ').trim();
  if (!name || name.length < 2 || isPureIntegerText(name)) return null;
  if (isSummaryOrFooterRow(name)) return null;
  const stock = Number.parseInt(m[3], 10);
  const minStock = Number.parseInt(m[4], 10);
  if (!Number.isFinite(stock) || !Number.isFinite(minStock)) return null;
  return {
    name,
    category,
    stock: Math.max(0, stock),
    minStock: Math.max(0, minStock),
  };
}

function parseSimpleListLine(
  text: string,
  defaultCategory: string,
): {name: string; stock: number; minStock: number; category: string} | null {
  const clean = text.trim();
  if (!clean || isPageNoiseLine(clean) || isSummaryOrFooterRow(clean) || isGenericDocumentTitle(clean)) {
    return null;
  }

  // First try exact 4-column pattern
  const fourCol = parseRowWith4ColRegex(clean, defaultCategory);
  if (fourCol) return fourCol;

  // Handle delimited rows without header: pipe "|", semicolon ";", or tab "\t"
  if (/[;\t|]/.test(clean)) {
    const parts = clean
      .split(/[;\t|]/)
      .map((p) => p.trim())
      .filter((p) => p.length > 0);
    if (parts.length >= 2) {
      let start = 0;
      if (isPureIndexText(parts[0])) start = 1;
      const name = stripLeadingListMarker(parts[start] || '');
      if (name && name.length >= 2 && !isPureIndexText(name)) {
        const rest = parts.slice(start + 1);
        let stock = 0;
        let minStock = 5;
        if (rest.length >= 3) {
          if (isLikelyPriceText(rest[0])) {
            stock = parseStockValue(rest[1]);
            minStock = parseStockValue(rest[2]);
          } else {
            stock = parseStockValue(rest[0]);
            minStock = parseStockValue(rest[1]);
          }
        } else if (rest.length === 2) {
          if (isLikelyPriceText(rest[0])) {
            stock = parseStockValue(rest[1]);
          } else {
            stock = parseStockValue(rest[0]);
            minStock = parseStockValue(rest[1]);
          }
        } else if (rest.length === 1 && !isLikelyPriceText(rest[0])) {
          stock = parseStockValue(rest[0]);
        }
        return {name, stock, minStock, category: defaultCategory};
      }
    }
  }

  const stripped = stripLeadingListMarker(clean);
  if (stripped.length < 2) return null;
  if (/^[\d\s.,/-]+$/.test(stripped)) return null;
  if (isLikelyPriceText(stripped)) return null;

  return {name: stripped, stock: 0, minStock: 5, category: defaultCategory};
}

function computeMedianHeight(rows: PdfRow[]): number {
  const heights = rows
    .flatMap((r) => r.cells.map((c) => c.height))
    .filter((h) => Number.isFinite(h) && h > 0)
    .sort((a, b) => a - b);
  if (heights.length === 0) return 10;
  return heights[Math.floor(heights.length / 2)];
}

function normalizeNameKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export async function parseProductsFromPdf(
  file: File,
  lang: Language,
): Promise<ParsedPdfProduct[]> {
  const defaultCategory = lang === 'en' ? 'Other' : 'Outros';

  let buffer: ArrayBuffer;
  try {
    buffer = await file.arrayBuffer();
  } catch {
    throw new PdfProductImportError('INVALID_PDF');
  }

  let loadingTask: pdfjsLib.PDFDocumentLoadingTask;
  let pdfDoc: pdfjsLib.PDFDocumentProxy;
  try {
    loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(buffer),
      disableFontFace: true,
      useSystemFonts: true,
    });
    pdfDoc = await loadingTask.promise;
  } catch (err) {
    const name = err && typeof err === 'object' && 'name' in err ? String(err.name) : '';
    const msg = err instanceof Error ? err.message : '';
    if (name === 'PasswordException' || /password/i.test(msg)) {
      throw new PdfProductImportError('PASSWORD_PROTECTED');
    }
    throw new PdfProductImportError('INVALID_PDF');
  }

  try {
    const pageRowsList: PdfRow[][] = [];
    let totalNonWhitespaceChars = 0;

    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const content = await page.getTextContent();
      const tokens: RawToken[] = [];

      for (const item of content.items) {
        if (!('str' in item)) continue;
        const text = item.str;
        if (!text) continue;
        const nonWs = text.replace(/\s+/g, '').length;
        totalNonWhitespaceChars += nonWs;
        if (nonWs === 0) continue;

        const transform = Array.isArray(item.transform) ? item.transform : [1, 0, 0, 1, 0, 0];
        const x = Number(transform[4] || 0);
        const y = Number(transform[5] || 0);
        const rawH = Math.abs(Number(item.height || transform[3] || transform[0] || 10));
        const width = Math.max(0, Number(item.width || text.length * rawH * 0.5));

        tokens.push({
          str: text,
          x,
          endX: x + width,
          y,
          height: rawH > 0 ? rawH : 10,
        });
      }

      pageRowsList.push(buildRowsFromTokens(tokens));
    }

    if (totalNonWhitespaceChars < 5) {
      throw new PdfProductImportError('NO_TEXT_SCANNED');
    }

    const allRowsFlat = pageRowsList.flat();
    const medianHeight = computeMedianHeight(allRowsFlat);

    // Detect if this PDF is a structured table document (headers and/or "N Produto Stock Min" rows)
    let isStructuredDoc = false;
    for (const rows of pageRowsList) {
      for (let i = 0; i < rows.length; i++) {
        if (detectTableHeader(rows[i], rows[i + 1]) !== null) {
          isStructuredDoc = true;
          break;
        }
        if (ROW_4COL_RE.test(rows[i].fullText)) {
          isStructuredDoc = true;
          break;
        }
      }
      if (isStructuredDoc) break;
    }

    const extracted: {name: string; category: string; stock: number; minStock: number}[] = [];

    if (isStructuredDoc) {
      let activeColumns: TableColumnSpec[] | null = null;
      let hasMinStockCol = false;
      let currentCategory = defaultCategory;
      let prevRowY: number | null = null;
      let lastProductIndex = -1;

      for (const rows of pageRowsList) {
        prevRowY = null;
        lastProductIndex = -1;

        for (let i = 0; i < rows.length; i++) {
          const row = rows[i];
          const text = row.fullText.trim();

          if (!text || isPageNoiseLine(text)) {
            continue;
          }

          // 1. Table header (or repeated header on next page) — updates category from 2nd column header!
          const detected = detectTableHeader(row, rows[i + 1]);
          if (detected) {
            if (detected.columns.length > 0) {
              activeColumns = detected.columns;
              hasMinStockCol = detected.columns.some((c) => c.role === 'minStock');
            }
            if (detected.categoryFromHeader) {
              currentCategory = detected.categoryFromHeader;
            }
            lastProductIndex = -1;
            prevRowY = detected.consumedNextRow ? rows[i + 1].y : row.y;
            if (detected.consumedNextRow) {
              i += 1;
            }
            continue;
          }

          // 2. Ignore titles, summaries, footers
          if (isGenericDocumentTitle(text) || isSummaryOrFooterRow(text)) {
            lastProductIndex = -1;
            prevRowY = row.y;
            continue;
          }

          // 3. Try X-coordinate column extraction first when we have column boundaries
          let parsedRow: {name: string; category: string; stock: number; minStock: number} | null =
            null;

          if (activeColumns && activeColumns.length >= 2) {
            const roleBuckets: Record<ColumnRole, string[]> = {
              index: [],
              name: [],
              price: [],
              stock: [],
              minStock: [],
              maxStock: [],
            };

            for (const cell of row.cells) {
              const role = assignCellToRole(cell, activeColumns);
              // Short left-aligned names under a centered header can cross the index boundary
              if (role === 'index' && !isPureIndexText(cell.text)) {
                roleBuckets.name.push(cell.text);
              } else {
                roleBuckets[role].push(cell.text);
              }
            }

            const rawName = roleBuckets.name.join(' ').replace(/\s+/g, ' ').trim();
            const rawIndex = roleBuckets.index.join(' ').trim();
            const rawStock = roleBuckets.stock.join(' ').trim();
            const rawMinStock = roleBuckets.minStock.join(' ').trim();
            const rawPrice = roleBuckets.price.join(' ').trim();
            const rawMaxStock = roleBuckets.maxStock.join(' ').trim();

            // If a wrapped name continuation sits solely under the name column
            const yGap = prevRowY !== null ? Math.abs(prevRowY - row.y) : Infinity;
            if (
              rawName &&
              !rawIndex &&
              !rawPrice &&
              !rawStock &&
              !rawMinStock &&
              !rawMaxStock &&
              lastProductIndex >= 0 &&
              yGap <= medianHeight * 1.45 &&
              !ROW_4COL_RE.test(text) &&
              !isPureIndexText(rawName) &&
              rawName.length <= 48 &&
              !looksLikePlainListHeading(row, medianHeight)
            ) {
              extracted[lastProductIndex].name =
                `${extracted[lastProductIndex].name} ${rawName}`.replace(/\s+/g, ' ').trim();
              prevRowY = row.y;
              continue;
            }

            // If X-coordinates cleanly isolated name and at least one numeric column
            const rowHasMergedLeadingIndex = !rawIndex && /^\d+\s+/.test(rawName);
            const hasCleanSplit =
              rawName.length >= 2 &&
              (rawStock.length > 0 || rawMinStock.length > 0) &&
              !ROW_4COL_RE.test(rawName) &&
              !(rowHasMergedLeadingIndex && ROW_4COL_RE.test(text));

            if (hasCleanSplit) {
              // If row index bled into rawName (tiny gap between col 0 and col 1), strip it safely
              const cleanName = isPureIndexText(rawIndex)
                ? stripLeadingListMarker(rawName)
                : stripStrayLeadingRowNumber(rawName);

              if (cleanName && cleanName.length >= 2 && !isPureIndexText(cleanName)) {
                parsedRow = {
                  name: cleanName,
                  category: currentCategory,
                  stock: parseStockValue(rawStock),
                  minStock: hasMinStockCol ? parseStockValue(rawMinStock) : 5,
                };
              }
            }
          }

          // 4. Regex fallback on full row text: ^\s*(\d+)\s+(.+?)\s+(\d+)\s+(\d+)\s*$
          if (!parsedRow) {
            parsedRow = parseRowWith4ColRegex(text, currentCategory);
          }

          // 5. Fallback for valid blank-stock rows inside an active table (has row index + name, blank stock/min)
          if (!parsedRow && activeColumns && activeColumns.length >= 2) {
            const roleBuckets: Record<ColumnRole, string[]> = {
              index: [],
              name: [],
              price: [],
              stock: [],
              minStock: [],
              maxStock: [],
            };
            for (const cell of row.cells) {
              const role = assignCellToRole(cell, activeColumns);
              if (role === 'index' && !isPureIndexText(cell.text)) {
                roleBuckets.name.push(cell.text);
              } else {
                roleBuckets[role].push(cell.text);
              }
            }
            const rawIndex = roleBuckets.index.join(' ').trim();
            const rawName = roleBuckets.name.join(' ').replace(/\s+/g, ' ').trim();
            if (isPureIndexText(rawIndex) && rawName.length >= 2 && !isPureIndexText(rawName)) {
              const cleanName = stripLeadingListMarker(rawName);
              if (cleanName && cleanName.length >= 2) {
                parsedRow = {
                  name: cleanName,
                  category: currentCategory,
                  stock: parseStockValue(roleBuckets.stock.join(' ')),
                  minStock: hasMinStockCol ? parseStockValue(roleBuckets.minStock.join(' ')) : 5,
                };
              }
            }
          }

          if (parsedRow) {
            extracted.push(parsedRow);
            lastProductIndex = extracted.length - 1;
          } else {
            // Non-product line (title, subtitle, note, legend) — ignore strictly!
            lastProductIndex = -1;
          }
          prevRowY = row.y;
        }
      }
    } else {
      // Unstructured simple list (one product per line)
      let currentCategory = defaultCategory;
      for (const rows of pageRowsList) {
        for (const row of rows) {
          const text = row.fullText.trim();
          if (!text || isPageNoiseLine(text) || isGenericDocumentTitle(text) || isSummaryOrFooterRow(text)) {
            continue;
          }
          if (looksLikePlainListHeading(row, medianHeight)) {
            currentCategory = cleanCategoryTitle(text) || currentCategory;
            continue;
          }
          const parsedSimple = parseSimpleListLine(text, currentCategory);
          if (parsedSimple) {
            extracted.push(parsedSimple);
          }
        }
      }
    }

    if (extracted.length === 0) {
      throw new PdfProductImportError('NO_PRODUCTS_FOUND');
    }

    const seenInFile = new Set<string>();
    return extracted.map((item, idx) => {
      const key = normalizeNameKey(item.name);
      const isInFileDuplicate = seenInFile.has(key);
      seenInFile.add(key);
      return {
        id: `pdf-row-${idx}-${Date.now()}`,
        name: item.name,
        category: item.category || defaultCategory,
        stock: Math.max(0, Math.floor(item.stock || 0)),
        minStock: Math.max(0, Math.floor(item.minStock ?? 5)),
        selected: !isInFileDuplicate,
        isInFileDuplicate,
      };
    });
  } finally {
    try {
      await loadingTask.destroy();
    } catch {
      // Ignore cleanup errors
    }
  }
}
