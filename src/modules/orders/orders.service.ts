import {
  BadRequestException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';

import { ConfigService } from '@nestjs/config';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Cron, CronExpression } from '@nestjs/schedule';
import type { ClientSession, Connection, Model } from 'mongoose';

import { Order, OrderDocument, OrderItem } from './schemas/order.schema.js';
import { Cart, CartDocument } from '../cart/schemas/cart.schema.js';
import {
  Product,
  ProductDocument,
} from '../products/schemas/product.schema.js';
import {
  Address,
  AddressDocument,
} from '../addresses/schemas/address.schema.js';
import { CreateOrderDto } from './dto/create-order.dto.js';
import { VerifyCancelOrderDto } from './dto/verify-cancel-order.dto.js';
import { PaymentsService } from '../payments/payments.service.js';
import { OrderStatus } from '../../common/enums/order-status.enum.js';
import { RefundStatus } from '../../common/enums/refund-status.enum.js';
import {
  getPagination,
  getPaginationMetadata,
} from '../../common/utils/pagination.util.js';

const ORDER_EXPIRY_MINUTES = 30;
const ESTIMATED_DELIVERY_DAYS = 10;
const CANCEL_OTP_EXPIRY_MINUTES = 10;

// Unpaid orders are just cancelled. Paid orders are also refunded.
const CANCELLABLE_STATUSES = [OrderStatus.PENDING_PAYMENT, OrderStatus.PAID];

const MINUTE_IN_MS = 60 * 1000;
const DAY_IN_MS = 24 * 60 * MINUTE_IN_MS;

@Injectable()
export class OrdersService {
  constructor(
    @InjectModel(Order.name)
    private readonly orderModel: Model<OrderDocument>,

    @InjectModel(Cart.name)
    private readonly cartModel: Model<CartDocument>,

    @InjectModel(Product.name)
    private readonly productModel: Model<ProductDocument>,

    @InjectModel(Address.name)
    private readonly addressModel: Model<AddressDocument>,

    @InjectConnection()
    private readonly connection: Connection,

    private readonly configService: ConfigService,

    private readonly paymentsService: PaymentsService,
  ) {}

  // CREATE ORDER FROM CART

  async create(userId: string, createOrderDto: CreateOrderDto) {
    const { addressId } = createOrderDto;

    let session: ClientSession | undefined;

    try {
      session = await this.connection.startSession();

      // Everything inside is saved together, or nothing is saved.
      const order = await session.withTransaction(async () => {
        // The address must belong to the logged-in user.
        const address = await this.addressModel
          .findOne({ _id: addressId, user: userId })
          .session(session!)
          .exec();

        if (!address) {
          throw new NotFoundException('Address not found');
        }

        // Empty the cart and get the items it had before.
        const cart = await this.cartModel
          .findOneAndUpdate(
            { user: userId, 'items.0': { $exists: true } },
            { $set: { items: [] } },
            { returnDocument: 'before', session },
          )
          .exec();

        if (!cart) {
          throw new BadRequestException('Cart is empty');
        }

        const orderItems: OrderItem[] = [];

        for (const item of cart.items) {
          // Reduce the stock only if enough is left.
          const product = await this.productModel
            .findOneAndUpdate(
              {
                _id: item.product,
                isActive: true,
                stock: { $gte: item.quantity },
              },
              { $inc: { stock: -item.quantity } },
              { returnDocument: 'after', session },
            )
            .exec();

          if (!product) {
            throw new BadRequestException(
              'Some items in your cart are unavailable or out of stock. Please review your cart.',
            );
          }

          orderItems.push({
            product: product._id,
            name: product.name,
            price: product.price,
            quantity: item.quantity,
          });
        }

        const now = Date.now();

        const [createdOrder] = await this.orderModel.create(
          [
            {
              user: userId,
              items: orderItems,
              shippingAddress: {
                fullName: address.fullName,
                phone: address.phone,
                addressLine1: address.addressLine1,
                addressLine2: address.addressLine2,
                city: address.city,
                state: address.state,
                pincode: address.pincode,
              },
              totalAmount: this.calculateTotal(orderItems),
              status: OrderStatus.PENDING_PAYMENT,
              expiresAt: new Date(now + ORDER_EXPIRY_MINUTES * MINUTE_IN_MS),
              estimatedDeliveryDate: new Date(
                now + ESTIMATED_DELIVERY_DAYS * DAY_IN_MS,
              ),
            },
          ],
          { session },
        );

        return createdOrder;
      });

      return {
        message: 'Order created successfully',
        data: order,
      };
    } catch (error) {
      // Expected errors, such as a wrong address or an empty cart.
      if (error instanceof HttpException) {
        throw error;
      }

      console.error('Create order failed:', error);

      throw new InternalServerErrorException('Failed to create order');
    } finally {
      await session?.endSession();
    }
  }

  // GET MY ORDERS WITH PAGINATION

  async findAll(userId: string, page?: string, limit?: string) {
    const pagination = getPagination({ page, limit });

    const filter = { user: userId };

    const [orders, totalItems] = await Promise.all([
      this.orderModel
        .find(filter)
        .sort({ _id: -1 })
        .skip(pagination.skip)
        .limit(pagination.limit)
        .exec(),

      this.orderModel.countDocuments(filter).exec(),
    ]);

    return {
      message: 'Orders retrieved successfully',
      data: orders,
      pagination: getPaginationMetadata(
        pagination.page,
        pagination.limit,
        totalItems,
      ),
    };
  }

