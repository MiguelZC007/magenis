import type { Product, ProductState } from '@magenis/api-contract';
import { AddProduct } from '@/features/cart/add-product';
import { Link } from '@/i18n/navigation';
import { money } from '@/lib/money';
import { ProductCard } from './product-card';

export function ProductGridView({
  products,
  related = false,
  locale,
  stateLabels,
}: Readonly<{
  products: Product[];
  related?: boolean;
  locale: string;
  stateLabels: Record<ProductState, string>;
}>) {
  const Heading = related ? 'h3' : 'h2';
  return (
    <div className="grid">
      {products.map((product, index) => (
        <ProductCard
          key={JSON.stringify([product.id, product.images])}
          href={'/products/' + product.slug}
          name={product.name}
          images={product.images}
          sold={product.state === 'SOLD'}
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
              <small>{stateLabels[product.state]}</small>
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
