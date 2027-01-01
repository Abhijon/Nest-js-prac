import {
  BadRequestException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';

import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Cron, CronExpression } from '@nestjs/schedule';
import type { ClientSession, Connection, Model } from 'mongoose';

import { Payment, PaymentDocument } from './schemas/payment.schema.js';
import {
  WebhookEvent,
  WebhookEventDocument,
} from './schemas/webhook-event.schema.js';
import { Order, OrderDocument } from '../orders/schemas/order.schema.js';
import { VerifyPaymentDto } from './dto/verify-payment.dto.js';
import {
  RazorpayService,
  type RazorpayPayment,
  type RazorpayRefund,
} from '../../config/razorpay.config.js';
import { OrderStatus } from '../../common/enums/order-status.enum.js';
import { PaymentStatus } from '../../common/enums/payment-status.enum.js';
import { RefundStatus } from '../../common/enums/refund-status.enum.js';

const CURRENCY = 'INR';

interface RazorpayWebhookBody {
  event: string;
  payload: {
    payment?: { entity: RazorpayPayment };
    refund?: { entity: RazorpayRefund };
  };
}

@Injectable()
export class PaymentsService {
  constructor(
    @InjectModel(Payment.name)
    private readonly paymentModel: Model<PaymentDocument>,

    @InjectModel(WebhookEvent.name)
    private readonly webhookEventModel: Model<WebhookEventDocument>,

    @InjectModel(Order.name)
    private readonly orderModel: Model<OrderDocument>,

    @InjectConnection()
    private readonly connection: Connection,

    private readonly razorpayService: RazorpayService,
  ) {}

  // START PAYMENT (CONFIRM ORDER OR PAY NOW)

  async create(userId: string, orderId: string) {
    const order = await this.orderModel
      .findOne({ _id: orderId, user: userId })
      .exec();

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (order.status === OrderStatus.PAID) {
      throw new BadRequestException('Order is already paid');
    }

    if (
      order.status !== OrderStatus.PENDING_PAYMENT ||
      order.expiresAt <= new Date()
    ) {
      throw new BadRequestException(
        'This order has expired or was cancelled. Please order again.',
      );
    }

    try {
      const payment = await this.findOrCreatePayment(order);

      return {
        message: 'Payment started successfully',
        data: {
          orderId,
          razorpayOrderId: payment.razorpayOrderId,
          amount: payment.amount,
          currency: payment.currency,
          keyId: this.razorpayService.keyId,
          expiresAt: order.expiresAt,
        },
      };
    } catch (error) {
      console.error('Start payment failed:', error);

      throw new InternalServerErrorException('Failed to start payment');
    }
  }

  // VERIFY PAYMENT (CALLED BY THE FRONTEND)

