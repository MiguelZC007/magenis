import { ProductCard } from './product-card';
import { getLocale, getTranslations } from 'next-intl/server';
import type { Product } from '@magenis/api-contract';
import { Link } from '@/i18n/navigation';
import { AddProduct } from '@/features/cart/add-product';
import { money } from '@/lib/money';

export async function ProductGrid({
  products,
  related = false,
}: Readonly<{
  products: Product[];
  related?: boolean;
}>) {
  const locale = await getLocale();
  const states = await getTranslations('states');
  const Heading = related ? 'h3' : 'h2';
  return (
    <div className="grid">
      {products.map((product, index) => (
        <ProductCard
          key={JSON.stringify([product.id, product.images])}
          href={'/products/' + product.slug}
          name={product.name}
          images={product.images}
          eager={!related && index === 0}
          sizes={
            related
              ? '(max-width:720px) 45vw, (max-width:1440px) 23vw, 315px'
              : '(max-width:720px) 45vw, (max-width:959px) 24vw, (max-width:1440px) 18vw, 250px'
          }
        >
          <Link href={'/products/' + product.slug}>
            <div className="caption">
              <small>{product.category.name}</small>
              <small>{states(product.state)}</small>
            </div>
            <Heading>{product.name}</Heading>
          </Link>
          <div className="product-purchase">
            <span className="money">{money(product.price, locale)}</span>
            <AddProduct
              iconOnly
              product={{
                id: product.id,
                name: product.name,
                price: product.price,
                canAdd: product.canAdd,
              }}
            />
          </div>
        </ProductCard>
      ))}
    </div>
  );
}
