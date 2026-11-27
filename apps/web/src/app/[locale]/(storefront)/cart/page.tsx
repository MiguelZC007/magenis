import { TrackStorePage } from '@/features/analytics/track-store-page';
import { CartPage } from '@/features/cart/cart-page';
export const metadata = { robots: { index: false, follow: false } };

export default function Cart() {
  return (
    <>
      <TrackStorePage page="cart" />
      <CartPage />
    </>
  );
}
