'use client';
import { useState } from 'react';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import { StoreIcon } from '@/components/store-icon';
import { useTranslations } from 'next-intl';
import { API_ENDPOINTS, type Product, type CartReview } from '@magenis/api-contract';
import { request, ApiError } from '@/lib/api/request';
import { Link } from '@/i18n/navigation';
import { Feedback } from '@/components/feedback';
import { loadCart, saveCart } from './selection';
type CartProduct = Pick<Product, 'id' | 'price' | 'canAdd' | 'name'>;

// Multiple catalog cards can be clicked before the previous stock review finishes.
let pendingAddition = Promise.resolve();
function enqueueAddition(product: CartProduct) {
  const addition = pendingAddition.then(async () => {
    const items = loadCart().items;
    const existing = items.find((line) => line.productId === product.id);
    if (existing) existing.quantity++;
    else items.push({ productId: product.id, expectedPrice: product.price, quantity: 1 });
    const review = await request<CartReview>(API_ENDPOINTS.cart.review, { body: { items } });
    const line = review.lines.find((item) => item.productId === product.id);
    if (!line) throw new ApiError('UNAVAILABLE', 409);
    if (line.issue && line.issue !== 'PRICE_CHANGED') throw new ApiError(line.issue, 409);
    saveCart(items);
  });
  pendingAddition = addition.catch(() => {});
  return addition;
}

export function AddProduct({
  product,
  iconOnly = false,
}: {
  product: CartProduct;
  iconOnly?: boolean;
}) {
  const t = useTranslations('catalog');
  const [busy, setBusy] = useState(false),
    [added, setAdded] = useState(false),
    [error, setError] = useState<unknown>(null);
  async function add() {
    setBusy(true);
    setError(null);
    setAdded(false);
    try {
      await enqueueAddition(product);
      setAdded(true);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  if (iconOnly) {
    const label = t('addNamed', { name: product.name });
    return (
      <>
        <IconButton
          className="product-cart-button"
          aria-label={label}
          title={label}
          disabled={!product.canAdd || busy}
          onClick={add}
        >
          <StoreIcon name="add" />
        </IconButton>
        {added && <small role="status">{t('added')}</small>}
        {!!error && <Feedback error={error} />}
      </>
    );
  }
  return (
    <div>
      <div className="actions">
        <Button variant="contained" disabled={!product.canAdd || busy} onClick={add}>
          {t('add')}
        </Button>
        {added && <Link href="/cart">{t('viewCart')}</Link>}
      </div>
      {added && <small role="status">{t('added')}</small>}
      {!!error && <Feedback error={error} />}
    </div>
  );
}
