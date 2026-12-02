export type SeatStatus = "available" | "booked" | "locked" | "blocked";

export type UserRole = "user" | "admin";

export type BookingStatus =
  | "pending"
  | "confirmed"
  | "failed"
  | "cancelled"
  | "refunded";

export interface SeatTierConfig {
  id: string;
  name: string;
  description?: string;
  earlyBirdPrice: number;
  regularPrice: number;
  color: string;
  sortOrder: number;
}

export interface SeatRowConfig {
  row: string;
  tier: string;
  seats: Array<number | null>;
}

export interface SeatMatrixConfig {
  hallName: string;
  stageLabel: string;
  stagePosition: "top" | "bottom";
  tiers: SeatTierConfig[];
  rowPriceOverrides?: Record<string, { earlyBirdPrice?: number; regularPrice?: number }>;
  blockedSeats: string[];
  rows: SeatRowConfig[];
}

export interface EventRecord {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  performer_name: string;
  performer_bio: string | null;
  venue: string;
  venue_address: string | null;
  event_date: string;
  doors_open_label: string | null;
  early_bird_cutoff: string | null;
  early_bird_limit: number;
  early_bird_price: number;
  max_seats_per_booking: number;
  seat_lock_seconds: number;
  convenience_fee_per_seat: number;
  bookings_open: boolean;
  banner_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface SeatTierRecord {
  id: string;
  event_id: string;
  tier_key: string;
  name: string;
  description: string | null;
  early_bird_price: number;
  regular_price: number;
  color: string;
  sort_order: number;
}

export interface SeatRecord {
  id: string;
  event_id: string;
  row_label: string;
  seat_number: number;
  label: string;
  tier_key: string;
  col_index: number;
  status: SeatStatus;
  locked_by: string | null;
  locked_session_id: string | null;
  locked_until: string | null;
  price_override: number | null;
}

export interface SeatWithEffectiveStatus extends SeatRecord {
  effectiveStatus: SeatStatus;
  effectivePrice: number;
  isEarlyBirdApplied: boolean;
}

export interface BookingRecord {
  id: string;
  booking_code: string;
  event_id: string;
  user_id: string | null;
  attendee_name: string;
  attendee_email: string;
  attendee_phone: string;
  attendee_college: string;
  attendee_roll_no: string | null;
  subtotal_amount: number;
  convenience_fee: number;
  total_amount: number;
  seat_count: number;
  seat_labels: string[];
  pricing_tier_label: string;
  status: BookingStatus;
  payment_provider: string;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  razorpay_signature: string | null;
  qr_token: string;
  email_sent: boolean;
  checked_in: boolean;
  checked_in_at: string | null;
  checked_in_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProfileRecord {
  id: string;
  email: string | null;
  full_name: string | null;
  phone: string | null;
  college: string | null;
  role: UserRole;
  created_at: string;
}

export interface PricingQuoteItem {
  seatId: string;
  label: string;
  rowLabel: string;
  tierKey: string;
  tierName: string;
  unitPrice: number;
  isEarlyBird: boolean;
}

export interface PricingQuote {
  items: PricingQuoteItem[];
  seatCount: number;
  subtotal: number;
  convenienceFee: number;
  total: number;
  isEarlyBirdActive: boolean;
  pricingLabel: string;
}
