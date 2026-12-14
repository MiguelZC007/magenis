import { discountStatus, offerPrice, type SaleDiscount } from '@magenis/api-contract';
import { BusinessError } from '../../shared/business-error.js';

export interface CatalogPrice {
  price: number;
  discount?:
    | (SaleDiscount & { active: boolean; startsAt: Date | null; endsAt: Date | null })
    | null;
}

export function validOffer(price: number, discount: SaleDiscount) {
  const final = offerPrice(price, discount);
  if (final === null) throw new BusinessError('INVALID_OFFER_PRICE');
  return final;
}

export function currentPrice({ price, discount }: CatalogPrice, now: number) {
  if (!discount || discountStatus(discount, now) !== 'active') return { price };
  const { kind, value } = discount;
  return { price: validOffer(price, discount), originalPrice: price, discount: { kind, value } };
}
