import { ApiProperty } from '@nestjs/swagger';
import { Matches } from 'class-validator';

export class VerifyCancelOrderDto {
  @ApiProperty({
    example: '123456',
    description: 'Six-digit OTP to confirm the cancellation',
  })
  @Matches(/^\d{6}$/, { message: 'otp must be a 6-digit code' })
  otp!: string;
}
