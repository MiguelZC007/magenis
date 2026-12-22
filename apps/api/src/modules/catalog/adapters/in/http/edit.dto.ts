import type { ProductDiscountChange } from '@magenis/api-contract';
import { Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEmail,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { OptionalStockOrigins } from '../../../../inventory/adapters/in/http/stock-origin.dto.js';
export class CategoryEdit {
  @IsOptional() @IsUUID() id?: string;
  @IsString() @Length(1, 120) name!: string;
  @IsBoolean() active!: boolean;
}
export class SubcategoryEdit extends CategoryEdit {
  @IsArray() @ArrayUnique() @IsUUID(undefined, { each: true }) categoryIds!: string[];
}
export class ProductPublication {
  @IsBoolean() active!: boolean;
}
class DiscountChange implements ProductDiscountChange {
  @IsUUID() id!: string;
  @IsInt() @Min(1) @Max(2147483647) revision!: number;
  @IsBoolean() assign!: boolean;
}
export class ProductEdit extends CategoryEdit {
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => DiscountChange)
  discountChange?: DiscountChange;
  @IsString() @Length(0, 4000) description!: string;
  @IsUUID() categoryId!: string;
  @IsArray() @ArrayUnique() @IsUUID(undefined, { each: true }) subcategoryIds!: string[];
  @IsInt() @Min(0) @Max(2147483647) price!: number;
  @IsInt() @Min(0) @Max(2147483647) cost!: number;
  @IsString() @Length(1, 256) image!: string;
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  @Length(1, 256, { each: true })
  additionalImages?: string[];
  @IsBoolean() inQuotation!: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(2147483647) initialStock?: number;
}
export class NameEdit {
  @IsString() @Length(1, 100) name!: string;
}
export class AdminEdit extends NameEdit {
  @IsOptional() @IsUUID() id?: string;
  @IsEmail() email!: string;
  @IsBoolean() enabled!: boolean;
  @IsOptional() @IsString() @MinLength(8) password?: string;
}
export class Adjustment extends OptionalStockOrigins {
  @IsUUID() requestId!: string;
  @IsInt() @Min(-2147483647) @Max(2147483647) quantity!: number;
  @IsString() @Length(1, 500) reason!: string;
}
