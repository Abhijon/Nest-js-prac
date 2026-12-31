import { PartialType } from '@nestjs/swagger';
import { CreateAddressDto } from './create-address.dto.js';

// Same fields and rules as CreateAddressDto, but all optional.
export class UpdateAddressDto extends PartialType(CreateAddressDto, {
  skipNullProperties: false,
}) {}