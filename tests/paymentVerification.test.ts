import crypto from "crypto";
import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { RazorpayProvider } from "../src/lib/payment/razorpay";

describe("Razorpay Payment Verification", () => {
  const originalSecret = process.env.RAZORPAY_KEY_SECRET;
  const originalWebhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

  beforeEach(() => {
    process.env.RAZORPAY_KEY_SECRET = "test_secret_123456";
    process.env.RAZORPAY_WEBHOOK_SECRET = "test_webhook_secret_789";
  });

  afterEach(() => {
    process.env.RAZORPAY_KEY_SECRET = originalSecret;
    process.env.RAZORPAY_WEBHOOK_SECRET = originalWebhookSecret;
  });

  it("verifies valid Razorpay checkout payment signatures and rejects invalid ones", () => {
    const provider = new RazorpayProvider();
    const orderId = "order_Test123";
    const paymentId = "pay_Test456";

    const validSig = crypto
      .createHmac("sha256", "test_secret_123456")
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    expect(
      provider.verifySignature({ orderId, paymentId, signature: validSig })
    ).toBe(true);

    expect(
      provider.verifySignature({
        orderId,
        paymentId,
        signature: "0".repeat(validSig.length),
      })
    ).toBe(false);
  });

  it("verifies valid Razorpay webhook signatures and rejects tampered payloads", () => {
    const provider = new RazorpayProvider();
    const rawBody = JSON.stringify({ event: "payment.captured" });

    const validWebhookSig = crypto
      .createHmac("sha256", "test_webhook_secret_789")
      .update(rawBody)
      .digest("hex");

    expect(provider.verifyWebhookSignature(rawBody, validWebhookSig)).toBe(
      true
    );
    expect(
      provider.verifyWebhookSignature(rawBody + " ", validWebhookSig)
    ).toBe(false);
  });
});
