import { Statistics } from '@/features/analytics/statistics';

export const metadata = { robots: { index: false, follow: false } };

export default function StatisticsPage() {
  return <Statistics />;
}
