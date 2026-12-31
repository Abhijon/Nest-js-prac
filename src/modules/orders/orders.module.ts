import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';
import { Order, OrderSchema } from './schemas/order.schema.js';
import { Cart, CartSchema } from '../cart/schemas/cart.schema.js';
import {
  Product,
  ProductSchema,
} from '../products/schemas/product.schema.js';
import {
  Address,
  AddressSchema,
} from '../addresses/schemas/address.schema.js';
import { PaymentsModule } from '../payments/payments.module.js';
import { AuthMiddleware } from '../../common/middleware/auth.middleware.js';

@Module({
  imports: [
    PaymentsModule,
    MongooseModule.forFeature([
      { name: Order.name, schema: OrderSchema },
      { name: Cart.name, schema: CartSchema },
      { name: Product.name, schema: ProductSchema },
      { name: Address.name, schema: AddressSchema },
    ]),
  ],
  controllers: [OrdersController],
  providers: [OrdersService],
})
export class OrdersModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(AuthMiddleware).forRoutes(OrdersController);
  }
}
