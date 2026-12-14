import type {
  AdminPage,
  AnalyticsDevice,
  AnalyticsPage,
  AnalyticsPanelData,
  AnalyticsSource,
  AnalyticsSummary,
  AnalyticsTab,
  RankedProduct,
  TrafficFilter,
  TrafficKind,
  TrafficReview,
} from '@magenis/api-contract';

import type { AdminPagination } from '../../../shared/admin-pagination.js';

export interface TrafficQuery {
  traffic?: TrafficFilter;
  country?: string;
  from?: string;
  to?: string;
}

export interface RankingQuery extends AdminPagination, TrafficQuery {
  category?: string;
}

export interface PageView {
  id: string;
  page: AnalyticsPage;
  productId?: string;
  reload: boolean;
  source?: AnalyticsSource;
}

export interface VisitorLocation {
  country: string;
  region: string | null;
  city: string | null;
}

export interface Activity {
  location?: VisitorLocation;
  visitorId: string;
  tabId: string;
  device: AnalyticsDevice;
  traffic: TrafficKind;
  now: Date;
  day: string;
  journeyTimeout: Date;
  view?: PageView;
}

export interface ReportWindow {
  country?: string;
  from: string;
  today: string;
  to: string;
  oldestDay: string;
  previousFrom: string;
  traffic: TrafficFilter;
  now: Date;
  activeSince: Date;
}

export interface AnalyticsStore {
  record(activity: Activity): Promise<void>;
  ranking(window: ReportWindow, query: RankingQuery): Promise<AdminPage<RankedProduct>>;
  panel(window: ReportWindow, tab: AnalyticsTab): Promise<AnalyticsPanelData>;
  report(
    window: ReportWindow,
    includeProducts?: boolean,
  ): Promise<Omit<AnalyticsSummary, 'excludedDevice'>>;
  review(day: string, decision: TrafficReview): Promise<number>;
  purge(oldestDay: string, staleTab: Date): Promise<void>;
}
