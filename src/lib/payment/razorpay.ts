import crypto from "crypto";
import Razorpay from "razorpay";
import type {
  CreatePaymentOrderInput,
  PaymentOrderResult,
  PaymentProvider,
  RefundPaymentInput,
  RefundPaymentResult,
  VerifyPaymentInput,
} from "./types";

export class RazorpayProvider implements PaymentProvider {
  readonly name = "razorpay";

  private getClient(): Razorpay {
    const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;

    if (!keyId || !keySecret) {
      throw new Error(
        "Missing NEXT_PUBLIC_RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET."
      );
    }

    return new Razorpay({
      key_id: keyId,
      key_secret: keySecret,
    });
  }

  async createOrder(
    input: CreatePaymentOrderInput
  ): Promise<PaymentOrderResult> {
    const client = this.getClient();
    const order = await client.orders.create({
      amount: input.amountInPaise,
      currency: input.currency,
      receipt: input.receipt,
      notes: input.notes,
    });

    return {
      providerOrderId: order.id,
      amountInPaise: Number(order.amount),
      currency: order.currency,
      receipt: order.receipt || input.receipt,
    };
  }

  verifySignature(input: VerifyPaymentInput): boolean {
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keySecret) return false;

    const payload = `${input.orderId}|${input.paymentId}`;
    const expectedSignature = crypto
      .createHmac("sha256", keySecret)
      .update(payload)
      .digest("hex");

    try {
      return crypto.timingSafeEqual(
        Buffer.from(expectedSignature, "utf8"),
        Buffer.from(input.signature, "utf8")
      );
    } catch {
      return false;
    }
  }

  verifyWebhookSignature(rawBody: string, signatureHeader: string): boolean {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!webhookSecret || !signatureHeader) return false;

    const expectedSignature = crypto
      .createHmac("sha256", webhookSecret)
      .update(rawBody)
      .digest("hex");

    try {
      return crypto.timingSafeEqual(
        Buffer.from(expectedSignature, "utf8"),
        Buffer.from(signatureHeader, "utf8")
      );
    } catch {
      return false;
    }
  }

  async refundPayment(
    input: RefundPaymentInput
  ): Promise<RefundPaymentResult> {
    const client = this.getClient();
    const refund = await client.payments.refund(input.paymentId, {
      amount: input.amountInPaise,
      notes: input.notes,
    });

    return {
      refundId: refund.id,
      status: refund.status || "processed",
    };
  }
}
