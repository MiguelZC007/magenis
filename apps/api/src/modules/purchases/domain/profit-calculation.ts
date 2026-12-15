import type { ProfitReport, ProfitTotals } from '@magenis/api-contract';

interface Purchase {
  id: string;
  number: number;
  purchaseDate: Date;
  cost: number;
  lines: { received: number }[];
}

interface Expense {
  date: Date;
  lotId: string | null;
  amount: number;
}

interface Origin {
  productId: string;
  lotLine: { lotId: string } | null;
  unitCost: number | null;
  quantity: number;
}

interface Sale {
  createdAt: Date;
  discountAmount: number;
  quotation: {
    lines: { productId: string; price: number; quantity: number; discountAmount: number }[];
  };
  stockSources: Origin[];
}

interface Range {
  gte?: Date;
  lt?: Date;
}

function inRange(date: Date, range: Range) {
  return (!range.gte || date >= range.gte) && (!range.lt || date < range.lt);
}

function totals(): ProfitTotals {
  return {
    sales: 0,
    investment: 0,
    expenses: 0,
    soldCost: 0,
    salesWithUnknownCost: 0,
    unitsWithUnknownCost: 0,
    balance: 0,
    profit: 0,
  };
}

function result(values: ProfitTotals): ProfitTotals {
  const { sales, investment, expenses, soldCost, salesWithUnknownCost } = values;
  return {
    ...values,
    balance: sales - investment - expenses,
    profit: sales - salesWithUnknownCost - soldCost - expenses,
  };
}

function proportional(total: number, weights: number[]) {
  const sum = weights.reduce((all, value) => all + BigInt(value), 0n);
  if (sum === 0n) return weights.map(() => 0);

  const shares = weights.map((weight, index) => {
    const part = BigInt(total) * BigInt(weight);
    return { index, value: Number(part / sum), remainder: part % sum };
  });
  const leftover = total - shares.reduce((all, share) => all + share.value, 0);
  shares
    .toSorted((a, b) => Number(b.remainder - a.remainder) || a.index - b.index)
    .slice(0, leftover)
    .forEach((share) => {
      share.value++;
    });

  return shares.map(({ value }) => value);
}

const roundedCost = (cost: number, sold: number, received: number) =>
  Number((2n * BigInt(cost) * BigInt(sold) + BigInt(received)) / (2n * BigInt(received)));

class LotAmounts {
  readonly values = totals();
  readonly units: number;
  lifetimeSales = 0;
  lifetimeExpenses = 0;
  private unitsSold = 0;

  constructor(
    readonly lot: Purchase,
    inPeriod: boolean,
  ) {
    this.units = lot.lines.reduce((sum, line) => sum + line.received, 0);
    if (inPeriod) this.values.investment = lot.cost;
  }

  sale(quantity: number, net: number, inPeriod: boolean) {
    this.lifetimeSales += net;
    // Use the change in cumulative cost so rounding reconciles across periods.
    const before = roundedCost(this.lot.cost, this.unitsSold, this.units);
    this.unitsSold += quantity;
    const cost = roundedCost(this.lot.cost, this.unitsSold, this.units) - before;
    if (inPeriod) {
      this.values.sales += net;
      this.values.soldCost += cost;
    }
    return cost;
  }

  recovery() {
    const recoveryTarget = this.lot.cost + this.lifetimeExpenses;
    return {
      ...result(this.values),
      lotId: this.lot.id,
      lotNumber: this.lot.number,
      recovered: this.lifetimeSales,
      recoveryTarget,
      pending: Math.max(0, recoveryTarget - this.lifetimeSales),
    };
  }
}

function recordSale(
  sale: Sale,
  inPeriod: boolean,
  totals: ProfitTotals,
  lots: Map<string, LotAmounts>,
  featuredLots: Set<string>,
) {
  const lines = sale.quotation.lines;
  const netBeforeSaleDiscount = lines.map(
    (line) => line.price * line.quantity - line.discountAmount,
  );
  const discounts = proportional(sale.discountAmount, netBeforeSaleDiscount);
  const originsByProduct = new Map<string, Origin[]>();
  for (const origin of sale.stockSources) {
    const group = originsByProduct.get(origin.productId) ?? [];
    group.push(origin);
    originsByProduct.set(origin.productId, group);
  }
  lines.forEach((line, index) => {
    const net = netBeforeSaleDiscount[index]! - discounts[index]!;
    const origins = originsByProduct.get(line.productId) ?? [
      { productId: line.productId, lotLine: null, unitCost: null, quantity: line.quantity },
    ];
    const shares = proportional(
      net,
      origins.map((origin) => origin.quantity),
    );
    origins.forEach((origin, originIndex) => {
      const share = shares[originIndex]!;
      const lot = origin.lotLine && lots.get(origin.lotLine.lotId);
      const directCost = origin.unitCost === null ? null : origin.unitCost * origin.quantity;
      const cost = lot ? lot.sale(origin.quantity, share, inPeriod) : directCost;
      if (!inPeriod) return;
      if (lot) featuredLots.add(lot.lot.id);
      totals.sales += share;
      if (cost === null) {
        totals.salesWithUnknownCost += share;
        totals.unitsWithUnknownCost += origin.quantity;
      } else {
        totals.soldCost += cost;
      }
    });
  });
}

export function calculateProfit(
  purchases: Purchase[],
  expenses: Expense[],
  sales: Sale[],
  calendar: Range,
  bolivia: Range,
): ProfitReport {
  const overall = totals();
  const featuredLots = new Set<string>();
  const lots = new Map(
    purchases.map((lot) => {
      const inPeriod = inRange(lot.purchaseDate, calendar);
      if (inPeriod) {
        overall.investment += lot.cost;
        featuredLots.add(lot.id);
      }
      return [lot.id, new LotAmounts(lot, inPeriod)];
    }),
  );

  for (const { lotId, date, amount } of expenses) {
    const inPeriod = inRange(date, calendar);
    const lot = lotId && lots.get(lotId);
    if (lot) {
      lot.lifetimeExpenses += amount;
      if (inPeriod) {
        lot.values.expenses += amount;
        featuredLots.add(lotId);
      }
    }
    if (inPeriod) overall.expenses += amount;
  }

  for (const sale of sales) {
    recordSale(sale, inRange(sale.createdAt, bolivia), overall, lots, featuredLots);
  }
  return {
    ...result(overall),
    lots: [...featuredLots]
      .map((id) => lots.get(id)!.recovery())
      .sort((a, b) => b.lotNumber - a.lotNumber),
  };
}
