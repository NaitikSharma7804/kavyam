import { RazorpayProvider } from "./razorpay";
import type { PaymentProvider } from "./types";

export * from "./types";

let providerInstance: PaymentProvider | null = null;

export function getPaymentProvider(): PaymentProvider {
  if (!providerInstance) {
    // Swap implementation here when adding CashfreeProvider or PayUProvider
    providerInstance = new RazorpayProvider();
  }
  return providerInstance;
}
