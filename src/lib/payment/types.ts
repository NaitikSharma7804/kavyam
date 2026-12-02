export interface CreatePaymentOrderInput {
  amountInPaise: number;
  currency: "INR";
  receipt: string;
  notes?: Record<string, string>;
}

export interface PaymentOrderResult {
  providerOrderId: string;
  amountInPaise: number;
  currency: string;
  receipt: string;
}

export interface VerifyPaymentInput {
  orderId: string;
  paymentId: string;
  signature: string;
}

export interface RefundPaymentInput {
  paymentId: string;
  amountInPaise?: number;
  notes?: Record<string, string>;
}

export interface RefundPaymentResult {
  refundId: string;
  status: string;
}

/**
 * PaymentProvider abstraction so Razorpay can be swapped for Cashfree, PayU,
 * or another gateway without rewriting checkout/booking orchestration.
 */
export interface PaymentProvider {
  readonly name: string;
  createOrder(input: CreatePaymentOrderInput): Promise<PaymentOrderResult>;
  verifySignature(input: VerifyPaymentInput): boolean;
  verifyWebhookSignature(rawBody: string, signatureHeader: string): boolean;
  refundPayment(input: RefundPaymentInput): Promise<RefundPaymentResult>;
}
