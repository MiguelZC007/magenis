import { IsEmail, IsString, Length, MaxLength, MinLength } from 'class-validator';
export class CustomerCredentials {
  @IsString() @Length(1, 32) phone!: string;
  @IsString() @Length(1, 128) password!: string;
}
export class Registration extends CustomerCredentials {
  @IsString() @Length(1, 100) name!: string;
  @MinLength(8) declare password: string;
}
export class AdminCredentials {
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @Length(1, 128) password!: string;
}
