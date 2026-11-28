import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsUUID,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { MAX_SALE_AMOUNT, type ProductOrigins, type StockOrigin } from '@magenis/api-contract';

export class StockOriginDto implements StockOrigin {
  @ValidateIf((_, value: unknown) => value !== null)
  @IsUUID()
  lotId!: string | null;

  @IsInt() @Min(1) @Max(MAX_SALE_AMOUNT) quantity!: number;
}

export class OptionalStockOrigins {
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => StockOriginDto)
  origins?: StockOriginDto[];
}

class ProductOriginsDto extends OptionalStockOrigins implements ProductOrigins {
  @IsUUID() productId!: string;

  declare origins: StockOriginDto[];
}

export class ApprovalOriginsDto {
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => ProductOriginsDto)
  lines?: ProductOriginsDto[];
}
