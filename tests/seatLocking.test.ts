import { describe, expect, it } from "vitest";
import { getEffectiveSeatStatus } from "../src/lib/utils";
import {
  generateQrToken,
  verifyQrTokenFormat,
} from "../src/lib/serverCrypto";
import { lockSeatsSchema } from "../src/lib/validations";

describe("Seat Locking & QR Security", () => {
  it("treats expired locked seats as available lazily", () => {
    const pastIso = new Date(Date.now() - 60_000).toISOString();
    const futureIso = new Date(Date.now() + 60_000).toISOString();

    expect(
      getEffectiveSeatStatus({ status: "locked", locked_until: pastIso })
    ).toBe("available");

    expect(
      getEffectiveSeatStatus({ status: "locked", locked_until: futureIso })
    ).toBe("locked");

    expect(
      getEffectiveSeatStatus({ status: "booked", locked_until: null })
    ).toBe("booked");
  });

  it("validates lockSeatsSchema rejects empty seat lists", () => {
    const bad = lockSeatsSchema.safeParse({
      eventId: "00000000-0000-0000-0000-000000000001",
      seatIds: [],
      sessionId: "session-123456",
    });
    expect(bad.success).toBe(false);
  });

  it("generates and verifies HMAC-signed QR tokens and rejects tampered tokens", () => {
    const token = generateQrToken("FNK-7K9M2P");
    expect(verifyQrTokenFormat(token)).toBe(true);

    const tampered = token.replace("FNK-7K9M2P", "FNK-HACKED");
    expect(verifyQrTokenFormat(tampered)).toBe(false);
  });
});
