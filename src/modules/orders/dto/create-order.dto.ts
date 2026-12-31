import { ApiProperty } from '@nestjs/swagger';
import { IsMongoId } from 'class-validator';

export class CreateOrderDto {
  @ApiProperty({
    example: '6952a123456789abcdef1234',
    description: 'MongoDB ObjectId of one of my saved addresses',
  })
  @IsMongoId()
  addressId!: string;
}
