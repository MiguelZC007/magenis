import { TrackStorePage } from '@/features/analytics/track-store-page';
import { QuotationList } from '@/features/orders/quotation-list';
export const metadata = { robots: { index: false, follow: false } };
export default function MyOrders() {
  return (
    <div className="narrow">
      <TrackStorePage page="orders" />
      <QuotationList />
    </div>
  );
}
