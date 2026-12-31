import Dexie, {type Table} from 'dexie';
import type {Sale as LegacySale, StoreSettings as LegacySettings} from '../types/pos';
import {
  extractReceiptSequence,
  normalizeReceiptFont,
  normalizeReceiptFontSize,
  normalizeReceiptTemplate,
  translations,
  type BackupPayload,
  type Language,
  type ProductAuditLog,
  type WarehouseProduct,
  type WarehouseSale,
  type WarehouseSettings,
} from '../types/warehouse';
import {toLocalDateInputValue} from '../utils/format';

export const DEFAULT_WAREHOUSE_SETTINGS: WarehouseSettings = {
  id: 'store',
  storeName: 'Armazém Central',
  nuit: '400128945',
  address: 'Zona Industrial, Maputo',
  phone: '+258 84 000 0000',
  receiptFooter: 'Apresente este recibo no armazém',
  receiptCounter: 0,
  lastBackupAt: null,
  backupReminderDismissedDate: null,
  lastPrinterName: null,
  language: 'pt',
  seeded: true,
  migratedFromLegacy: false,
  printerHasAutoCut: false,
  receiptFont: 'default',
  receiptTemplate: 'cafe',
  receiptFontSize: 'normal',
  receiptOperator: 'Balcão',
  receiptRegister: 'Caixa 1',
};

class WarehouseDB extends Dexie {
  products!: Table<WarehouseProduct, number>;
  sales!: Table<WarehouseSale, number>;
  auditLogs!: Table<ProductAuditLog, number>;
  settings!: Table<WarehouseSettings, string>;

  constructor() {
    super('CaixaVerdeWarehouseDB');
    this.version(1).stores({
      products: '++id, name, category, barcode, active, stock, createdAt, updatedAt',
      sales: '++id, receiptNumber, createdAt, status',
      auditLogs: '++id, productId, action, createdAt, receiptNumber',
      settings: 'id',
    });
  }
}

export const db = new WarehouseDB();

export async function requestPersistentStorage(): Promise<{
  supported: boolean;
  persisted: boolean;
}> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return {supported: false, persisted: false};
  }
  try {
    const already = await navigator.storage.persisted();
    if (already) return {supported: true, persisted: true};
    const granted = await navigator.storage.persist();
    return {supported: true, persisted: granted};
  } catch {
    return {supported: true, persisted: false};
  }
}

async function legacyDatabaseExists(): Promise<boolean> {
  if (typeof indexedDB === 'undefined') return false;
  try {
    if (typeof indexedDB.databases === 'function') {
      const list = await indexedDB.databases();
      return list.some((info) => info.name === 'CaixaVerdePDV');
    }
  } catch {
    // Fallback below
  }
  return false;
}

async function readLegacyData(): Promise<{
  products: WarehouseProduct[];
  sales: LegacySale[];
  settings?: LegacySettings;
} | null> {
  const exists = await legacyDatabaseExists();
  if (!exists) return null;

  const legacy = new Dexie('CaixaVerdePDV');
  legacy.version(1).stores({
    products: '++id, name, category, barcode, active, stock, updatedAt',
    sales: '++id, receiptNumber, createdAt, paymentMethod, status',
    settings: 'id',
  });

  try {
    await legacy.open();
    const [products, sales, settings] = await Promise.all([
      legacy.table<WarehouseProduct>('products').toArray(),
      legacy.table<LegacySale>('sales').toArray(),
      legacy.table<LegacySettings>('settings').get('store'),
    ]);
    legacy.close();
    if (products.length === 0 && sales.length === 0 && !settings) {
      return null;
    }
    return {products, sales, settings};
  } catch {
    try {
      legacy.close();
    } catch {
      // Ignore
    }
    return null;
  }
}

function computeMaxReceiptCounter(sales: WarehouseSale[], storedCounter: number): number {
  let max = Number.isFinite(storedCounter) && storedCounter > 0 ? storedCounter : 0;
  for (const s of sales) {
    const seq = extractReceiptSequence(s.receiptNumber, s.sequenceNumber);
    if (seq > max) max = seq;
  }
  return max;
}

