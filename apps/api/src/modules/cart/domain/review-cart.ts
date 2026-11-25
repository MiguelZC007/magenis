import type { CartReview, Selection, CartLine } from '@magenis/api-contract';
import { BusinessError } from '../../shared/business-error.js';
export interface PricedProduct {
  id: string;
  name: string;
  stock: number;
  price: number;
  active: boolean;
}
export function reviewCart(selection: Selection[], products: PricedProduct[]): CartReview {
  const byId = new Map(products.map((product) => [product.id, product]));
  if (new Set(selection.map((item) => item.productId)).size !== selection.length)
    throw new BusinessError('INVALID_INPUT', 400);
  const lines = selection.map((item): CartLine => {
    const product = byId.get(item.productId);
    const availableStock = product?.active ? product.stock : 0;
    const price = product?.active ? product.price : 0;
    const issue = !availableStock
      ? 'UNAVAILABLE'
      : availableStock < item.quantity
        ? 'INSUFFICIENT_STOCK'
        : price !== item.expectedPrice
          ? 'PRICE_CHANGED'
          : null;
    return {
      ...item,
      price,
      availableStock,
      name: product?.active ? product.name : '',
      subtotal: !availableStock || availableStock < item.quantity ? 0 : price * item.quantity,
      issue,
    };
  });
  return {
    lines,
    total: lines.reduce((sum, line) => sum + line.subtotal, 0),
    canSubmit: lines.length > 0 && lines.every((line) => !line.issue),
  };
}
