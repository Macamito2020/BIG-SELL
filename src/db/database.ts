import Dexie, {type Table} from 'dexie';
import type {
  BackupPayload,
  CartItem,
  DiscountType,
  PaymentMethod,
  Product,
  Sale,
  SaleItem,
  StoreSettings,
} from '../types/pos';
import {roundMoney, toLocalDateInputValue} from '../utils/format';

export const DEFAULT_SETTINGS: StoreSettings = {
  id: 'store',
  storeName: 'Mercearia Central',
  nuit: '400128945',
  address: 'Av. Eduardo Mondlane, Maputo',
  phone: '+258 84 000 0000',
  receiptFooter: 'Obrigado pela sua preferência!',
  receiptCounter: 3,
  lastBackupAt: null,
  backupReminderDismissedDate: null,
  lastPrinterName: null,
  seeded: true,
};

class CaixaVerdeDB extends Dexie {
  products!: Table<Product, number>;
  sales!: Table<Sale, number>;
  settings!: Table<StoreSettings, string>;

  constructor() {
    super('CaixaVerdePDV');
    this.version(1).stores({
      products: '++id, name, category, barcode, active, stock, updatedAt',
      sales: '++id, receiptNumber, createdAt, paymentMethod, status',
      settings: 'id',
    });
  }
}

export const db = new CaixaVerdeDB();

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

export async function ensureInitialized(): Promise<StoreSettings> {
  const existing = await db.settings.get('store');
  if (existing && existing.seeded) {
    return existing;
  }

  const now = new Date();
  const isoNow = now.toISOString();
  const todayCompact = toLocalDateInputValue(now).replace(/-/g, '');

  const initialProducts: Omit<Product, 'id'>[] = [
    {
      name: 'Água Mineral Namaacha 1.5L',
      category: 'Bebidas',
      barcode: '6001001000012',
      price: 45,
      cost: 28,
      stock: 42,
      minStock: 10,
      active: true,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      name: 'Refrigerante Coca-Cola 330ml',
      category: 'Bebidas',
      barcode: '5449000000996',
      price: 50,
      cost: 34,
      stock: 28,
      minStock: 8,
      active: true,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      name: 'Sumo Compal Manga 1L',
      category: 'Bebidas',
      barcode: '5601045123456',
      price: 135,
      cost: 98,
      stock: 5,
      minStock: 6,
      active: true,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      name: 'Arroz Mariana 1kg',
      category: 'Mercearia',
      barcode: '6002003001015',
      price: 95,
      cost: 72,
      stock: 36,
      minStock: 10,
      active: true,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      name: 'Açúcar Castanho Maragra 1kg',
      category: 'Mercearia',
      barcode: '6002003001022',
      price: 85,
      cost: 65,
      stock: 24,
      minStock: 8,
      active: true,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      name: 'Óleo Alimentar 1L',
      category: 'Mercearia',
      barcode: '6002003001039',
      price: 160,
      cost: 128,
      stock: 18,
      minStock: 6,
      active: true,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      name: 'Farinha de Milho Top Score 1kg',
      category: 'Mercearia',
      barcode: '6002003001046',
      price: 75,
      cost: 54,
      stock: 4,
      minStock: 8,
      active: true,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      name: 'Pão Francês (Unidade)',
      category: 'Padaria',
      barcode: '2000000000018',
      price: 15,
      cost: 9,
      stock: 55,
      minStock: 15,
      active: true,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      name: 'Leite Condensado 397g',
      category: 'Lacticínios',
      barcode: '6003004002011',
      price: 120,
      cost: 88,
      stock: 16,
      minStock: 5,
      active: true,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      name: 'Manteiga Rama 250g',
      category: 'Lacticínios',
      barcode: '6003004002028',
      price: 110,
      cost: 82,
      stock: 12,
      minStock: 5,
      active: true,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      name: 'Sabão em Pó Omo 500g',
      category: 'Higiene',
      barcode: '6004005003017',
      price: 145,
      cost: 108,
      stock: 14,
      minStock: 5,
      active: true,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      name: 'Biscoitos Maria 200g',
      category: 'Snacks',
      barcode: '6005006004014',
      price: 55,
      cost: 38,
      stock: 22,
      minStock: 6,
      active: true,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
  ];

  await db.transaction('rw', db.products, db.sales, db.settings, async () => {
    const productCount = await db.products.count();
    let seededIds: number[] = [];

    if (productCount === 0) {
      seededIds = (await db.products.bulkAdd(initialProducts as Product[], {
        allKeys: true,
      })) as number[];
    }

    const salesCount = await db.sales.count();
    if (salesCount === 0 && seededIds.length >= 6) {
      const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000).toISOString();
      const oneHourAgo = new Date(now.getTime() - 55 * 60 * 1000).toISOString();
      const twentyMinAgo = new Date(now.getTime() - 20 * 60 * 1000).toISOString();

      const sampleSales: Omit<Sale, 'id'>[] = [
        {
          receiptNumber: `REC-${todayCompact}-0001`,
          createdAt: twoHoursAgo,
          items: [
            {
              productId: seededIds[0],
              name: initialProducts[0].name,
              barcode: initialProducts[0].barcode,
              category: initialProducts[0].category,
              unitPrice: 45,
              unitCost: 28,
              quantity: 2,
              lineTotal: 90,
              lineCost: 56,
            },
            {
              productId: seededIds[7],
              name: initialProducts[7].name,
              barcode: initialProducts[7].barcode,
              category: initialProducts[7].category,
              unitPrice: 15,
              unitCost: 9,
              quantity: 4,
              lineTotal: 60,
              lineCost: 36,
            },
          ],
          subtotal: 150,
          discountType: 'fixed',
          discountValue: 0,
          discountAmount: 0,
          total: 150,
          totalCost: 92,
          profit: 58,
          paymentMethod: 'cash',
          amountReceived: 200,
          change: 50,
          status: 'completed',
        },
        {
          receiptNumber: `REC-${todayCompact}-0002`,
          createdAt: oneHourAgo,
          items: [
            {
              productId: seededIds[3],
              name: initialProducts[3].name,
              barcode: initialProducts[3].barcode,
              category: initialProducts[3].category,
              unitPrice: 95,
              unitCost: 72,
              quantity: 2,
              lineTotal: 190,
              lineCost: 144,
            },
            {
              productId: seededIds[5],
              name: initialProducts[5].name,
              barcode: initialProducts[5].barcode,
              category: initialProducts[5].category,
              unitPrice: 160,
              unitCost: 128,
              quantity: 1,
              lineTotal: 160,
              lineCost: 128,
            },
          ],
          subtotal: 350,
          discountType: 'fixed',
          discountValue: 10,
          discountAmount: 10,
          total: 340,
          totalCost: 272,
          profit: 68,
          paymentMethod: 'mpesa',
          amountReceived: 340,
          change: 0,
          paymentReference: 'MP2612228419',
          status: 'completed',
        },
        {
          receiptNumber: `REC-${todayCompact}-0003`,
          createdAt: twentyMinAgo,
          items: [
            {
              productId: seededIds[1],
              name: initialProducts[1].name,
              barcode: initialProducts[1].barcode,
              category: initialProducts[1].category,
              unitPrice: 50,
              unitCost: 34,
              quantity: 3,
              lineTotal: 150,
              lineCost: 102,
            },
            {
              productId: seededIds[11],
              name: initialProducts[11].name,
              barcode: initialProducts[11].barcode,
              category: initialProducts[11].category,
              unitPrice: 55,
              unitCost: 38,
              quantity: 2,
              lineTotal: 110,
              lineCost: 76,
            },
          ],
          subtotal: 260,
          discountType: 'fixed',
          discountValue: 0,
          discountAmount: 0,
          total: 260,
          totalCost: 178,
          profit: 82,
          paymentMethod: 'emola',
          amountReceived: 260,
          change: 0,
          paymentReference: 'EM862910442',
          status: 'completed',
        },
      ];

      await db.sales.bulkAdd(sampleSales as Sale[]);
    }

    await db.settings.put(DEFAULT_SETTINGS);
  });

  return (await db.settings.get('store')) ?? DEFAULT_SETTINGS;
}

