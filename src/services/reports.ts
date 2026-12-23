import type {PaymentMethod, ReportPeriod, Sale} from '../types/pos';
import {roundMoney, toLocalDateInputValue} from '../utils/format';

export interface PaymentBreakdownRow {
  method: PaymentMethod;
  count: number;
  total: number;
  percentage: number;
}

export interface TopProductRow {
  productId: number;
  name: string;
  category: string;
  quantity: number;
  revenue: number;
  cost: number;
  profit: number;
}

export interface ReportSummary {
  startDate: Date;
  endDate: Date;
  periodLabel: string;
  salesCount: number;
  voidedCount: number;
  voidedTotal: number;
  subtotal: number;
  discounts: number;
  revenue: number;
  cost: number;
  profit: number;
  marginPercent: number;
  averageTicket: number;
  itemsSold: number;
  paymentBreakdown: PaymentBreakdownRow[];
  topProducts: TopProductRow[];
}

export function getPeriodBounds(
  period: ReportPeriod,
  customStart: string,
  customEnd: string,
): {startDate: Date; endDate: Date; label: string} {
  const now = new Date();
  const startOfDay = (d: Date) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
  const endOfDay = (d: Date) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

  if (period === 'day') {
    return {
      startDate: startOfDay(now),
      endDate: endOfDay(now),
      label: `Hoje (${toLocalDateInputValue(now).split('-').reverse().join('/')})`,
    };
  }

  if (period === 'week') {
    const start = new Date(now);
    const day = start.getDay(); // 0=Sun..6=Sat
    const diffToMonday = day === 0 ? 6 : day - 1;
    start.setDate(start.getDate() - diffToMonday);
    return {
      startDate: startOfDay(start),
      endDate: endOfDay(now),
      label: 'Esta Semana',
    };
  }

  if (period === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return {
      startDate: startOfDay(start),
      endDate: endOfDay(now),
      label: 'Este Mês',
    };
  }

  // custom
  const parseLocal = (val: string, fallback: Date) => {
    if (!val) return fallback;
    const [y, m, d] = val.split('-').map(Number);
    if (!y || !m || !d) return fallback;
    return new Date(y, m - 1, d);
  };

  const s = startOfDay(parseLocal(customStart, now));
  const e = endOfDay(parseLocal(customEnd, now));
  const [finalStart, finalEnd] = s <= e ? [s, e] : [startOfDay(e), endOfDay(s)];

  const fmt = (d: Date) => toLocalDateInputValue(d).split('-').reverse().join('/');
  return {
    startDate: finalStart,
    endDate: finalEnd,
    label: `${fmt(finalStart)} a ${fmt(finalEnd)}`,
  };
}

export function buildReportSummary(
  allSales: Sale[],
  period: ReportPeriod,
  customStart: string,
  customEnd: string,
): ReportSummary {
  const {startDate, endDate, label} = getPeriodBounds(period, customStart, customEnd);
  const startMs = startDate.getTime();
  const endMs = endDate.getTime();

  const inRange = allSales.filter((sale) => {
    const t = new Date(sale.createdAt).getTime();
    return t >= startMs && t <= endMs;
  });

  const completed = inRange.filter((s) => s.status === 'completed');
  const voided = inRange.filter((s) => s.status === 'voided');

  let subtotal = 0;
  let discounts = 0;
  let revenue = 0;
  let cost = 0;
  let profit = 0;
  let itemsSold = 0;

  const paymentMap: Record<PaymentMethod, {count: number; total: number}> = {
    cash: {count: 0, total: 0},
    mpesa: {count: 0, total: 0},
    emola: {count: 0, total: 0},
  };

  const productMap = new Map<string, TopProductRow>();

  for (const sale of completed) {
    subtotal = roundMoney(subtotal + sale.subtotal);
    discounts = roundMoney(discounts + sale.discountAmount);
    revenue = roundMoney(revenue + sale.total);
    cost = roundMoney(cost + sale.totalCost);
    profit = roundMoney(profit + sale.profit);

    paymentMap[sale.paymentMethod].count += 1;
    paymentMap[sale.paymentMethod].total = roundMoney(
      paymentMap[sale.paymentMethod].total + sale.total,
    );

    // Proportional discount factor per line so product profit reflects actual realized revenue
    const discountRatio = sale.subtotal > 0 ? sale.total / sale.subtotal : 1;

    for (const item of sale.items) {
      itemsSold += item.quantity;
      const key = `${item.productId}::${item.name}`;
      const lineNetRevenue = roundMoney(item.lineTotal * discountRatio);
      const lineProfit = roundMoney(lineNetRevenue - item.lineCost);
      const existing = productMap.get(key);
      if (existing) {
        existing.quantity += item.quantity;
        existing.revenue = roundMoney(existing.revenue + lineNetRevenue);
        existing.cost = roundMoney(existing.cost + item.lineCost);
        existing.profit = roundMoney(existing.profit + lineProfit);
      } else {
        productMap.set(key, {
          productId: item.productId,
          name: item.name,
          category: item.category,
          quantity: item.quantity,
          revenue: lineNetRevenue,
          cost: item.lineCost,
          profit: lineProfit,
        });
      }
    }
  }

  const voidedTotal = roundMoney(voided.reduce((acc, s) => acc + s.total, 0));
  const marginPercent = revenue > 0 ? roundMoney((profit / revenue) * 100) : 0;
  const averageTicket = completed.length > 0 ? roundMoney(revenue / completed.length) : 0;

  const methods: PaymentMethod[] = ['cash', 'mpesa', 'emola'];
  const paymentBreakdown: PaymentBreakdownRow[] = methods.map((method) => {
    const entry = paymentMap[method];
    return {
      method,
      count: entry.count,
      total: entry.total,
      percentage: revenue > 0 ? roundMoney((entry.total / revenue) * 100) : 0,
    };
  });

  const topProducts = Array.from(productMap.values()).sort(
    (a, b) => b.quantity - a.quantity || b.revenue - a.revenue,
  );

  return {
    startDate,
    endDate,
    periodLabel: label,
    salesCount: completed.length,
    voidedCount: voided.length,
    voidedTotal,
    subtotal,
    discounts,
    revenue,
    cost,
    profit,
    marginPercent,
    averageTicket,
    itemsSold,
    paymentBreakdown,
    topProducts,
  };
}
