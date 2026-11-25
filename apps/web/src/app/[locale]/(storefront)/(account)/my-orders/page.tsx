import { QuotationList } from '@/features/orders/quotation-list';
export const metadata = { robots: { index: false, follow: false } };
export default function MyOrders() {
  return (
    <div className="narrow">
      <QuotationList />
    </div>
  );
}
