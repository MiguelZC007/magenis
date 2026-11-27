import { getLocale, getTranslations } from 'next-intl/server';
import type { Product } from '@magenis/api-contract';
import { ProductGridView } from './product-grid-view';

export async function ProductGrid({
  products,
  related = false,
}: Readonly<{ products: Product[]; related?: boolean }>) {
  const locale = await getLocale();
  const states = await getTranslations('states');
  return (
    <ProductGridView
      products={products}
      related={related}
      locale={locale}
      stateLabels={{
        AVAILABLE: states('AVAILABLE'),
        IN_QUOTATION: states('IN_QUOTATION'),
        SOLD: states('SOLD'),
      }}
    />
  );
}
