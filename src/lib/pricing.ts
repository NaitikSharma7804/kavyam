import type {
  EventRecord,
  PricingQuote,
  PricingQuoteItem,
  SeatRecord,
  SeatTierRecord,
} from "@/types";
import { SEAT_MATRIX_CONFIG } from "@/config/eventConfig";

export interface EarlyBirdState {
  isActive: boolean;
  reason: "active" | "cutoff_passed" | "limit_reached" | "disabled";
  remainingEarlyBirdSeats: number;
}

/**
 * Determines whether Early Bird pricing currently applies based on:
 * 1. Early Bird cutoff timestamp (if configured)
 * 2. Early Bird quantity limit vs confirmed tickets sold so far
 */
export function evaluateEarlyBirdState(
  event: Pick<
    EventRecord,
    "early_bird_cutoff" | "early_bird_limit" | "early_bird_price"
  >,
  confirmedSeatsSold: number,
  now: Date = new Date()
): EarlyBirdState {
  const remaining = Math.max(0, event.early_bird_limit - confirmedSeatsSold);

  if (event.early_bird_limit <= 0) {
    return { isActive: false, reason: "disabled", remainingEarlyBirdSeats: 0 };
  }

  if (confirmedSeatsSold >= event.early_bird_limit) {
    return {
      isActive: false,
      reason: "limit_reached",
      remainingEarlyBirdSeats: 0,
    };
  }

  if (event.early_bird_cutoff) {
    const cutoff = new Date(event.early_bird_cutoff);
    if (now.getTime() > cutoff.getTime()) {
      return {
        isActive: false,
        reason: "cutoff_passed",
        remainingEarlyBirdSeats: 0,
      };
    }
  }

  return {
    isActive: true,
    reason: "active",
    remainingEarlyBirdSeats: remaining,
  };
}

/**
 * Resolves the authoritative unit price for a single seat.
 * Precedence:
 * 1. Explicit seat.price_override (DB row/seat-level override)
 * 2. Row override from /config/seatMatrix.json (rowPriceOverrides)
 * 3. Tier Early Bird price (or event.early_bird_price) when Early Bird is active
 * 4. Tier Regular price
 */
export function resolveSeatUnitPrice(
  seat: Pick<SeatRecord, "row_label" | "tier_key" | "price_override">,
  tiersByKey: Map<string, SeatTierRecord>,
  event: Pick<
    EventRecord,
    "early_bird_price" | "early_bird_cutoff" | "early_bird_limit"
  >,
  isEarlyBirdActive: boolean
): { unitPrice: number; tierName: string; isEarlyBird: boolean } {
  const tier = tiersByKey.get(seat.tier_key);
  const tierName = tier?.name ?? seat.tier_key.toUpperCase();

  if (seat.price_override !== null && seat.price_override !== undefined) {
    return {
      unitPrice: seat.price_override,
      tierName,
      isEarlyBird: false,
    };
  }

  const rowOverride = SEAT_MATRIX_CONFIG.rowPriceOverrides?.[seat.row_label];
  if (isEarlyBirdActive) {
    if (rowOverride?.earlyBirdPrice !== undefined) {
      return {
        unitPrice: rowOverride.earlyBirdPrice,
        tierName: `${tierName} (Early Bird)`,
        isEarlyBird: true,
      };
    }
    const ebPrice = tier?.early_bird_price ?? event.early_bird_price;
    return {
      unitPrice: ebPrice,
      tierName: `${tierName} (Early Bird)`,
      isEarlyBird: true,
    };
  }

  if (rowOverride?.regularPrice !== undefined) {
    return {
      unitPrice: rowOverride.regularPrice,
      tierName,
      isEarlyBird: false,
    };
  }

  return {
    unitPrice: tier?.regular_price ?? 500,
    tierName,
    isEarlyBird: false,
  };
}

/**
 * Authoritative server-side pricing calculator.
 * Never trusts amounts from the client — calculates strictly from DB seat records & event config.
 */
export function calculatePricingQuote(params: {
  seats: SeatRecord[];
  tiers: SeatTierRecord[];
  event: EventRecord;
  confirmedSeatsSold: number;
  now?: Date;
}): PricingQuote {
  const { seats, tiers, event, confirmedSeatsSold, now = new Date() } = params;
  const tiersByKey = new Map(tiers.map((t) => [t.tier_key, t]));
  const ebState = evaluateEarlyBirdState(event, confirmedSeatsSold, now);

  const items: PricingQuoteItem[] = seats.map((seat) => {
    const resolved = resolveSeatUnitPrice(
      seat,
      tiersByKey,
      event,
      ebState.isActive
    );
    return {
      seatId: seat.id,
      label: seat.label,
      rowLabel: seat.row_label,
      tierKey: seat.tier_key,
      tierName: resolved.tierName,
      unitPrice: resolved.unitPrice,
      isEarlyBird: resolved.isEarlyBird,
    };
  });

  const subtotal = items.reduce((sum, item) => sum + item.unitPrice, 0);
  const convenienceFee =
    (event.convenience_fee_per_seat || 0) * items.length;
  const total = subtotal + convenienceFee;

  const hasEarlyBird = items.some((i) => i.isEarlyBird);
  const pricingLabel = hasEarlyBird ? "Early Bird" : "Regular";

  return {
    items,
    seatCount: items.length,
    subtotal,
    convenienceFee,
    total,
    isEarlyBirdActive: ebState.isActive,
    pricingLabel,
  };
}
