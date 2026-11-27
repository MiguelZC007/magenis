import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import {
  analyticsPages,
  analyticsPeriods,
  type AnalyticsPage,
  type AnalyticsPeriod,
} from '@magenis/api-contract';

import { AdminListQuery } from '../../../../administrators/adapters/in/http/admin-list-query.dto.js';

export class ActivityBody {
  @IsUUID('4')
  tabId!: string;
}

export class PageViewBody extends ActivityBody {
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

export class AnalyticsQuery {
  @IsOptional()
  @IsIn(['yes', 'no'])
  includeProducts?: 'yes' | 'no';

  @IsIn(analyticsPeriods)
  period: AnalyticsPeriod = 'today';
}

export class AnalyticsRankingQuery extends AdminListQuery {
  @IsIn(analyticsPeriods)
  period: AnalyticsPeriod = 'today';

  @IsOptional()
  @IsString()
  @MaxLength(128)
  category?: string;
}
