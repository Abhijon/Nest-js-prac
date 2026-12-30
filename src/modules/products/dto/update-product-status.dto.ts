import { IsBoolean } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateProductStatusDto {
  @ApiProperty({
    example: false,
    description: 'Set true to activate or false to deactivate the product.',
  })
  @IsBoolean()
  isActive!: boolean;
}