import {
  type AnalyticsPage,
  type AnalyticsPeriod,
  type AnalyticsSource,
  type AnalyticsTab,
  analyticsPages,
  analyticsPeriods,
  analyticsSources,
  analyticsTabs,
  type TrafficFilter,
  type TrafficReview,
  trafficFilters,
  trafficReviews,
} from '@magenis/api-contract';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

import { CommerceDatesQuery } from '../../../../administrators/adapters/in/http/admin-list-query.dto.js';

export class ActivityBody {
  @IsUUID('4')
  tabId!: string;
}

export class PageViewBody extends ActivityBody {
  @IsOptional()
  @IsIn(analyticsSources)
  source?: AnalyticsSource;

  @IsUUID('4')
  id!: string;

  @IsIn(analyticsPages)
  page!: AnalyticsPage;

  @ValidateIf((body: PageViewBody) => body.page === 'product' || body.productId !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  productId?: string;

  @IsBoolean()
  reload!: boolean;
}

class AnalyticsRange extends CommerceDatesQuery {
  @IsOptional()
  @Matches(/^(?:[A-Z]{2}|abroad|unknown)$/)
  country?: string;

  @IsIn(analyticsPeriods)
  period: AnalyticsPeriod = 'today';

  @IsOptional()
  @IsIn(trafficFilters)
  traffic?: TrafficFilter;
}

export class AnalyticsQuery extends AnalyticsRange {
  @IsOptional()
  @IsIn(analyticsTabs)
  tab?: AnalyticsTab;

  @IsOptional()
  @IsIn(['yes', 'no'])
  includeProducts?: 'yes' | 'no';
}

export class AnalyticsRankingQuery extends AnalyticsRange {
  @IsOptional()
  @IsString()
  @MaxLength(128)
  category?: string;
}

export class DeviceBody {
  @IsBoolean()
  excluded!: boolean;
}

export class ReviewBody {
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  day!: string;

  @IsIn(trafficReviews)
  decision!: TrafficReview;
}
