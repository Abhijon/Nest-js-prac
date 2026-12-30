import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiInternalServerErrorResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import type { AuthenticatedRequest } from '../../common/interfaces/authenticated-request.interface.js';
import { OrderIdPipe } from '../../common/pipes/order-id.pipe.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { Role } from '../../common/enums/role.enum.js';

import { OrdersService } from './orders.service.js';
import { CreateOrderDto } from './dto/create-order.dto.js';

@ApiTags('Orders')
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  description: 'Missing, invalid or expired JWT token.',
})
@ApiForbiddenResponse({ description: 'Only customers can use orders.' })
@Controller('orders')
@UseGuards(RolesGuard)
@Roles(Role.CUSTOMER)
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  // CREATE ORDER FROM CART
  @Post()
  @ApiOperation({
    summary: 'Create order from cart',
    description:
      'Creates an unpaid order from the cart for one of my saved addresses, reserves the stock and empties the cart. Unpaid orders expire after 30 minutes.',
  })
  @ApiCreatedResponse({ description: 'Order created successfully.' })
  @ApiBadRequestResponse({
    description: 'Invalid address ID, cart is empty or an item is unavailable.',
  })
  @ApiNotFoundResponse({ description: 'Address not found.' })
  @ApiInternalServerErrorResponse({
    description: 'Failed to create order.',
  })
  create(
    @Body() createOrderDto: CreateOrderDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.ordersService.create(req.user.sub, createOrderDto);
  }

  // GET MY ORDERS WITH PAGINATION
  @Get()
  @ApiOperation({ summary: 'Get my orders' })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 10 })
  @ApiOkResponse({ description: 'Orders retrieved successfully.' })
  @ApiBadRequestResponse({ description: 'Invalid pagination parameters.' })
  findAll(
    @Req() req: AuthenticatedRequest,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.ordersService.findAll(req.user.sub, page, limit);
  }

  // GET MY ORDER BY ID
  @Get(':id')
  @ApiOperation({ summary: 'Get my order by ID' })
  @ApiParam({
    name: 'id',
    description: 'MongoDB ObjectId of the order.',
    example: '6952a123456789abcdef1234',
  })
  @ApiOkResponse({ description: 'Order retrieved successfully.' })
  @ApiBadRequestResponse({ description: 'Invalid order ID.' })
  @ApiNotFoundResponse({ description: 'Order not found.' })
  findOne(
    @Param('id', OrderIdPipe) id: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.ordersService.findOne(req.user.sub, id);
  }
}
