import { createHmac, timingSafeEqual } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const RAZORPAY_API_URL = 'https://api.razorpay.com/v1';
const REQUEST_TIMEOUT_MS = 10_000;

export interface RazorpayOrder {
  id: string;
  amount: number;
  currency: string;
}

export interface RazorpayPayment {
  id: string;
  order_id: string | null;
  amount: number;
  currency: string;
  status: 'created' | 'authorized' | 'captured' | 'refunded' | 'failed';
}

export interface RazorpayRefund {
  id: string;
  payment_id: string;
  status: 'pending' | 'processed' | 'failed';
}

@Injectable()
export class RazorpayService {
  // The key ID is public. The two secrets must never leave the backend.
  readonly keyId: string;
  private readonly keySecret: string;
  private readonly webhookSecret: string;

  constructor(private readonly configService: ConfigService) {
    this.keyId = this.configService.get<string>('RAZORPAY_KEY_ID') ?? '';

    this.keySecret =
      this.configService.get<string>('RAZORPAY_KEY_SECRET') ?? '';

    this.webhookSecret =
      this.configService.get<string>('RAZORPAY_WEBHOOK_SECRET') ?? '';

    if (!this.keyId || !this.keySecret || !this.webhookSecret) {
      throw new Error('Razorpay environment variables are missing');
    }
  }

  // Amounts are in paise: 100 paise = 1 rupee.
  createOrder(
    amount: number,
    currency: string,
    receipt: string,
  ): Promise<RazorpayOrder> {
    return this.request<RazorpayOrder>('POST', '/orders', {
      amount,
      currency,
      receipt,
      payment_capture: 1,
    });
  }

  getPayment(paymentId: string): Promise<RazorpayPayment> {
    return this.request<RazorpayPayment>(
      'GET',
      `/payments/${encodeURIComponent(paymentId)}`,
    );
  }

  // The same payment always sends the same key, so a retry can't refund twice.
  refundPayment(paymentId: string, amount: number): Promise<RazorpayRefund> {
    return this.request<RazorpayRefund>(
      'POST',
      `/payments/${encodeURIComponent(paymentId)}/refund`,
      { amount, speed: 'normal' },
      { 'X-Refund-Idempotency': `refund-${paymentId}` },
    );
  }

  // Sent by the frontend after a successful payment.
  isValidPaymentSignature(
    razorpayOrderId: string,
    razorpayPaymentId: string,
    signature: string,
  ): boolean {
    return this.isValidSignature(
      `${razorpayOrderId}|${razorpayPaymentId}`,
      signature,
      this.keySecret,
    );
  }

  // Sent by Razorpay with every webhook.
  isValidWebhookSignature(rawBody: Buffer, signature: string): boolean {
    return this.isValidSignature(rawBody, signature, this.webhookSecret);
  }

  // HELPERS

  private isValidSignature(
    data: string | Buffer,
    signature: string,
    secret: string,
  ): boolean {
    const expected = Buffer.from(
      createHmac('sha256', secret).update(data).digest('hex'),
    );
    const received = Buffer.from(signature);

    return (
      received.length === expected.length && timingSafeEqual(received, expected)
    );
  }

  private async request<T>(
    method: 'GET' | 'POST',
    path: string,
    body?: object,
    headers: Record<string, string> = {},
  ): Promise<T> {
    const credentials = Buffer.from(
      `${this.keyId}:${this.keySecret}`,
    ).toString('base64');

    const response = await fetch(`${RAZORPAY_API_URL}${path}`, {
      method,
      headers: {
        Authorization: `Basic ${credentials}`,
        'Content-Type': 'application/json',
        ...headers,
      },
      ...(body && { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      throw new Error(
        `Razorpay ${method} ${path} failed (${response.status}): ${await response.text()}`,
      );
    }

    return (await response.json()) as T;
  }
}
