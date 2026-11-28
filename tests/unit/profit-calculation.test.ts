import { expect, it } from 'vitest';
import { calculateProfit } from '../../apps/api/src/modules/purchases/domain/profit-calculation';

const date = (day: number) => new Date(Date.UTC(2026, 10, day));
const week = { gte: date(10), lt: date(17) };
const lot = { id: 'lot', number: 7, purchaseDate: date(1), cost: 100, lines: [{ received: 3 }] };

function sale(day: number, amount: number, discountAmount = 0) {
  return {
    createdAt: date(day),
    discountAmount: 0,
    quotation: { lines: [{ productId: 'coat', price: amount, quantity: 1, discountAmount }] },
    stockSources: [{ productId: 'coat', unitCost: null, quantity: 1, lotLine: { lotId: 'lot' } }],
  };
}

it('attributes the entire purchase cost across sales with exact rounding across periods', () => {
  const sales = [sale(5, 200), sale(10, 90), sale(17, 50, 50)];
  const full = calculateProfit([lot], [], sales, {}, {});
  expect(full).toMatchObject({ soldCost: 100, sales: 290, investment: 100, profit: 190 });
  const filtered = calculateProfit(
    [lot],
    [{ date: date(16), lotId: 'lot', amount: 20 }],
    sales,
    week,
    week,
  );
  expect(filtered).toMatchObject({
    sales: 90,
    investment: 0,
    soldCost: 34,
    expenses: 20,
    profit: 36,
    balance: 70,
  });
  expect(filtered.lots[0]).toMatchObject({ recovered: 290, recoveryTarget: 120, pending: 0 });
});

it('allocates discounts to mixed origins and reports uncosted units even on a fully discounted sale', () => {
  const mixed = {
    createdAt: date(10),
    discountAmount: 1,
    quotation: {
      lines: [
        { productId: 'a', price: 2, quantity: 2, discountAmount: 0 },
        { productId: 'b', price: 2, quantity: 1, discountAmount: 0 },
      ],
    },
    stockSources: [
      { productId: 'a', quantity: 1, unitCost: 1, lotLine: null },
      { productId: 'a', quantity: 1, unitCost: null, lotLine: null },
    ],
  };
  const free = {
    ...mixed,
    discountAmount: 0,
    quotation: { lines: [{ productId: 'gift', price: 10, quantity: 1, discountAmount: 10 }] },
    stockSources: [],
  };
  expect(calculateProfit([], [], [mixed, free], week, week)).toMatchObject({
    sales: 5,
    soldCost: 1,
    salesWithUnknownCost: 3,
    unitsWithUnknownCost: 3,
    profit: 1,
  });
});
