import { describe, expect, it } from "vitest";
import {
  calculatePricingQuote,
  evaluateEarlyBirdState,
} from "../src/lib/pricing";
import type { EventRecord, SeatRecord, SeatTierRecord } from "../src/types";

const baseEvent: EventRecord = {
  id: "ev-1",
  slug: "kavyam-2026",
  title: "Funkaar Presents: Kavyam",
  subtitle: null,
  performer_name: "Manhar Seth",
  performer_bio: null,
  venue: "Vivekanand Auditorium MIT-WPU Kothrud Pune",
  venue_address: null,
  event_date: "2026-12-20T18:30:00+05:30",
  doors_open_label: "5:45 PM IST",
  early_bird_cutoff: "2026-12-15T23:59:59+05:30",
  early_bird_limit: 200,
  early_bird_price: 400,
  max_seats_per_booking: 6,
  seat_lock_seconds: 480,
  convenience_fee_per_seat: 0,
  bookings_open: true,
  banner_url: null,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
};

const tiers: SeatTierRecord[] = [
  {
    id: "t-vip",
    event_id: "ev-1",
    tier_key: "vip",
    name: "Royal Front",
    description: null,
    early_bird_price: 400,
    regular_price: 750,
    color: "#e6b85c",
    sort_order: 1,
  },
  {
    id: "t-reg",
    event_id: "ev-1",
    tier_key: "regular",
    name: "Grand Gallery",
    description: null,
    early_bird_price: 400,
    regular_price: 450,
    color: "#38bdf8",
    sort_order: 3,
  },
];

const seats: SeatRecord[] = [
  {
    id: "s-1",
    event_id: "ev-1",
    row_label: "A",
    seat_number: 5,
    label: "A5",
    tier_key: "vip",
    col_index: 4,
    status: "available",
    locked_by: null,
    locked_session_id: null,
    locked_until: null,
    price_override: null,
  },
  {
    id: "s-2",
    event_id: "ev-1",
    row_label: "M",
    seat_number: 10,
    label: "M10",
    tier_key: "regular",
    col_index: 9,
    status: "available",
    locked_by: null,
    locked_session_id: null,
    locked_until: null,
    price_override: null,
  },
];

describe("Pricing Engine", () => {
  it("applies Early Bird ₹400 pricing when before cutoff and under seat limit", () => {
    const quote = calculatePricingQuote({
      seats,
      tiers,
      event: baseEvent,
      confirmedSeatsSold: 50,
      now: new Date("2026-12-10T12:00:00+05:30"),
    });

    expect(quote.isEarlyBirdActive).toBe(true);
    expect(quote.pricingLabel).toBe("Early Bird");
    expect(quote.subtotal).toBe(800);
    expect(quote.total).toBe(800);
  });

  it("switches to tier Regular/VIP pricing once Early Bird limit is reached", () => {
    const eb = evaluateEarlyBirdState(
      baseEvent,
      200,
      new Date("2026-12-10T12:00:00+05:30")
    );
    expect(eb.isActive).toBe(false);
    expect(eb.reason).toBe("limit_reached");

    const quote = calculatePricingQuote({
      seats,
      tiers,
      event: baseEvent,
      confirmedSeatsSold: 200,
      now: new Date("2026-12-10T12:00:00+05:30"),
    });

    expect(quote.isEarlyBirdActive).toBe(false);
    expect(quote.subtotal).toBe(750 + 450);
    expect(quote.total).toBe(1200);
  });

  it("switches to Regular pricing once Early Bird cutoff date has passed", () => {
    const quote = calculatePricingQuote({
      seats,
      tiers,
      event: { ...baseEvent, convenience_fee_per_seat: 20 },
      confirmedSeatsSold: 10,
      now: new Date("2026-12-16T10:00:00+05:30"),
    });

    expect(quote.isEarlyBirdActive).toBe(false);
    expect(quote.convenienceFee).toBe(40);
    expect(quote.total).toBe(750 + 450 + 40);
  });

  it("honors explicit seat price_override above tier pricing", () => {
    const overriddenSeats: SeatRecord[] = [
      { ...seats[0], price_override: 999 },
    ];
    const quote = calculatePricingQuote({
      seats: overriddenSeats,
      tiers,
      event: baseEvent,
      confirmedSeatsSold: 0,
      now: new Date("2026-12-10T12:00:00+05:30"),
    });

    expect(quote.subtotal).toBe(999);
  });
});
