import { type ManualSaleDetails, saleAmounts, sumSaleAmounts } from '@magenis/api-contract';
import type { QuoteLine } from '../../../../generated/prisma/client.js';

export function manualSaleDetails(
  records: readonly Pick<
    QuoteLine,
    'productId' | 'name' | 'quantity' | 'price' | 'discountAmount' | 'originalPrice'
  >[],
  saleDiscount: number,
): ManualSaleDetails {
  const lines = records.map(
    ({ productId, name, quantity, price, discountAmount, originalPrice }) => ({
      ...(originalPrice != null && { originalPrice }),
      productId,
      name,
      quantity,
      unitPrice: price,
      ...saleAmounts(quantity * price, discountAmount),
    }),
  );
  return { ...sumSaleAmounts(lines, saleDiscount), lines };
}