export async function ensureWarehouseInitialized(): Promise<WarehouseSettings> {
  const existing = await db.settings.get('store');
  if (existing && existing.seeded) {
    // Ensure language is always valid
    if (existing.language !== 'pt' && existing.language !== 'en') {
      const fixed: WarehouseSettings = {...existing, language: 'pt'};
      await db.settings.put(fixed);
      return fixed;
    }
    return existing;
  }

  // First try migrating existing data from legacy CaixaVerdePDV so nothing is ever lost
  const legacyData = await readLegacyData();
  if (legacyData && (legacyData.products.length > 0 || legacyData.sales.length > 0)) {
    const nowIso = new Date().toISOString();

    const convertedSales: WarehouseSale[] = legacyData.sales.map((s) => ({
      id: s.id,
      receiptNumber: s.receiptNumber,
      sequenceNumber: extractReceiptSequence(s.receiptNumber),
      createdAt: s.createdAt,
      items: (s.items || []).map((item) => ({
        productId: item.productId,
        name: item.name,
        category: item.category || 'Outros',
        quantity: item.quantity,
      })),
      status: s.status === 'voided' ? 'voided' : 'completed',
      voidReason: s.voidReason,
      voidedAt: s.voidedAt,
    }));

    // Compute how much was sold per product (net) so initialStock reconciles with current stock
    const netSoldMap = new Map<number, number>();
    for (const sale of convertedSales) {
      if (sale.status === 'completed') {
        for (const item of sale.items) {
          netSoldMap.set(item.productId, (netSoldMap.get(item.productId) ?? 0) + item.quantity);
        }
      }
    }

    const convertedProducts: WarehouseProduct[] = legacyData.products.map((p) => {
      const createdAt = p.createdAt || p.updatedAt || nowIso;
      const netSold = p.id ? netSoldMap.get(p.id) ?? 0 : 0;
      const derivedInitial = Math.max(0, p.stock + netSold);
      return {
        ...p,
        price: 0,
        cost: 0,
        initialStock: p.initialStock ?? derivedInitial,
        createdAt,
        updatedAt: p.updatedAt || createdAt,
      };
    });

    const maxCounter = computeMaxReceiptCounter(
      convertedSales,
      legacyData.settings?.receiptCounter ?? 0,
    );

    const migratedSettings: WarehouseSettings = {
      ...DEFAULT_WAREHOUSE_SETTINGS,
      storeName: legacyData.settings?.storeName || DEFAULT_WAREHOUSE_SETTINGS.storeName,
      nuit: legacyData.settings?.nuit ?? DEFAULT_WAREHOUSE_SETTINGS.nuit,
      address: legacyData.settings?.address ?? DEFAULT_WAREHOUSE_SETTINGS.address,
      phone: legacyData.settings?.phone ?? DEFAULT_WAREHOUSE_SETTINGS.phone,
      receiptFooter: DEFAULT_WAREHOUSE_SETTINGS.receiptFooter,
      receiptCounter: maxCounter,
      lastBackupAt: legacyData.settings?.lastBackupAt ?? null,
      backupReminderDismissedDate: legacyData.settings?.backupReminderDismissedDate ?? null,
      lastPrinterName: legacyData.settings?.lastPrinterName ?? null,
      language: 'pt',
      seeded: true,
      migratedFromLegacy: true,
    };

    await db.transaction('rw', db.products, db.sales, db.auditLogs, db.settings, async () => {
      if ((await db.products.count()) === 0 && convertedProducts.length > 0) {
        await db.products.bulkPut(convertedProducts);
        const t = translations.pt;
        for (const p of convertedProducts) {
          if (!p.id) continue;
          await db.auditLogs.add({
            productId: p.id,
            productName: p.name,
            action: 'create',
            description: t.auditInitialCreate(p.initialStock ?? p.stock),
            quantityDelta: p.initialStock ?? p.stock,
            createdAt: p.createdAt,
          });
        }
      }

      if ((await db.sales.count()) === 0 && convertedSales.length > 0) {
        await db.sales.bulkPut(convertedSales);
        const t = translations.pt;
        for (const sale of convertedSales) {
          for (const item of sale.items) {
            await db.auditLogs.add({
              productId: item.productId,
              productName: item.name,
              action: 'sale',
              description: t.auditSaleDesc(item.quantity),
              quantityDelta: -item.quantity,
              receiptNumber: sale.receiptNumber,
              createdAt: sale.createdAt,
            });
            if (sale.status === 'voided') {
              await db.auditLogs.add({
                productId: item.productId,
                productName: item.name,
                action: 'sale_void',
                description: t.auditVoidDesc(sale.receiptNumber, item.quantity),
                quantityDelta: item.quantity,
                receiptNumber: sale.receiptNumber,
                meta: sale.voidReason ? {reason: sale.voidReason} : undefined,
                createdAt: sale.voidedAt || sale.createdAt,
              });
            }
          }
        }
      }

      await db.settings.put(migratedSettings);
    });

    return (await db.settings.get('store')) ?? migratedSettings;
  }

  // Fresh install seed (no legacy data present)
  const now = new Date();
  const isoNow = now.toISOString();

  const initialProducts: Omit<WarehouseProduct, 'id'>[] = [
    {
      name: 'Cimento Cimentos de Moçambique 50kg',
      category: 'Construção',
      barcode: '5001001000012',
      price: 0,
      cost: 0,
      stock: 120,
      initialStock: 120,
      minStock: 20,
      active: true,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      name: 'Tubo PVC 110mm (6 metros)',
      category: 'Canalização',
      barcode: '5002002000029',
      price: 0,
      cost: 0,
      stock: 45,
      initialStock: 45,
      minStock: 10,
      active: true,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      name: 'Tê Galvanizado 1 polegada',
      category: 'Canalização',
      barcode: '5003003000036',
      price: 0,
      cost: 0,
      stock: 80,
      initialStock: 80,
      minStock: 15,
      active: true,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      name: 'Chapa de Zinco Ondulada 3m',
      category: 'Cobertura',
      barcode: '5004004000043',
      price: 0,
      cost: 0,
      stock: 200,
      initialStock: 200,
      minStock: 30,
      active: true,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      name: 'Pregos de Carpinteiro 3 polegadas (Caixa 1kg)',
      category: 'Ferragens',
      barcode: '5005005000050',
      price: 0,
      cost: 0,
      stock: 65,
      initialStock: 65,
      minStock: 12,
      active: true,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
  ];

  await db.transaction('rw', db.products, db.sales, db.auditLogs, db.settings, async () => {
    const productCount = await db.products.count();
    if (productCount === 0) {
      const t = translations.pt;
      for (const p of initialProducts) {
        const id = await db.products.add(p as WarehouseProduct);
        await db.auditLogs.add({
          productId: id,
          productName: p.name,
          action: 'create',
          description: t.auditInitialCreate(p.stock),
          quantityDelta: p.stock,
          createdAt: isoNow,
        });
      }
    }

    await db.settings.put(DEFAULT_WAREHOUSE_SETTINGS);
  });

  return (await db.settings.get('store')) ?? DEFAULT_WAREHOUSE_SETTINGS;
}

export async function createProductWithAudit(input: {
  name: string;
  category: string;
  barcode: string;
  stock: number;
  minStock: number;
  lang: Language;
}): Promise<number> {
  const t = translations[input.lang] || translations.pt;
  const isoNow = new Date().toISOString();
  const stock = Math.max(0, Math.floor(input.stock));
  const minStock = Math.max(0, Math.floor(input.minStock));

  return db.transaction('rw', db.products, db.auditLogs, async () => {
    const newId = await db.products.add({
      name: input.name,
      category: input.category,
      barcode: input.barcode,
      price: 0,
      cost: 0,
      stock,
      initialStock: stock,
      minStock,
      active: true,
      createdAt: isoNow,
      updatedAt: isoNow,
    });
    await db.auditLogs.add({
      productId: newId,
      productName: input.name,
      action: 'create',
      description: t.auditInitialCreate(stock),
      quantityDelta: stock,
      createdAt: isoNow,
    });
    return newId;
  });
}

export async function updateProductWithAudit(input: {
  id: number;
  name: string;
  category: string;
  barcode: string;
  stock: number;
  minStock: number;
  active: boolean;
  lang: Language;
}): Promise<void> {
  const t = translations[input.lang] || translations.pt;

  await db.transaction('rw', db.products, db.auditLogs, async () => {
    const existing = await db.products.get(input.id);
    if (!existing) {
      throw new Error(input.lang === 'en' ? 'Product not found.' : 'Produto não encontrado.');
    }

    const isoNow = new Date().toISOString();
    const nextStock = Math.max(0, Math.floor(input.stock));
    const nextMinStock = Math.max(0, Math.floor(input.minStock));
    const changes: string[] = [];

    if (existing.name !== input.name) {
      changes.push(`${existing.name} → ${input.name}`);
    }
    if (existing.category !== input.category) {
      changes.push(`${existing.category} → ${input.category}`);
    }
    if ((existing.barcode || '') !== input.barcode) {
      changes.push(`${t.codeLabel} ${existing.barcode || '-'} → ${input.barcode || '-'}`);
    }
    if (existing.minStock !== nextMinStock) {
      changes.push(`${t.minLabel} ${existing.minStock} → ${nextMinStock}`);
    }
    const stockDelta = nextStock - existing.stock;
    if (stockDelta !== 0) {
      changes.push(`${t.availableStock}: ${existing.stock} → ${nextStock}`);
    }

    await db.products.update(input.id, {
      name: input.name,
      category: input.category,
      barcode: input.barcode,
      stock: nextStock,
      minStock: nextMinStock,
      active: input.active,
      updatedAt: isoNow,
    });

    await db.auditLogs.add({
      productId: input.id,
      productName: input.name,
      action: 'update',
      description: changes.length > 0 ? changes.join(' · ') : t.auditGenericUpdate,
      quantityDelta: stockDelta !== 0 ? stockDelta : undefined,
      createdAt: isoNow,
    });
  });
}

export interface BatchImportProductInput {
  name: string;
  category: string;
  stock: number;
  minStock?: number;
}

export interface BatchImportResult {
  imported: number;
  updated: number;
  ignored: number;
}

function normalizeProductNameKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export async function importProductsBatch(
  rows: BatchImportProductInput[],
  duplicateMode: 'skip' | 'update',
  lang: Language = 'pt',
): Promise<BatchImportResult> {
  const t = translations[lang] || translations.pt;
  const defaultCategory = lang === 'en' ? 'Other' : 'Outros';

  return db.transaction('rw', db.products, db.auditLogs, async () => {
    const existingProducts = await db.products.toArray();
    const byName = new Map<string, WarehouseProduct>();
    for (const p of existingProducts) {
      const key = normalizeProductNameKey(p.name);
      if (key && !byName.has(key)) {
        byName.set(key, p);
      }
    }

    let imported = 0;
    let updated = 0;
    let ignored = 0;
    const isoNow = new Date().toISOString();

    for (const raw of rows) {
      const name = raw.name.trim().replace(/\s+/g, ' ');
      if (!name) {
        ignored += 1;
        continue;
      }

      const category = (raw.category || '').trim() || defaultCategory;
      const stock = Math.max(0, Math.floor(Number(raw.stock) || 0));
      const hasMinStock = raw.minStock !== undefined && Number.isFinite(Number(raw.minStock));
      const minStock = hasMinStock ? Math.max(0, Math.floor(Number(raw.minStock))) : 5;
      const key = normalizeProductNameKey(name);
      const existing = byName.get(key);

      if (existing && existing.id != null) {
        if (duplicateMode === 'skip') {
          ignored += 1;
          continue;
        }

        const changes: string[] = [];
        if (existing.category !== category) {
          changes.push(`${existing.category} → ${category}`);
        }
        const stockDelta = stock - existing.stock;
        if (stockDelta !== 0) {
          changes.push(`${t.availableStock}: ${existing.stock} → ${stock}`);
        }
        const nextMinStock = hasMinStock ? minStock : existing.minStock;
        if (nextMinStock !== existing.minStock) {
          changes.push(`${t.minLabel} ${existing.minStock} → ${nextMinStock}`);
        }

        const updatedProduct: WarehouseProduct = {
          ...existing,
          category,
          stock,
          minStock: nextMinStock,
          updatedAt: isoNow,
        };
        await db.products.update(existing.id, {
          category,
          stock,
          minStock: nextMinStock,
          updatedAt: isoNow,
        });
        byName.set(key, updatedProduct);

        await db.auditLogs.add({
          productId: existing.id,
          productName: existing.name,
          action: 'update',
          description:
            changes.length > 0
              ? `PDF · ${changes.join(' · ')}`
              : `PDF · ${t.auditGenericUpdate}`,
          quantityDelta: stockDelta !== 0 ? stockDelta : undefined,
          createdAt: isoNow,
        });
        updated += 1;
        continue;
      }

      const newProduct: WarehouseProduct = {
        name,
        category,
        barcode: '',
        price: 0,
        cost: 0,
        stock,
        initialStock: stock,
        minStock,
        active: true,
        createdAt: isoNow,
        updatedAt: isoNow,
      };
      const newId = await db.products.add(newProduct);
      byName.set(key, {...newProduct, id: newId});

      await db.auditLogs.add({
        productId: newId,
        productName: name,
        action: 'create',
        description: `PDF · ${t.auditInitialCreate(stock)}`,
        quantityDelta: stock,
        createdAt: isoNow,
      });
      imported += 1;
    }

    return {imported, updated, ignored};
  });
}

export interface WarehouseCheckoutInput {
  items: {
    productId: number;
    name: string;
    category: string;
    quantity: number;
  }[];
  lang?: Language;
}

export async function completeWarehouseSale(input: WarehouseCheckoutInput): Promise<WarehouseSale> {
  const lang: Language = input.lang === 'en' ? 'en' : 'pt';
  const t = translations[lang];

  if (!input.items.length) {
    throw new Error(lang === 'en' ? 'Cart is empty.' : 'O carrinho está vazio.');
  }

  return db.transaction('rw', db.products, db.sales, db.auditLogs, db.settings, async () => {
    const now = new Date();
    const isoNow = now.toISOString();
    const compactDate = toLocalDateInputValue(now).replace(/-/g, '');

    const settings = (await db.settings.get('store')) ?? DEFAULT_WAREHOUSE_SETTINGS;
    const allSales = await db.sales.toArray();
    const highestExisting = computeMaxReceiptCounter(allSales, settings.receiptCounter || 0);
    const nextCounter = highestExisting + 1;
    const receiptNumber = `REC-${compactDate}-${String(nextCounter).padStart(4, '0')}`;

    const saleItems: {productId: number; name: string; category: string; quantity: number}[] = [];

    for (const cartItem of input.items) {
      const product = await db.products.get(cartItem.productId);
      if (!product) {
        throw new Error(lang === 'en' ? 'Product not found.' : 'Produto não encontrado.');
      }
      if (cartItem.quantity <= 0) {
        throw new Error(
          lang === 'en'
            ? `Invalid quantity for "${product.name}".`
            : `Quantidade inválida para "${product.name}".`,
        );
      }
      if (product.stock < cartItem.quantity) {
        throw new Error(
          lang === 'en'
            ? `Insufficient stock for "${product.name}". Available: ${product.stock}`
            : `Stock insuficiente para "${product.name}". Disponível: ${product.stock}`,
        );
      }

      const nextStock = product.stock - cartItem.quantity;
      await db.products.update(product.id!, {
        stock: nextStock,
        updatedAt: isoNow,
      });

      saleItems.push({
        productId: product.id!,
        name: product.name,
        category: product.category,
        quantity: cartItem.quantity,
      });

      await db.auditLogs.add({
        productId: product.id!,
        productName: product.name,
        action: 'sale',
        description: t.auditSaleDesc(cartItem.quantity),
        quantityDelta: -cartItem.quantity,
        receiptNumber,
        createdAt: isoNow,
      });
    }

    await db.settings.put({
      ...settings,
      receiptCounter: nextCounter,
    });

    const newSale: WarehouseSale = {
      receiptNumber,
      sequenceNumber: nextCounter,
      createdAt: isoNow,
      items: saleItems,
      status: 'completed',
    };

    const id = await db.sales.add(newSale);
    return {...newSale, id};
  });
}

export async function addStockEntry(
  productId: number,
  quantityToAdd: number,
  lang: Language = 'pt',
): Promise<void> {
  const t = translations[lang] || translations.pt;
  if (quantityToAdd <= 0) {
    throw new Error(t.errorInvalidQuantity);
  }

  return db.transaction('rw', db.products, db.auditLogs, async () => {
    const product = await db.products.get(productId);
    if (!product) {
      throw new Error(lang === 'en' ? 'Product not found.' : 'Produto não encontrado.');
    }

    const isoNow = new Date().toISOString();
    const newStock = product.stock + quantityToAdd;

    await db.products.update(productId, {
      stock: newStock,
      updatedAt: isoNow,
    });

    await db.auditLogs.add({
      productId,
      productName: product.name,
      action: 'stock_entry',
      description: t.auditStockEntryDesc(quantityToAdd),
      quantityDelta: quantityToAdd,
      createdAt: isoNow,
    });
  });
}

export async function voidWarehouseSale(
  saleId: number,
  reason: string,
  lang: Language = 'pt',
): Promise<WarehouseSale> {
  const t = translations[lang] || translations.pt;
  const cleanReason = reason.trim();
  if (!cleanReason) {
    throw new Error(t.voidReasonRequired);
  }

  return db.transaction('rw', db.sales, db.products, db.auditLogs, async () => {
    const sale = await db.sales.get(saleId);
    if (!sale) {
      throw new Error(lang === 'en' ? 'Sale not found.' : 'Venda não encontrada.');
    }
    if (sale.status === 'voided') {
      throw new Error(
        lang === 'en' ? 'This receipt is already voided.' : 'Este recibo já foi anulado.',
      );
    }

    const isoNow = new Date().toISOString();

    for (const item of sale.items) {
      const product = await db.products.get(item.productId);
      if (product) {
        await db.products.update(product.id!, {
          stock: product.stock + item.quantity,
          updatedAt: isoNow,
        });

        await db.auditLogs.add({
          productId: product.id!,
          productName: product.name,
          action: 'sale_void',
          description: t.auditVoidDesc(sale.receiptNumber, item.quantity),
          quantityDelta: item.quantity,
          receiptNumber: sale.receiptNumber,
          meta: {reason: cleanReason},
          createdAt: isoNow,
        });
      }
    }

    const updatedSale: WarehouseSale = {
      ...sale,
      status: 'voided',
      voidReason: cleanReason,
      voidedAt: isoNow,
    };

    await db.sales.put(updatedSale);
    return updatedSale;
  });
}

export async function exportFullBackup(): Promise<BackupPayload> {
  const [products, sales, auditLogs, existingSettings] = await Promise.all([
    db.products.toArray(),
    db.sales.toArray(),
    db.auditLogs.toArray(),
    db.settings.get('store'),
  ]);

  const now = new Date().toISOString();
  const updatedSettings: WarehouseSettings = {
    ...(existingSettings ?? DEFAULT_WAREHOUSE_SETTINGS),
    lastBackupAt: now,
  };

  await db.settings.put(updatedSettings);

  return {
    app: 'caixa-verde-armazem',
    version: 2,
    exportedAt: now,
    settings: updatedSettings,
    products,
    sales,
    auditLogs,
  };
}

export function validateBackupPayload(raw: unknown): BackupPayload {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Ficheiro JSON inválido.');
  }
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.products) || !Array.isArray(obj.sales)) {
    throw new Error('A cópia de segurança está incompleta.');
  }

  const products = (obj.products as WarehouseProduct[]).map((p) => ({
    ...p,
    price: 0,
    cost: 0,
    initialStock: p.initialStock ?? p.stock,
    createdAt: p.createdAt || p.updatedAt || new Date().toISOString(),
    updatedAt: p.updatedAt || p.createdAt || new Date().toISOString(),
  }));

  const sales = (obj.sales as Array<Record<string, unknown>>).map((s) => {
    const rawItems = Array.isArray(s.items) ? (s.items as Array<Record<string, unknown>>) : [];
    const receiptNumber = String(s.receiptNumber || '');
    return {
      id: typeof s.id === 'number' ? s.id : undefined,
      receiptNumber,
      sequenceNumber:
        typeof s.sequenceNumber === 'number'
          ? s.sequenceNumber
          : extractReceiptSequence(receiptNumber),
      createdAt: String(s.createdAt || new Date().toISOString()),
      items: rawItems.map((i) => ({
        productId: Number(i.productId || 0),
        name: String(i.name || ''),
        category: String(i.category || 'Outros'),
        quantity: Number(i.quantity || 0),
      })),
      status: s.status === 'voided' ? 'voided' : 'completed',
      voidReason: typeof s.voidReason === 'string' ? s.voidReason : undefined,
      voidedAt: typeof s.voidedAt === 'string' ? s.voidedAt : undefined,
    } as WarehouseSale;
  });

  const auditLogs = Array.isArray(obj.auditLogs)
    ? (obj.auditLogs as ProductAuditLog[])
    : [];

  const incomingSettings =
    obj.settings && typeof obj.settings === 'object'
      ? (obj.settings as Partial<WarehouseSettings>)
      : {};

  const maxSeq = computeMaxReceiptCounter(sales, incomingSettings.receiptCounter || 0);

  return {
    app: 'caixa-verde-armazem',
    version: 2,
    exportedAt: String(obj.exportedAt || new Date().toISOString()),
    settings: {
      ...DEFAULT_WAREHOUSE_SETTINGS,
      ...incomingSettings,
      id: 'store',
      receiptCounter: maxSeq,
      language: incomingSettings.language === 'en' ? 'en' : 'pt',
      receiptFont: normalizeReceiptFont(incomingSettings.receiptFont),
      receiptTemplate: normalizeReceiptTemplate(incomingSettings.receiptTemplate),
      receiptFontSize: normalizeReceiptFontSize(incomingSettings.receiptFontSize),
      receiptOperator:
        typeof incomingSettings.receiptOperator === 'string' &&
        incomingSettings.receiptOperator.trim()
          ? incomingSettings.receiptOperator.trim()
          : DEFAULT_WAREHOUSE_SETTINGS.receiptOperator,
      receiptRegister:
        typeof incomingSettings.receiptRegister === 'string' &&
        incomingSettings.receiptRegister.trim()
          ? incomingSettings.receiptRegister.trim()
          : DEFAULT_WAREHOUSE_SETTINGS.receiptRegister,
      seeded: true,
    },
    products,
    sales,
    auditLogs,
  };
}

