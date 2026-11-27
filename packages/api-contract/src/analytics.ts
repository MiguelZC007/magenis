export const analyticsPeriods = ['today', '7d', '30d'] as const;
export const analyticsDevices = ['mobile', 'desktop', 'tablet', 'unknown'] as const;
export const analyticsPages = [
  'catalog',
  'category',
  'product',
  'cart',
  'signIn',
  'signUp',
  'orders',
] as const;

export type AnalyticsPeriod = (typeof analyticsPeriods)[number];
export type AnalyticsDevice = (typeof analyticsDevices)[number];
export type AnalyticsPage = (typeof analyticsPages)[number];

export interface AnalyticsSummary {
  visitors: number;
  active: number;
  measuredSince: string;
  updatedAt: string;
  days: { date: string; visitors: number | null }[];
  devices: Record<AnalyticsDevice, number>;
  transitions: { from: AnalyticsPage; to: AnalyticsPage; count: number }[];
  journeys: { pages: AnalyticsPage[]; count: number }[];
  products: RankedProduct[];
}

export interface RankedProduct {
  id: string;
  name: string;
  category: string;
  slug: string | null;
  visitors: number;
  views: number;
}
