import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsMongoId, Min } from 'class-validator';

export class AddCartItemDto {
  @ApiProperty({
    example: '6952a123456789abcdef1234',
    description: 'MongoDB ObjectId of the product',
  })
  @IsMongoId()
  productId!: string;

  @ApiProperty({
    example: 1,
    minimum: 1,
    description: 'Quantity to add to the cart',
  })
  @IsInt()
  @Min(1)
  quantity!: number;
}