export interface CheckoutInput {
  items: CartItem[];
  discountType: DiscountType;
  discountValue: number;
  paymentMethod: PaymentMethod;
  amountReceived: number;
  paymentReference?: string;
}

/**
 * Atomic transaction: validates live stock, decrements product stock,
 * increments receipt sequence, and saves the sale BEFORE printing.
 */
export async function completeSaleAtomic(input: CheckoutInput): Promise<Sale> {
  if (!input.items.length) {
    throw new Error('O carrinho está vazio.');
  }

  if (
    (input.paymentMethod === 'mpesa' || input.paymentMethod === 'emola') &&
    (!input.paymentReference || !input.paymentReference.trim())
  ) {
    throw new Error('Informe a referência da transacção para M-Pesa ou e-Mola.');
  }

  return db.transaction('rw', db.products, db.sales, db.settings, async () => {
    const now = new Date();
    const isoNow = now.toISOString();
    const saleItems: SaleItem[] = [];
    let subtotal = 0;
    let totalCost = 0;

    // 1. Validate live stock and prepare decrements
    const productsToUpdate: Product[] = [];
    for (const cartItem of input.items) {
      const product = await db.products.get(cartItem.productId);
      if (!product) {
        throw new Error(`Produto "${cartItem.name}" não encontrado na base de dados.`);
      }
      if (cartItem.quantity <= 0) {
        throw new Error(`Quantidade inválida para "${product.name}".`);
      }
      if (product.stock < cartItem.quantity) {
        throw new Error(
          `Stock insuficiente para "${product.name}". Disponível: ${product.stock} un.`,
        );
      }

      const lineTotal = roundMoney(product.price * cartItem.quantity);
      const lineCost = roundMoney(product.cost * cartItem.quantity);
      subtotal = roundMoney(subtotal + lineTotal);
      totalCost = roundMoney(totalCost + lineCost);

      saleItems.push({
        productId: product.id!,
        name: product.name,
        barcode: product.barcode,
        category: product.category,
        unitPrice: product.price,
        unitCost: product.cost,
        quantity: cartItem.quantity,
        lineTotal,
        lineCost,
      });

      productsToUpdate.push({
        ...product,
        stock: product.stock - cartItem.quantity,
        updatedAt: isoNow,
      });
    }

    // 2. Compute discount & total
    let discountAmount = 0;
    const rawDiscount = Math.max(0, input.discountValue || 0);
    if (input.discountType === 'percent') {
      const clampedPct = Math.min(100, rawDiscount);
      discountAmount = roundMoney((subtotal * clampedPct) / 100);
    } else {
      discountAmount = roundMoney(Math.min(subtotal, rawDiscount));
    }

    const total = roundMoney(Math.max(0, subtotal - discountAmount));
    const profit = roundMoney(total - totalCost);

    const amountReceived =
      input.paymentMethod === 'cash' ? roundMoney(input.amountReceived) : total;

    if (input.paymentMethod === 'cash' && amountReceived < total) {
      throw new Error('O valor recebido em dinheiro é inferior ao total da venda.');
    }

    const change =
      input.paymentMethod === 'cash' ? roundMoney(Math.max(0, amountReceived - total)) : 0;

    // 3. Increment receipt counter
    const settings = (await db.settings.get('store')) ?? DEFAULT_SETTINGS;
    const nextCounter = (settings.receiptCounter || 0) + 1;
    const compactDate = toLocalDateInputValue(now).replace(/-/g, '');
    const receiptNumber = `REC-${compactDate}-${String(nextCounter).padStart(4, '0')}`;

    // 4. Write all product stock updates + settings + sale in ONE transaction
    await db.products.bulkPut(productsToUpdate);
    await db.settings.put({
      ...settings,
      receiptCounter: nextCounter,
    });

    const newSale: Sale = {
      receiptNumber,
      createdAt: isoNow,
      items: saleItems,
      subtotal,
      discountType: input.discountType,
      discountValue: rawDiscount,
      discountAmount,
      total,
      totalCost,
      profit,
      paymentMethod: input.paymentMethod,
      amountReceived,
      change,
      paymentReference:
        input.paymentMethod === 'cash' ? undefined : input.paymentReference?.trim(),
      status: 'completed',
    };

    const id = await db.sales.add(newSale);
    return {...newSale, id};
  });
}

