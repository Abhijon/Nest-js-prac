import { Type } from 'class-transformer';
import {
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateProductDto {
  @ApiProperty({ example: 'iPhone 17' })
  @IsString()
  name!: string;

  @ApiProperty({ example: 'Latest Apple smartphone' })
  @IsString()
  description!: string;

  @ApiProperty({ example: 79999 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  price!: number;

  @ApiProperty({ example: 'Electronics' })
  @IsString()
  category!: string;

  @ApiProperty({ example: 'Apple' })
  @IsString()
  brand!: string;

  @ApiPropertyOptional({ example: 10, default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  stock?: number;
}