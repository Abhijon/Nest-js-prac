import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import type { AuthenticatedRequest } from '../../common/interfaces/authenticated-request.interface.js';
import { ProductIdPipe } from '../../common/pipes/product-id.pipe.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { Role } from '../../common/enums/role.enum.js';

import { CartService } from './cart.service.js';
import { AddCartItemDto } from './dto/add-cart-item.dto.js';
import { UpdateCartItemDto } from './dto/update-cart-item.dto.js';

@ApiTags('Cart')
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  description: 'Missing, invalid or expired JWT token.',
})
@ApiForbiddenResponse({ description: 'Only customers can use the cart.' })
@Controller('cart')
@UseGuards(RolesGuard)
@Roles(Role.CUSTOMER)
export class CartController {
  constructor(private readonly cartService: CartService) {}

  // ADD PRODUCT TO CART
  @Post('items')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Add product to cart',
    description:
      'Adds a product to the cart. If it is already in the cart, its quantity is increased.',
  })
  @ApiOkResponse({ description: 'Product added to cart successfully.' })
  @ApiBadRequestResponse({
    description: 'Invalid data or not enough stock.',
  })
  @ApiNotFoundResponse({ description: 'Product not found.' })
  addItem(
    @Body() addCartItemDto: AddCartItemDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.cartService.addItem(req.user.sub, addCartItemDto);
  }

  // GET CART
  @Get()
  @ApiOperation({
    summary: 'Get cart',
    description: 'Retrieves cart items with latest prices and the total.',
  })
  @ApiOkResponse({ description: 'Cart retrieved successfully.' })
  getCart(@Req() req: AuthenticatedRequest) {
    return this.cartService.getCart(req.user.sub);
  }

  // UPDATE ITEM QUANTITY
  @Patch('items/:productId')
  @ApiOperation({
    summary: 'Update item quantity',
    description: 'Replaces the quantity of a product in the cart.',
  })
  @ApiParam({
    name: 'productId',
    description: 'MongoDB ObjectId of the product.',
    example: '6952a123456789abcdef1234',
  })
  @ApiOkResponse({ description: 'Cart updated successfully.' })
  @ApiBadRequestResponse({
    description: 'Invalid product ID, quantity, or not enough stock.',
  })
  @ApiNotFoundResponse({
    description: 'Product not found or not in the cart.',
  })
  updateItem(
    @Param('productId', ProductIdPipe) productId: string,
    @Body() updateCartItemDto: UpdateCartItemDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.cartService.updateItem(
      req.user.sub,
      productId,
      updateCartItemDto,
    );
  }

  // REMOVE ONE ITEM
  @Delete('items/:productId')
  @ApiOperation({ summary: 'Remove product from cart' })
  @ApiParam({
    name: 'productId',
    description: 'MongoDB ObjectId of the product.',
    example: '6952a123456789abcdef1234',
  })
  @ApiOkResponse({ description: 'Product removed from cart successfully.' })
  @ApiBadRequestResponse({ description: 'Invalid product ID.' })
  @ApiNotFoundResponse({ description: 'Product not found in cart.' })
  removeItem(
    @Param('productId', ProductIdPipe) productId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.cartService.removeItem(req.user.sub, productId);
  }

  // EMPTY CART
  @Delete()
  @ApiOperation({ summary: 'Empty the cart' })
  @ApiOkResponse({ description: 'Cart cleared successfully.' })
  clearCart(@Req() req: AuthenticatedRequest) {
    return this.cartService.clearCart(req.user.sub);
  }
}