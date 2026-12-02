import crypto from "crypto";

export function generateBookingCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    suffix += chars[bytes[i] % chars.length];
  }
  return `FNK-${suffix}`;
}

export function generateQrToken(bookingCode: string): string {
  const secret =
    process.env.QR_SIGNING_SECRET ||
    process.env.RAZORPAY_KEY_SECRET ||
    "funkaar-vkt-hall-dev-secret";
  const nonce = crypto.randomBytes(8).toString("hex");
  const payload = `${bookingCode}.${nonce}`;
  const sig = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("hex")
    .slice(0, 16);
  return `${payload}.${sig}`;
}

export function verifyQrTokenFormat(token: string): boolean {
  const parts = token.trim().split(".");
  if (parts.length !== 3) return false;
  const [code, nonce, sig] = parts;
  if (!code.startsWith("FNK-") || nonce.length < 8 || sig.length !== 16) {
    return false;
  }
  const secret =
    process.env.QR_SIGNING_SECRET ||
    process.env.RAZORPAY_KEY_SECRET ||
    "funkaar-vkt-hall-dev-secret";
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${code}.${nonce}`)
    .digest("hex")
    .slice(0, 16);
  try {
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  } catch {
    return false;
  }
}
