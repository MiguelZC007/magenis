'use client';
import { useState } from 'react';
import Button from '@mui/material/Button';
import { useTranslations } from 'next-intl';
import { API_ENDPOINTS, type Product, type CartReview } from '@magenis/api-contract';
import { request, ApiError } from '@/lib/api/request';
import { Link } from '@/i18n/navigation';
import { Feedback } from '@/components/feedback';
import { loadCart, saveCart } from './selection';
export function AddProduct({ product }: { product: Product }) {
  const t = useTranslations('catalog');
  const [busy, setBusy] = useState(false),
    [added, setAdded] = useState(false),
    [error, setError] = useState<unknown>(null);
  async function add() {
    setBusy(true);
    setError(null);
    try {
      const items = loadCart().items;
      const existing = items.find((line) => line.productId === product.id);
      if (existing) existing.quantity++;
      else items.push({ productId: product.id, expectedPrice: product.price, quantity: 1 });
      const review = await request<CartReview>(API_ENDPOINTS.cart.review, { body: { items } });
      const line = review.lines.find((item) => item.productId === product.id);
      if (line?.issue && line.issue !== 'PRICE_CHANGED') throw new ApiError(line.issue, 409);
      saveCart(items);
      setAdded(true);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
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