/**
 * Atomic void: never deletes a sale. Marks it as voided with mandatory reason
 * and restores product stock in the same transaction.
 */
export async function voidSaleAtomic(saleId: number, reason: string): Promise<Sale> {
  const cleanReason = reason.trim();
  if (!cleanReason) {
    throw new Error('Indique o motivo da anulação.');
  }

  return db.transaction('rw', db.sales, db.products, async () => {
    const sale = await db.sales.get(saleId);
    if (!sale) {
      throw new Error('Venda não encontrada.');
    }
    if (sale.status === 'voided') {
      throw new Error('Esta venda já foi anulada.');
    }

    const isoNow = new Date().toISOString();

    for (const item of sale.items) {
      const product = await db.products.get(item.productId);
      if (product) {
        await db.products.update(product.id!, {
          stock: product.stock + item.quantity,
          updatedAt: isoNow,
        });
      }
    }

    const updatedSale: Sale = {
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
  const [products, sales, existingSettings] = await Promise.all([
    db.products.toArray(),
    db.sales.toArray(),
    db.settings.get('store'),
  ]);

  const now = new Date().toISOString();
  const updatedSettings: StoreSettings = {
    ...(existingSettings ?? DEFAULT_SETTINGS),
    lastBackupAt: now,
  };

  await db.settings.put(updatedSettings);

  return {
    app: 'caixa-verde-pdv',
    version: 1,
    exportedAt: now,
    settings: updatedSettings,
    products,
    sales,
  };
}

export function validateBackupPayload(raw: unknown): BackupPayload {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Ficheiro JSON inválido.');
  }
  const obj = raw as Record<string, unknown>;
  if (obj.app !== 'caixa-verde-pdv') {
    throw new Error('Este ficheiro não é uma cópia de segurança do Caixa Verde PDV.');
  }
  if (!Array.isArray(obj.products) || !Array.isArray(obj.sales)) {
    throw new Error('A cópia de segurança está incompleta (faltam produtos ou vendas).');
  }
  if (!obj.settings || typeof obj.settings !== 'object') {
    throw new Error('A cópia de segurança não contém definições válidas.');
  }
  return raw as BackupPayload;
}

export async function importFullBackup(payload: BackupPayload): Promise<void> {
  const validated = validateBackupPayload(payload);
  await db.transaction('rw', db.products, db.sales, db.settings, async () => {
    await db.products.clear();
    await db.sales.clear();
    await db.settings.clear();

    if (validated.products.length > 0) {
      await db.products.bulkPut(validated.products);
    }
    if (validated.sales.length > 0) {
      await db.sales.bulkPut(validated.sales);
    }
    await db.settings.put({
      ...DEFAULT_SETTINGS,
      ...validated.settings,
      id: 'store',
      seeded: true,
    });
  });
}

export function shouldShowDailyBackupReminder(settings?: StoreSettings): boolean {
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
