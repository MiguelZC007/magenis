export const analyticsPeriods = ['today', '7d', '30d', 'custom'] as const;
export const analyticsTabs = ['overview', 'traffic', 'locations', 'products', 'journeys'] as const;
export type AnalyticsTab = (typeof analyticsTabs)[number];
export const trafficKinds = ['external', 'internal', 'bot', 'suspicious', 'unknown'] as const;
export const trafficFilters = ['clean', 'all', ...trafficKinds] as const;
export const trafficReviews = ['external', 'internal', 'auto'] as const;
export const analyticsSources = [
  'direct',
  'google',
  'facebook',
  'instagram',
  'whatsapp',
  'other',
  'unknown',
] as const;
export type TrafficKind = (typeof trafficKinds)[number];
export type TrafficFilter = (typeof trafficFilters)[number];
export type TrafficReview = (typeof trafficReviews)[number];
export type AnalyticsSource = (typeof analyticsSources)[number];
export const analyticsDevices = ['mobile', 'desktop', 'tablet', 'unknown'] as const;
export const analyticsPages = [
  'catalog',
  'category',
  'product',
  'cart',
  'signIn',
  'signUp',
  'orders',
  'quotation',
] as const;

export type AnalyticsPeriod = (typeof analyticsPeriods)[number];
export type AnalyticsDevice = (typeof analyticsDevices)[number];
export type AnalyticsPage = (typeof analyticsPages)[number];

export interface AnalyticsSummary {
  visitors: number;
  active: number;
  measuredSince: string;
  updatedAt: string;
  days: { date: string; visitors: number | null; excluded: number; flagged: number }[];
  views: number;
  sessions: number;
  averageSeconds: number | null;
  previousVisitors: number | null;
  previousViews: number | null;
  previousSessions: number | null;
  sources: Record<AnalyticsSource, number>;
  geography: {
    total: number;
    abroad: number;
    countries: { country: string | null; visitors: number }[];
    cities: { country: string; region: string | null; city: string | null; visitors: number }[];
  };
  traffic: Record<TrafficKind, number>;
  hours: { hour: number; visitors: number; excluded: number; views: number }[];
  pages: { page: AnalyticsPage; views: number }[];
  funnel: { catalog: number; product: number; cart: number; quotation: number };
  pattern: { count: number; start: string; end: string; review: TrafficReview } | null;
  excludedDevice: boolean;
  oldestDay: string;
  today: string;
  devices: Record<AnalyticsDevice, number>;
  transitions: { from: AnalyticsPage; to: AnalyticsPage; count: number }[];
  journeys: { pages: AnalyticsPage[]; count: number }[];
  products: RankedProduct[];
}

export type AnalyticsOverviewData = Pick<
  AnalyticsSummary,
  | 'visitors'
  | 'active'
  | 'days'
  | 'hours'
  | 'views'
  | 'sessions'
  | 'averageSeconds'
  | 'previousVisitors'
  | 'previousViews'
  | 'previousSessions'
  | 'pattern'
>;
export type AnalyticsTrafficData = Pick<
  AnalyticsSummary,
  'visitors' | 'sources' | 'devices' | 'traffic' | 'pattern'
> & { from: string; flaggedDays: { date: string; flagged: number }[] };
export type AnalyticsJourneysData = Pick<
  AnalyticsSummary,
  'views' | 'pages' | 'funnel' | 'transitions' | 'journeys'
>;
export type AnalyticsPanelData = Pick<AnalyticsSummary, 'today' | 'oldestDay' | 'updatedAt'> & {
  countries: string[];
} & (
    | ({ tab: 'overview' } & AnalyticsOverviewData)
    | ({ tab: 'traffic' } & AnalyticsTrafficData)
    | { tab: 'locations'; geography: AnalyticsSummary['geography'] }
    | { tab: 'products' }
    | ({ tab: 'journeys' } & AnalyticsJourneysData)
  );
export type AnalyticsPanel = AnalyticsPanelData & { excludedDevice: boolean };

export interface RankedProduct {
  id: string;
  name: string;
  category: string;
  slug: string | null;
  visitors: number;
  views: number;
}
