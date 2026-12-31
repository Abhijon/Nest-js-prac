import {
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Req,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Request } from 'express';

import { PaymentsService } from './payments.service.js';

// Razorpay has no JWT token, so this controller has no AuthMiddleware or
// RolesGuard. The webhook signature proves that Razorpay sent the request.
@ApiExcludeController()
@Controller('payments/webhook')
export class PaymentsWebhookController {
  constructor(private readonly paymentsService: PaymentsService) {}

  // RAZORPAY WEBHOOK
  @Post()
  @HttpCode(HttpStatus.OK)
  handleWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-razorpay-signature') signature?: string,
    @Headers('x-razorpay-event-id') eventId?: string,
  ) {
    return this.paymentsService.handleWebhook(req.rawBody, signature, eventId);
  }
}
