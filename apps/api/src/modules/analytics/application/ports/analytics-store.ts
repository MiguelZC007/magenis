import type {
  AdminPage,
  AnalyticsDevice,
  AnalyticsPage,
  AnalyticsSummary,
  RankedProduct,
} from '@magenis/api-contract';

import type { AdminPagination } from '../../../shared/admin-pagination.js';

export interface RankingQuery extends AdminPagination {
  category?: string;
}

export interface PageView {
  id: string;
  page: AnalyticsPage;
  productId?: string;
  reload: boolean;
}

export interface Activity {
  visitorId: string;
  tabId: string;
  device: AnalyticsDevice;
  now: Date;
  day: string;
  journeyTimeout: Date;
  view?: PageView;
}

export interface ReportWindow {
  from: string;
  today: string;
  now: Date;
  activeSince: Date;
}

export interface AnalyticsStore {
  record(activity: Activity): Promise<void>;
  ranking(
    window: Pick<ReportWindow, 'from' | 'now'>,
    query: RankingQuery,
  ): Promise<AdminPage<RankedProduct>>;
  report(window: ReportWindow, includeProducts?: boolean): Promise<AnalyticsSummary>;
  purge(oldestDay: string, staleTab: Date): Promise<void>;
}
