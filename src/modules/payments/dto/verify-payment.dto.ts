import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

// Same field names that the Razorpay sheet gives to the frontend.
export class VerifyPaymentDto {
  @ApiProperty({ example: 'order_ABC123' })
  @IsString()
  @IsNotEmpty()
  razorpay_order_id!: string;

  @ApiProperty({ example: 'pay_ABC123' })
  @IsString()
  @IsNotEmpty()
  razorpay_payment_id!: string;

  @ApiProperty({ description: 'Signature returned by the Razorpay sheet' })
  @IsString()
  @IsNotEmpty()
  razorpay_signature!: string;
}
