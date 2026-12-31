import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

// Remove extra spaces, so "   " is treated as empty.
const Trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

export class CreateAddressDto {
  @ApiProperty({ example: 'Rahul Sharma' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  fullName!: string;

  @ApiProperty({
    example: '9876543210',
    description: '10-digit Indian mobile number',
  })
  @Trim()
  @Matches(/^[6-9]\d{9}$/, {
    message: 'phone must be a valid 10-digit Indian mobile number',
  })
  phone!: string;

  @ApiProperty({ example: 'Flat 12, Green Park Apartments' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  addressLine1!: string;

  @ApiPropertyOptional({ example: 'Near City Mall' })
  @Trim()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  addressLine2?: string;

  @ApiProperty({ example: 'Kolkata' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  city!: string;

  @ApiProperty({ example: 'West Bengal' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  state!: string;

  @ApiProperty({ example: '700001', description: '6-digit PIN code' })
  @Trim()
  @Matches(/^[1-9]\d{5}$/, {
    message: 'pincode must be a valid 6-digit PIN code',
  })
  pincode!: string;
}