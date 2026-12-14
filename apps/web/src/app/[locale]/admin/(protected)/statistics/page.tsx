import { Statistics } from '@/features/analytics/statistics';
import './statistics.css';

export const metadata = { robots: { index: false, follow: false } };

export default function StatisticsPage() {
  return <Statistics />;
}
