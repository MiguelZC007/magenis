import { appliedDiscount, type SaleDiscount } from './sales.js';

export interface DiscountInput extends SaleDiscount {
  name: string;
  active: boolean;
  startsAt: string | null;
  endsAt: string | null;
}

export interface Discount extends DiscountInput {
  id: string;
  revision: number;
  productIds: string[];
}

export function offerPrice(price: number, discount: SaleDiscount) {
  const savings = appliedDiscount(price, discount);
  return savings && savings < price ? price - savings : null;
}

export function discountStatus(
  discount: { active: boolean; startsAt: string | Date | null; endsAt: string | Date | null },
  now: number,
) {
  if (!discount.active) return 'inactive';
  if (discount.startsAt && new Date(discount.startsAt).getTime() > now) return 'scheduled';
  if (discount.endsAt && new Date(discount.endsAt).getTime() <= now) return 'ended';
  return 'active';
}
