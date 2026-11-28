import {
  IsDateString,
  IsInt,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { MAX_SALE_AMOUNT, type ExpenseInput, type LotInput } from '@magenis/api-contract';

export class LotCreateDto implements LotInput {
  @IsUUID() id!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsDateString({ strict: true }) purchaseDate!: string;
  @IsInt() @Min(0) @Max(MAX_SALE_AMOUNT) cost!: number;
}

export class ReceiptChangeDto {
  @IsUUID() requestId!: string;
}

export class LotLinkDto extends ReceiptChangeDto {
  @IsUUID() productId!: string;
  @IsInt() @Min(1) @Max(MAX_SALE_AMOUNT) quantity!: number;
}

export class ExpenseDto implements ExpenseInput {
  @IsUUID() id!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsDateString({ strict: true }) date!: string;
  @IsString() @MinLength(1) @MaxLength(200) concept!: string;
  @IsInt() @Min(1) @Max(MAX_SALE_AMOUNT) amount!: number;
  @ValidateIf((_, value: unknown) => value !== null) @IsUUID() lotId!: string | null;
}
