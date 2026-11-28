import { StockLotDetails } from '@/features/admin/stock-lots';

export default async function LotPage({
  params,
}: Readonly<{ params: Promise<{ lotId: string }> }>) {
  const { lotId } = await params;
  return <StockLotDetails lotId={lotId} />;
}
