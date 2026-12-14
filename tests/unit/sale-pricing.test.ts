import { expect, it } from 'vitest';
import { MAX_SALE_AMOUNT, priceSale, type SaleLineInput } from '../../packages/api-contract/src';

const item = { productId: 'product', quantity: 3, unitPrice: 5_000 };

it('rechaza un descuento global mayor al subtotal de la venta', () => {
  expect(priceSale({ items: [item], discount: { kind: 'FIXED', value: 15_001 } })).toBeNull();
});

it.each<Partial<SaleLineInput>>([
  { quantity: 0 },
  { quantity: 1.2 },
  { unitPrice: -1 },
  { unitPrice: 0.1 },
  { quantity: 2, unitPrice: MAX_SALE_AMOUNT },
  { discount: { kind: 'FIXED', value: 15_001 } },
  { discount: { kind: 'FIXED', value: -1 } },
  { discount: { kind: 'FIXED', value: 1.2 } },
  { discount: { kind: 'PERCENT', value: 10_001 } },
])('rejects invalid line amounts %j', (overrides) => {
  expect(priceSale({ items: [{ ...item, ...overrides }] })).toBeNull();
});

it('rounds a percentage on each discounted line before summing the sale', () => {
  const first = { ...item, quantity: 1, unitPrice: 101 };
  const second = { ...first, productId: 'other' };
  const discount = { kind: 'PERCENT', value: 5_000 } as const;
  const perProduct = priceSale({
    items: [
      { ...first, discount },
      { ...second, discount },
    ],
  });
  expect(perProduct?.amounts).toEqual({ subtotal: 202, discountAmount: 102, total: 100 });
  const perSale = priceSale({ items: [first, second], discount });
  expect(perSale?.amounts).toEqual({ subtotal: 202, discountAmount: 101, total: 101 });
});

it('accepts a full discount and rejects combining the two levels', () => {
  const discount = { kind: 'FIXED', value: 15_000 } as const;
  expect(priceSale({ items: [item], discount })?.amounts.total).toBe(0);
  expect(priceSale({ items: [{ ...item, discount }], discount })).toBeNull();
  expect(priceSale({ items: [] })).toBeNull();
});
