import { Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Matches,
  Min,
} from 'class-validator';

export class AdminListQuery {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000000)
  page = 1;

  @Type(() => Number)
  @IsIn([10, 25, 50])
  pageSize = 10;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  q?: string;
}

export class CatalogAdminListQuery extends AdminListQuery {
  @IsOptional()
  @IsIn(['active', 'inactive'])
  state?: 'active' | 'inactive';

  @IsOptional() @IsString() @MaxLength(128) category?: string;
  @IsOptional() @IsString() @MaxLength(128) subcategory?: string;
  @IsOptional() @IsIn(['available', 'quotation', 'sold']) availability?:
    | 'available'
    | 'quotation'
    | 'sold';
  @IsOptional() @IsIn(['yes', 'no']) stock?: 'yes' | 'no';
  @IsOptional() @IsIn(['yes', 'no']) general?: 'yes' | 'no';

  @IsOptional()
  @IsIn(['yes', 'no'])
  hasSubcategories?: 'yes' | 'no';
}

export class CommerceDatesQuery extends AdminListQuery {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  from?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  to?: string;
}

export class SalesAdminListQuery extends CommerceDatesQuery {
  @IsOptional()
  @IsIn(['APPROVED', 'CANCELLED'])
  status?: 'APPROVED' | 'CANCELLED';
}

export class QuotationsAdminListQuery extends CommerceDatesQuery {
  @IsOptional()
  @IsIn(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'])
  status?: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
}