  async verify(userId: string, verifyPaymentDto: VerifyPaymentDto) {
    const {
      razorpay_order_id: razorpayOrderId,
      razorpay_payment_id: razorpayPaymentId,
      razorpay_signature: signature,
    } = verifyPaymentDto;

    const payment = await this.paymentModel
      .findOne({ razorpayOrderId, user: userId })
      .exec();

    if (!payment) {
      throw new NotFoundException('Payment not found');
    }

    if (
      !this.razorpayService.isValidPaymentSignature(
        razorpayOrderId,
        razorpayPaymentId,
        signature,
      )
    ) {
      throw new BadRequestException('Invalid payment signature');
    }

    try {
      const razorpayPayment =
        await this.razorpayService.getPayment(razorpayPaymentId);

      // If the money is not captured yet, the webhook confirms it later.
      if (razorpayPayment.status === 'captured') {
        await this.confirmPayment(razorpayPayment);
      }

      return await this.buildVerifyResponse(payment._id.toString());
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }

      console.error('Verify payment failed:', error);

      throw new InternalServerErrorException('Failed to verify payment');
    }
  }

  // WEBHOOK (CALLED BY RAZORPAY)

  async handleWebhook(rawBody?: Buffer, signature?: string, eventId?: string) {
    console.log('[Webhook] Request received');

    if (
      !rawBody ||
      !signature ||
      !this.razorpayService.isValidWebhookSignature(rawBody, signature)
    ) {
      console.log('[Webhook] Rejected: invalid signature');
      throw new BadRequestException('Invalid webhook signature');
    }

    if (!eventId) {
      throw new BadRequestException('Webhook event ID is required');
    }

    try {
      // Razorpay can send the same event more than once.
      const alreadyHandled = await this.webhookEventModel
        .exists({ eventId })
        .exec();

      if (alreadyHandled) {
        console.log('[Webhook] Skipped: already processed', eventId);
        return { message: 'Webhook event already processed' };
      }

      const body = JSON.parse(rawBody.toString('utf8')) as RazorpayWebhookBody;

      console.log('[Webhook] Signature valid, event:', body.event, eventId);

      await this.processEvent(body);

      // Saved last, so an event that failed is processed again on retry.
      await this.saveWebhookEvent(eventId, body.event);

      console.log('[Webhook] Processed successfully:', body.event);

      return { message: 'Webhook processed successfully' };
    } catch (error) {
      console.error('Webhook failed:', error);

      // An error response makes Razorpay send this event again.
      throw new InternalServerErrorException('Failed to process webhook');
    }
  }

  // MARK PAYMENT FOR REFUND (INSIDE THE CANCEL ORDER TRANSACTION)

  async markForRefund(orderId: string, session: ClientSession) {
    const result = await this.paymentModel
      .updateOne(
        {
          order: orderId,
          status: PaymentStatus.CAPTURED,
          refundStatus: RefundStatus.NONE,
        },
        { $set: { refundStatus: RefundStatus.PENDING } },
        { session },
      )
      .exec();

    // Undo the cancellation if there is no payment to refund.
    if (result.matchedCount === 0) {
      throw new Error(`No captured payment found for order ${orderId}`);
    }
  }

  // REFUND A CANCELLED ORDER

  // Never throws, because the order is already cancelled at this point.
  async refundOrder(orderId: string): Promise<RefundStatus> {
    try {
      const payment = await this.paymentModel
        .findOne({ order: orderId })
        .orFail()
        .exec();

      await this.sendPendingRefund(payment);

      const savedPayment = await this.paymentModel
        .findById(payment._id)
        .orFail()
        .exec();

      return savedPayment.refundStatus;
    } catch (error) {
      console.error('Refund failed, it will be tried again:', error);

      return RefundStatus.PENDING;
    }
  }

  // RETRY REFUNDS THAT WERE NOT SENT (RUNS EVERY 5 MINUTES)

  @Cron(CronExpression.EVERY_5_MINUTES)
  async retryPendingRefunds() {
    try {
      const payments = await this.paymentModel
        .find({
          refundStatus: RefundStatus.PENDING,
          razorpayRefundId: { $exists: false },
        })
        .limit(100)
        .exec();

      for (const payment of payments) {
        try {
          await this.sendPendingRefund(payment);
        } catch (error) {
          // One failed refund must not stop the others.
          console.error('Refund retry failed:', error);
        }
      }
    } catch (error) {
      console.error('Retrying refunds failed:', error);
    }
  }

  // HELPERS

  // Every click on Pay now gets the same Razorpay order.
  private async findOrCreatePayment(order: OrderDocument) {
    const existingPayment = await this.paymentModel
      .findOne({ order: order._id })
      .exec();

    if (existingPayment) {
      return existingPayment;
    }

    const razorpayOrder = await this.razorpayService.createOrder(
      Math.round(order.totalAmount * 100),
      CURRENCY,
      order._id.toString(),
    );

    try {
      return await this.paymentModel.create({
        order: order._id,
        user: order.user,
        razorpayOrderId: razorpayOrder.id,
        amount: razorpayOrder.amount,
        currency: razorpayOrder.currency,
      });
    } catch (error) {
      // A double click saved the payment first, so use that one.
      if (this.isDuplicateKeyError(error)) {
        return this.paymentModel
          .findOne({ order: order._id })
          .orFail()
          .exec();
      }

      throw error;
    }
  }

  private async processEvent({ event, payload }: RazorpayWebhookBody) {
    const payment = payload.payment?.entity;
    const refund = payload.refund?.entity;

    if (event === 'payment.captured' && payment) {
      await this.confirmPayment(payment);
    } else if (event === 'payment.failed' && payment?.order_id) {
      // The order stays unpaid, so the customer can try again.
      await this.paymentModel
        .updateOne(
          {
            razorpayOrderId: payment.order_id,
            status: PaymentStatus.CREATED,
          },
          { $set: { status: PaymentStatus.FAILED } },
        )
        .exec();
    } else if (
      (event === 'refund.processed' || event === 'refund.failed') &&
      refund
    ) {
      await this.saveRefund(refund);
    }
  }

  // Used by both verify and the webhook. Safe to run many times.
  private async confirmPayment(razorpayPayment: RazorpayPayment) {
    if (!razorpayPayment.order_id) {
      return;
    }

    const payment = await this.paymentModel
      .findOne({ razorpayOrderId: razorpayPayment.order_id })
      .exec();

    // Not a payment of this app.
    if (!payment) {
      return;
    }

    if (
      razorpayPayment.amount !== payment.amount ||
      razorpayPayment.currency !== payment.currency
    ) {
      console.error('Payment amount does not match:', razorpayPayment.id);
      return;
    }

    await this.markAsPaid(payment._id.toString(), razorpayPayment.id);

    const savedPayment = await this.paymentModel
      .findById(payment._id)
      .orFail()
      .exec();

    // A second payment for the same order is always returned.
    if (savedPayment.razorpayPaymentId !== razorpayPayment.id) {
      await this.sendRefund(razorpayPayment.id, razorpayPayment.amount);
      return;
    }

    await this.sendPendingRefund(savedPayment);
  }

  // Does nothing if no refund is needed or it was already sent.
  private async sendPendingRefund(payment: PaymentDocument) {
    if (
      payment.refundStatus !== RefundStatus.PENDING ||
      payment.razorpayRefundId ||
      !payment.razorpayPaymentId
    ) {
      return;
    }

    await this.sendRefund(payment.razorpayPaymentId, payment.amount);
  }

  private async sendRefund(razorpayPaymentId: string, amount: number) {
    const refund = await this.razorpayService.refundPayment(
      razorpayPaymentId,
      amount,
    );

    await this.saveRefund(refund);
  }

  // Payment and order are updated together, or not at all.
  private async markAsPaid(paymentId: string, razorpayPaymentId: string) {
    const session = await this.connection.startSession();

    try {
      await session.withTransaction(async () => {
        // Matches only the first time, so one order is never paid twice.
        const payment = await this.paymentModel
          .findOneAndUpdate(
            { _id: paymentId, status: { $ne: PaymentStatus.CAPTURED } },
            { $set: { status: PaymentStatus.CAPTURED, razorpayPaymentId } },
            { returnDocument: 'after', session },
          )
          .exec();

        if (!payment) {
          return;
        }

        const order = await this.orderModel
          .findOneAndUpdate(
            { _id: payment.order, status: OrderStatus.PENDING_PAYMENT },
            { $set: { status: OrderStatus.PAID } },
            { returnDocument: 'after', session },
          )
          .exec();

        // The order expired or was cancelled before the money arrived.
        if (!order) {
          await this.paymentModel
            .updateOne(
              { _id: paymentId },
              { $set: { refundStatus: RefundStatus.PENDING } },
              { session },
            )
            .exec();
        }
      });
    } finally {
      await session.endSession();
    }
  }

  private async saveRefund(refund: RazorpayRefund) {
    const statuses = {
      pending: RefundStatus.PENDING,
      processed: RefundStatus.PROCESSED,
      failed: RefundStatus.FAILED,
    };

    // Events can arrive late, so never change a refund that is processed.
    await this.paymentModel
      .updateOne(
        {
          razorpayPaymentId: refund.payment_id,
          refundStatus: { $ne: RefundStatus.PROCESSED },
        },
        {
          $set: {
            refundStatus: statuses[refund.status],
            razorpayRefundId: refund.id,
          },
        },
      )
      .exec();
  }

  private async saveWebhookEvent(eventId: string, event: string) {
    try {
      await this.webhookEventModel.create({ eventId, event });
    } catch (error) {
      // The same event was handled at the same moment.
      if (!this.isDuplicateKeyError(error)) {
        throw error;
      }
    }
  }

  private async buildVerifyResponse(paymentId: string) {
    const payment = await this.paymentModel.findById(paymentId).orFail().exec();
    const order = await this.orderModel.findById(payment.order).orFail().exec();

    let message = 'Payment is being processed';

    if (order.status === OrderStatus.PAID) {
      message = 'Payment successful';
    } else if (payment.refundStatus !== RefundStatus.NONE) {
      message =
        order.status === OrderStatus.CANCELLED
          ? 'Order was cancelled. Your payment will be refunded.'
          : 'Order had already expired. Your payment will be refunded.';
    }

    return {
      message,
      data: {
        orderId: order._id,
        orderStatus: order.status,
        paymentStatus: payment.status,
        refundStatus: payment.refundStatus,
      },
    };
  }

  private isDuplicateKeyError(error: unknown) {
    return (error as { code?: number }).code === 11000;
  }
}
