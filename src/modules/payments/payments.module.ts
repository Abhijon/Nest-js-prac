import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { PaymentsController } from './payments.controller.js';
import { PaymentsWebhookController } from './payments-webhook.controller.js';
import { PaymentsService } from './payments.service.js';
import { Payment, PaymentSchema } from './schemas/payment.schema.js';
import {
  WebhookEvent,
  WebhookEventSchema,
} from './schemas/webhook-event.schema.js';
import { Order, OrderSchema } from '../orders/schemas/order.schema.js';
import { RazorpayService } from '../../config/razorpay.config.js';
import { AuthMiddleware } from '../../common/middleware/auth.middleware.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Payment.name, schema: PaymentSchema },
      { name: WebhookEvent.name, schema: WebhookEventSchema },
      { name: Order.name, schema: OrderSchema },
    ]),
  ],
  controllers: [PaymentsController, PaymentsWebhookController],
  providers: [PaymentsService, RazorpayService],
  exports: [PaymentsService],
})
export class PaymentsModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    // Not applied to PaymentsWebhookController.
    consumer.apply(AuthMiddleware).forRoutes(PaymentsController);
  }
}
