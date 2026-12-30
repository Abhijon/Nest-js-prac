import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import type { AuthenticatedRequest } from '../../common/interfaces/authenticated-request.interface.js';
import { AddressIdPipe } from '../../common/pipes/address-id.pipe.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { Role } from '../../common/enums/role.enum.js';

import { AddressesService } from './addresses.service.js';
import { CreateAddressDto } from './dto/create-address.dto.js';
import { UpdateAddressDto } from './dto/update-address.dto.js';

@ApiTags('Addresses')
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  description: 'Missing, invalid or expired JWT token.',
})
@ApiForbiddenResponse({ description: 'Only customers can use addresses.' })
@Controller('addresses')
@UseGuards(RolesGuard)
@Roles(Role.CUSTOMER)
export class AddressesController {
  constructor(private readonly addressesService: AddressesService) {}

  // ADD ADDRESS
  @Post()
  @ApiOperation({ summary: 'Add a delivery address' })
  @ApiCreatedResponse({ description: 'Address added successfully.' })
  @ApiBadRequestResponse({
    description: 'Invalid address data or address limit reached.',
  })
  create(
    @Body() createAddressDto: CreateAddressDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.addressesService.create(req.user.sub, createAddressDto);
  }

  // GET MY ADDRESSES
  @Get()
  @ApiOperation({ summary: 'Get my addresses' })
  @ApiOkResponse({ description: 'Addresses retrieved successfully.' })
  findAll(@Req() req: AuthenticatedRequest) {
    return this.addressesService.findAll(req.user.sub);
  }

  // UPDATE MY ADDRESS
  @Patch(':id')
  @ApiOperation({ summary: 'Update my address' })
  @ApiParam({
    name: 'id',
    description: 'MongoDB ObjectId of the address.',
    example: '6952a123456789abcdef1234',
  })
  @ApiOkResponse({ description: 'Address updated successfully.' })
  @ApiBadRequestResponse({
    description: 'Invalid address ID or address data.',
  })
  @ApiNotFoundResponse({ description: 'Address not found.' })
  update(
    @Param('id', AddressIdPipe) id: string,
    @Body() updateAddressDto: UpdateAddressDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.addressesService.update(req.user.sub, id, updateAddressDto);
  }

  // DELETE MY ADDRESS
  @Delete(':id')
  @ApiOperation({ summary: 'Delete my address' })
  @ApiParam({
    name: 'id',
    description: 'MongoDB ObjectId of the address.',
    example: '6952a123456789abcdef1234',
  })
  @ApiOkResponse({ description: 'Address deleted successfully.' })
  @ApiBadRequestResponse({ description: 'Invalid address ID.' })
  @ApiNotFoundResponse({ description: 'Address not found.' })
  remove(
    @Param('id', AddressIdPipe) id: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.addressesService.remove(req.user.sub, id);
  }
}