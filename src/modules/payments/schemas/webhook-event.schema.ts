import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type WebhookEventDocument = HydratedDocument<WebhookEvent>;

// Webhook events that are already handled, so repeats can be skipped.
@Schema({ timestamps: true })
export class WebhookEvent {
  // The x-razorpay-event-id header. It works as the idempotency key.
  @Prop({ required: true, unique: true })
  eventId!: string;

  @Prop({ required: true })
  event!: string;
}

export const WebhookEventSchema = SchemaFactory.createForClass(WebhookEvent);
