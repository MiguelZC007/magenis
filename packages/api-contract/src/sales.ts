import type { StockOrigin } from './purchases.js';

export const MAX_SALE_AMOUNT = 2_147_483_647;

export interface SaleCustomer {
  id: string;
  name: string;
  phone: string;
}

export interface CreateSaleCustomer {
  name: string;
  phone: string;
  password: string;
}

export const SALE_DISCOUNT_KINDS = ['FIXED', 'PERCENT'] as const;

export interface SaleDiscount {
  kind: (typeof SALE_DISCOUNT_KINDS)[number];
  /** Centavos for a fixed discount, hundredths of a percent for a percentage. */
  value: number;
}

export interface SaleLineInput {
  originalPrice?: number;
  productId: string;
  quantity: number;
  unitPrice: number;
  origins?: StockOrigin[];
  discount?: SaleDiscount;
}

export interface SalePricingInput {
  items: SaleLineInput[];
  discount?: SaleDiscount;
}

export interface ManualSaleRequest extends SalePricingInput {
  requestId: string;
  customerId: string;
}

export interface SaleAmounts {
  subtotal: number;
  discountAmount: number;
  total: number;
}

export interface ManualSaleResult extends SaleAmounts {
  id: string;
}

export interface ManualSaleDetails extends SaleAmounts {
  lines: (SaleAmounts & {
    productId: string;
    name: string;
    quantity: number;
    unitPrice: number;
    originalPrice?: number;
  })[];
}

export function saleAmounts(subtotal: number, discountAmount: number): SaleAmounts {
  return { subtotal, discountAmount, total: subtotal - discountAmount };
}

export function sumSaleAmounts(lines: readonly SaleAmounts[], saleDiscount: number): SaleAmounts {
  const subtotal = lines.reduce((sum, line) => sum + line.subtotal, 0);
  const lineDiscounts = lines.reduce((sum, line) => sum + line.discountAmount, 0);
  return saleAmounts(subtotal, lineDiscounts + saleDiscount);
}

export function appliedDiscount(base: number, discount?: SaleDiscount) {
  if (!discount) return 0;
  const { kind, value } = discount;
  if (!Number.isInteger(value) || value < 0) return null;
  if (kind === 'FIXED' && value <= base) return value;
  if (kind === 'PERCENT' && value <= 10_000) return Math.floor((base * value + 5_000) / 10_000);
  return null;
}

export function priceSale({ items, discount }: SalePricingInput) {
  if (!items.length || (discount && items.some((line) => line.discount))) return null;
  const lines: (SaleLineInput & SaleAmounts)[] = [];
  let subtotal = 0;
  for (const item of items) {
    if (
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      !Number.isInteger(item.unitPrice) ||
      item.unitPrice < 0
    )
      return null;
    const base = item.quantity * item.unitPrice;
    subtotal += base;
    if (subtotal > MAX_SALE_AMOUNT) return null;
    const amount = appliedDiscount(base, item.discount);
    if (amount === null) return null;
    lines.push({ ...item, ...saleAmounts(base, amount) });
  }
  const saleDiscount = appliedDiscount(subtotal, discount);
  if (saleDiscount === null) return null;
  return { lines, saleDiscount, amounts: sumSaleAmounts(lines, saleDiscount) };
}
