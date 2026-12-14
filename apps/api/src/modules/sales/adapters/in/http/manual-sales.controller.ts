import {
  API_ENDPOINTS,
  MAX_SALE_AMOUNT,
  type ManualSaleRequest,
  SALE_DISCOUNT_KINDS,
  type SaleDiscount,
  type SaleLineInput,
} from '@magenis/api-contract';
import { Body, Controller, Inject } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsIn,
  IsInt,
  IsObject,
  IsUUID,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { HttpEndpoint } from '../../../../../infrastructure/http/endpoint.js';
import { OptionalStockOrigins } from '../../../../inventory/adapters/in/http/stock-origin.dto.js';
import { ManualSales } from '../../../application/ports/manual-sales.js';

class DiscountDto implements SaleDiscount {
  @IsIn(SALE_DISCOUNT_KINDS) kind!: SaleDiscount['kind'];
  @IsInt() @Min(0) @Max(MAX_SALE_AMOUNT) value!: number;
}

class Discountable extends OptionalStockOrigins {
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => DiscountDto)
  discount?: DiscountDto;
}

class SaleLineDto extends Discountable implements SaleLineInput {
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsInt()
  @Min(1)
  @Max(MAX_SALE_AMOUNT)
  originalPrice?: number;
  @IsUUID() productId!: string;
  @IsInt() @Min(1) @Max(MAX_SALE_AMOUNT) quantity!: number;
  @IsInt() @Min(0) @Max(MAX_SALE_AMOUNT) unitPrice!: number;
}

class ManualSaleDto extends Discountable implements ManualSaleRequest {
  @IsUUID() requestId!: string;
  @IsUUID() customerId!: string;

  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => SaleLineDto)
  items!: SaleLineDto[];
}

@Controller()
export class ManualSalesController {
  constructor(@Inject(ManualSales) private readonly sales: ManualSales) {}

  @HttpEndpoint(API_ENDPOINTS.sales.create, 'ADMIN')
  create(@Body() body: ManualSaleDto) {
    return this.sales.create(body);
  }
}
