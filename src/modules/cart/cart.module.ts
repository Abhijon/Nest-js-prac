import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { CartController } from './cart.controller.js';
import { CartService } from './cart.service.js';
import { Cart, CartSchema } from './schemas/cart.schema.js';
import {
  Product,
  ProductSchema,
} from '../products/schemas/product.schema.js';
import { CloudinaryService } from '../../config/cloudinary.config.js';
import { AuthMiddleware } from '../../common/middleware/auth.middleware.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Cart.name, schema: CartSchema },
      { name: Product.name, schema: ProductSchema },
    ]),
  ],
  controllers: [CartController],
  providers: [CartService, CloudinaryService],
})
export class CartModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(AuthMiddleware).forRoutes(CartController);
  }
}