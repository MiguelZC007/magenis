import { TrackStorePage } from '@/features/analytics/track-store-page';
import { QuotationList } from '@/features/orders/quotation-list';
export const metadata = { robots: { index: false, follow: false } };
export default function MyOrders() {
  return (
    <>
      <TrackStorePage page="orders" />
      <QuotationList />
    </>
  );
}
