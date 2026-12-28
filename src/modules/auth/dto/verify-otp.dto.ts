import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, Length, Matches } from 'class-validator';

export class VerifyOtpDto {
  @ApiProperty({
    example: 'john@example.com',
    description: 'Email address used during signup',
  })
  @IsEmail()
  email: string;

  @ApiProperty({
    example: '123456',
    description: 'Six-digit verification OTP',
  })
  @IsString()
  @Length(6, 6)
  @Matches(/^\d{6}$/)
  otp: string;
}