  // GET MY ORDER BY ID

  async findOne(userId: string, orderId: string) {
    const order = await this.orderModel
      .findOne({ _id: orderId, user: userId })
      .exec();

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    return {
      message: 'Order retrieved successfully',
      data: order,
    };
  }

  // REQUEST ORDER CANCELLATION

  async requestCancel(userId: string, orderId: string) {
    await this.findCancellableOrder(userId, orderId);

    const otpExpiresAt = new Date(
      Date.now() + CANCEL_OTP_EXPIRY_MINUTES * MINUTE_IN_MS,
    );

    await this.orderModel
      .updateOne(
        { _id: orderId, user: userId },
        { $set: { cancelOtpExpiresAt: otpExpiresAt } },
      )
      .exec();

    return {
      message: 'Please enter the OTP to cancel your order',
      data: { orderId, otpExpiresAt },
    };
  }

  // CANCEL ORDER WITH OTP

  async verifyCancel(
    userId: string,
    orderId: string,
    verifyCancelOrderDto: VerifyCancelOrderDto,
  ) {
    const order = await this.findCancellableOrder(userId, orderId);

    if (!order.cancelOtpExpiresAt || order.cancelOtpExpiresAt <= new Date()) {
      throw new BadRequestException(
        'OTP has expired. Please request cancellation again.',
      );
    }

    const staticOtp = this.configService.getOrThrow<string>('STATIC_OTP');

    if (verifyCancelOrderDto.otp !== staticOtp) {
      throw new BadRequestException('Invalid OTP');
    }

    try {
      const wasPaid = await this.cancelOrder(userId, orderId);

      // Sent after the transaction. If it fails, a job tries it again.
      const refundStatus = wasPaid
        ? await this.paymentsService.refundOrder(orderId)
        : RefundStatus.NONE;

      return {
        message: wasPaid
          ? 'Order cancelled successfully. Your payment will be refunded.'
          : 'Order cancelled successfully',
        data: {
          orderId,
          orderStatus: OrderStatus.CANCELLED,
          refundStatus,
        },
      };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }

      console.error('Cancel order failed:', error);

      throw new InternalServerErrorException('Failed to cancel order');
    }
  }

  // EXPIRE UNPAID ORDERS (RUNS EVERY MINUTE)

  @Cron(CronExpression.EVERY_MINUTE)
  async expireUnpaidOrders() {
    try {
      const orders = await this.orderModel
        .find({
          status: OrderStatus.PENDING_PAYMENT,
          expiresAt: { $lte: new Date() },
        })
        .limit(100)
        .exec();

      for (const order of orders) {
        await this.expireOrder(order._id.toString());
      }
    } catch (error) {
      console.error('Expiring unpaid orders failed:', error);
    }
  }

  // HELPERS

  private async findCancellableOrder(userId: string, orderId: string) {
    const order = await this.orderModel
      .findOne({ _id: orderId, user: userId })
      .exec();

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (order.status === OrderStatus.CANCELLED) {
      throw new BadRequestException('Order is already cancelled');
    }

    if (!CANCELLABLE_STATUSES.includes(order.status)) {
      throw new BadRequestException('This order can no longer be cancelled');
    }

    return order;
  }

  // Order, stock and refund status are updated together, or not at all.
  private async cancelOrder(userId: string, orderId: string) {
    const session = await this.connection.startSession();

    try {
      return await session.withTransaction(async () => {
        // Matches only the first time, so stock is never returned twice.
        const order = await this.orderModel
          .findOneAndUpdate(
            {
              _id: orderId,
              user: userId,
              status: { $in: CANCELLABLE_STATUSES },
            },
            {
              $set: {
                status: OrderStatus.CANCELLED,
                cancelledAt: new Date(),
              },
            },
            { returnDocument: 'before', session },
          )
          .exec();

        if (!order) {
          throw new BadRequestException(
            'This order can no longer be cancelled',
          );
        }

        await this.restoreStock(order.items, session);

        // The status it had before this update.
        const wasPaid = order.status === OrderStatus.PAID;

        if (wasPaid) {
          await this.paymentsService.markForRefund(orderId, session);
        }

        return wasPaid;
      });
    } finally {
      await session.endSession();
    }
  }

  // Put the reserved stock back on sale.
  private async restoreStock(items: OrderItem[], session: ClientSession) {
    for (const item of items) {
      await this.productModel
        .updateOne(
          { _id: item.product },
          { $inc: { stock: item.quantity } },
          { session },
        )
        .exec();
    }
  }

  private async expireOrder(orderId: string) {
    const session = await this.connection.startSession();

    try {
      await session.withTransaction(async () => {
        // Matches only if the order is still unpaid.
        const order = await this.orderModel
          .findOneAndUpdate(
            { _id: orderId, status: OrderStatus.PENDING_PAYMENT },
            { $set: { status: OrderStatus.EXPIRED } },
            { returnDocument: 'after', session },
          )
          .exec();

        if (!order) {
          return;
        }

        await this.restoreStock(order.items, session);
      });
    } finally {
      await session.endSession();
    }
  }

  private calculateTotal(items: OrderItem[]) {
    const total = items.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0,
    );

    return Math.round(total * 100) / 100;
  }
}
