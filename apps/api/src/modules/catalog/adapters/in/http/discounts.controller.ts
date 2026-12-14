import {
  API_ENDPOINTS,
  type DiscountInput,
  MAX_SALE_AMOUNT,
  SALE_DISCOUNT_KINDS,
} from '@magenis/api-contract';
import { Body, Controller, Inject } from '@nestjs/common';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { HttpEndpoint } from '../../../../../infrastructure/http/endpoint.js';
import { PrismaDiscounts } from '../../out/prisma-discounts.js';

class DiscountEdit implements DiscountInput {
  @IsOptional() @IsUUID() id?: string;
  @IsOptional() @IsInt() @Min(1) @Max(MAX_SALE_AMOUNT) revision?: number;
  @IsString() @MaxLength(100) name!: string;
  @IsIn(SALE_DISCOUNT_KINDS) kind!: DiscountInput['kind'];
  @IsInt() @Min(1) @Max(MAX_SALE_AMOUNT) value!: number;
  @IsBoolean() active!: boolean;
  @IsOptional() @IsDateString({ strict: true }) startsAt!: string | null;
  @IsOptional() @IsDateString({ strict: true }) endsAt!: string | null;
}

class DiscountVersion {
  @IsUUID() id!: string;
  @IsInt() @Min(1) @Max(MAX_SALE_AMOUNT) revision!: number;
}
class Assignment extends DiscountVersion {
  @IsArray() @ArrayUnique() @IsUUID('all', { each: true }) productIds!: string[];
}
const { discounts } = API_ENDPOINTS.catalog;
@Controller()
export class DiscountsController {
  constructor(@Inject(PrismaDiscounts) private readonly store: PrismaDiscounts) {}
  @HttpEndpoint(discounts.list, 'ADMIN') list() {
    return this.store.list();
  }
  @HttpEndpoint(discounts.save, 'ADMIN') save(@Body() body: DiscountEdit) {
    return this.store.save(body);
  }
  @HttpEndpoint(discounts.assign, 'ADMIN') assign(@Body() body: Assignment) {
    return this.store.assign(body);
  }
  @HttpEndpoint(discounts.remove, 'ADMIN') remove(@Body() body: DiscountVersion) {
    return this.store.remove(body);
  }
}
