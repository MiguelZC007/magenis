import type { CartLine, CartReview, Selection } from '@magenis/api-contract';
import { type CatalogPrice, currentPrice } from '../../catalog/domain/pricing.js';
import { BusinessError } from '../../shared/business-error.js';
export interface PricedProduct extends CatalogPrice {
  id: string;
  name: string;
  image: string;
  slug: string;
  stock: number;
  active: boolean;
}
export function reviewCart(selection: Selection[], products: PricedProduct[]): CartReview {
  const byId = new Map(products.map((product) => [product.id, product]));
  if (new Set(selection.map((item) => item.productId)).size !== selection.length)
    throw new BusinessError('INVALID_INPUT', 400);
  const now = Date.now();
  const lines = selection.map((item): CartLine => {
    const product = byId.get(item.productId);
    const availableStock = product?.active ? product.stock : 0;
    const { price, originalPrice } = product?.active ? currentPrice(product, now) : { price: 0 };
    let issue: CartLine['issue'] = null;
    if (!availableStock) issue = 'UNAVAILABLE';
    else if (availableStock < item.quantity) issue = 'INSUFFICIENT_STOCK';
    else if (price !== item.expectedPrice) issue = 'PRICE_CHANGED';
    return {
      ...item,
      price,
      ...(originalPrice !== undefined && { originalPrice }),
      availableStock,
      name: product?.active ? product.name : '',
      ...(product?.active && { image: product.image, slug: product.slug }),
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