export async function importFullBackup(payload: BackupPayload): Promise<void> {
  const validated = validateBackupPayload(payload);

  await db.transaction('rw', db.products, db.sales, db.auditLogs, db.settings, async () => {
    const existingSettings = await db.settings.get('store');
    const existingSales = await db.sales.toArray();
    const preservedMaxCounter = Math.max(
      computeMaxReceiptCounter(existingSales, existingSettings?.receiptCounter || 0),
      computeMaxReceiptCounter(validated.sales, validated.settings.receiptCounter || 0),
    );

    await db.products.clear();
    await db.sales.clear();
    await db.auditLogs.clear();
    await db.settings.clear();

    if (validated.products.length > 0) await db.products.bulkPut(validated.products);
    if (validated.sales.length > 0) await db.sales.bulkPut(validated.sales);
    if (validated.auditLogs.length > 0) {
      await db.auditLogs.bulkPut(validated.auditLogs);
    } else {
      // Backfill basic audit trail if importing a legacy PDV backup without auditLogs
      const t = translations[validated.settings.language] || translations.pt;
      for (const p of validated.products) {
        if (!p.id) continue;
        await db.auditLogs.add({
          productId: p.id,
          productName: p.name,
          action: 'create',
          description: t.auditInitialCreate(p.initialStock ?? p.stock),
          quantityDelta: p.initialStock ?? p.stock,
          createdAt: p.createdAt,
        });
      }
      for (const sale of validated.sales) {
        for (const item of sale.items) {
          await db.auditLogs.add({
            productId: item.productId,
            productName: item.name,
            action: 'sale',
            description: t.auditSaleDesc(item.quantity),
            quantityDelta: -item.quantity,
            receiptNumber: sale.receiptNumber,
            createdAt: sale.createdAt,
          });
        }
      }
    }

    await db.settings.put({
      ...DEFAULT_WAREHOUSE_SETTINGS,
      ...validated.settings,
      receiptCounter: preservedMaxCounter,
      id: 'store',
      seeded: true,
    });
  });
}

export function shouldShowDailyBackupReminder(settings?: WarehouseSettings): boolean {
  if (!settings) return false;
  const todayStr = toLocalDateInputValue(new Date());
  if (settings.backupReminderDismissedDate === todayStr) {
    return false;
  }
  if (!settings.lastBackupAt) {
    return true;
  }
  const lastTime = new Date(settings.lastBackupAt).getTime();
  if (Number.isNaN(lastTime)) return true;
  const elapsedHours = (Date.now() - lastTime) / (1000 * 60 * 60);
  return elapsedHours >= 24;
}
