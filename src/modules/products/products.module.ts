import { Module,  MiddlewareConsumer,NestModule,RequestMethod } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { ProductsController } from './products.controller.js';
import { ProductsService } from './products.service.js';
import { Product, ProductSchema } from './schemas/product.schema.js';
import { CloudinaryService } from '../../config/cloudinary.config.js';
import { AuthMiddleware } from '../../common/middleware/auth.middleware.js';
@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: Product.name,
        schema: ProductSchema,
      },
    ]),
  ],

  controllers: [ProductsController],

  providers: [
    ProductsService,
    CloudinaryService,
  ],
})
export class ProductsModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(AuthMiddleware)
      .forRoutes(
        {
          path: 'products',
          method: RequestMethod.POST,
        },
          {
          path: 'products/:id',
          method: RequestMethod.PATCH,
        },
        {
          path: 'products/:id',
          method: RequestMethod.PUT,
        },
        {
          path: 'products/:id',
          method: RequestMethod.DELETE,
        },
       
      );
  }
}