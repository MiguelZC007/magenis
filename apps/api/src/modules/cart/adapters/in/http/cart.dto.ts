import { Type } from 'class-transformer';
import { IsInt, Min, Max, IsArray, ValidateNested, IsUUID, ArrayMaxSize } from 'class-validator';
export class ItemDto {
  @IsUUID() productId!: string;
  @IsInt() @Min(1) @Max(2147483647) quantity!: number;
  @IsInt() @Min(0) @Max(2147483647) expectedPrice!: number;
}
export class CartDto {
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => ItemDto)
  items!: ItemDto[];
}
export class SubmitQuotation extends CartDto {
  @IsUUID() requestId!: string;
}
