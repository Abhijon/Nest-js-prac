import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  HydratedDocument,
  Schema as MongooseSchema,
  Types,
} from 'mongoose';
import { User } from '../../users/schemas/user.schema.js';
import { Order } from '../../orders/schemas/order.schema.js';
import { PaymentStatus } from '../../../common/enums/payment-status.enum.js';
import { RefundStatus } from '../../../common/enums/refund-status.enum.js';

export type PaymentDocument = HydratedDocument<Payment>;

@Schema({ timestamps: true })
export class Payment {
  // Unique: one order can have only one payment document.
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: Order.name,
    required: true,
    unique: true,
  })
  order!: Types.ObjectId;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: User.name,
    required: true,
  })
  user!: Types.ObjectId;

  @Prop({ required: true, unique: true })
  razorpayOrderId!: string;

  // Saved after the customer pays.
  @Prop({ index: true })
  razorpayPaymentId?: string;

  // In paise: 100 paise = 1 rupee.
  @Prop({ required: true, min: 0 })
  amount!: number;

  @Prop({ required: true })
  currency!: string;

  @Prop({
    type: String,
    enum: PaymentStatus,
    default: PaymentStatus.CREATED,
  })
  status!: PaymentStatus;

  @Prop({ type: String, enum: RefundStatus, default: RefundStatus.NONE })
  refundStatus!: RefundStatus;

  @Prop()
  razorpayRefundId?: string;
}

export const PaymentSchema = SchemaFactory.createForClass(Payment);
