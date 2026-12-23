export type PaymentMethod = 'cash' | 'mpesa' | 'emola';

export type SaleStatus = 'completed' | 'voided';

export type DiscountType = 'fixed' | 'percent';

export interface Product {
  id?: number;
  name: string;
  category: string;
  barcode: string;
  price: number;
  cost: number;
  stock: number;
  minStock: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CartItem {
  productId: number;
  name: string;
  barcode: string;
  category: string;
  unitPrice: number;
  unitCost: number;
  quantity: number;
  maxStock: number;
}

export interface SaleItem {
  productId: number;
  name: string;
  barcode: string;
  category: string;
  unitPrice: number;
  unitCost: number;
  quantity: number;
  lineTotal: number;
  lineCost: number;
}

export interface Sale {
  id?: number;
  receiptNumber: string;
  createdAt: string;
  items: SaleItem[];
  subtotal: number;
  discountType: DiscountType;
  discountValue: number;
  discountAmount: number;
  total: number;
  totalCost: number;
  profit: number;
  paymentMethod: PaymentMethod;
  amountReceived: number;
  change: number;
  paymentReference?: string;
  status: SaleStatus;
  voidReason?: string;
  voidedAt?: string;
}

export interface StoreSettings {
  id: string; // singleton 'store'
  storeName: string;
  nuit: string;
  address: string;
  phone: string;
  receiptFooter: string;
  receiptCounter: number;
  lastBackupAt: string | null;
  backupReminderDismissedDate: string | null;
  lastPrinterName: string | null;
  seeded: boolean;
}

export interface BackupPayload {
  app: 'caixa-verde-pdv';
  version: number;
  exportedAt: string;
  settings: StoreSettings;
  products: Product[];
  sales: Sale[];
}

export type AppSection = 'pos' | 'products' | 'history' | 'reports' | 'settings';

export type ReportPeriod = 'day' | 'week' | 'month' | 'custom';
