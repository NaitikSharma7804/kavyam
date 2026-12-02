import { z } from "zod";

export const lockSeatsSchema = z.object({
  eventId: z.string().uuid(),
  seatIds: z.array(z.string().uuid()).min(1).max(20),
  sessionId: z.string().min(8).max(128),
});

export const releaseSeatsSchema = z.object({
  eventId: z.string().uuid(),
  sessionId: z.string().min(8).max(128),
  seatIds: z.array(z.string().uuid()).optional(),
});

export const attendeeSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(100, "Full name is too long"),
  college: z
    .string()
    .trim()
    .min(2, "Please enter your college or organization")
    .max(120),
  email: z.string().trim().email("Please enter a valid email address"),
  phone: z
    .string()
    .trim()
    .regex(
      /^(\+91[\s-]?)?[6-9]\d{9}$/,
      "Enter a valid 10-digit Indian mobile number"
    ),
  rollNumber: z.string().trim().max(40).optional().or(z.literal("")),
  acceptedTerms: z.literal(true, {
    errorMap: () => ({ message: "You must accept the terms & refund policy" }),
  }),
});

export const createOrderSchema = z.object({
  eventId: z.string().uuid(),
  seatIds: z.array(z.string().uuid()).min(1).max(20),
  sessionId: z.string().min(8).max(128),
  attendee: attendeeSchema,
});

export const verifyPaymentSchema = z.object({
  bookingId: z.string().uuid(),
  razorpay_order_id: z.string().min(5),
  razorpay_payment_id: z.string().min(5),
  razorpay_signature: z.string().min(10),
});

export const adminSeatActionSchema = z.object({
  eventId: z.string().uuid(),
  seatIds: z.array(z.string().uuid()).min(1),
  action: z.enum(["block", "unblock"]),
});

export const adminManualBookingSchema = z.object({
  eventId: z.string().uuid(),
  seatIds: z.array(z.string().uuid()).min(1).max(20),
  attendeeName: z.string().trim().min(2).max(100),
  attendeeEmail: z.string().trim().email(),
  attendeePhone: z.string().trim().min(8).max(20),
  attendeeCollege: z.string().trim().min(2).max(120),
  attendeeRollNo: z.string().trim().max(40).optional(),
  amountPaid: z.number().int().min(0).optional(),
});

export const adminEventUpdateSchema = z.object({
  eventId: z.string().uuid(),
  title: z.string().trim().min(3).max(200),
  subtitle: z.string().trim().max(250).optional().nullable(),
  venue: z.string().trim().min(2).max(120),
  venue_address: z.string().trim().max(250).optional().nullable(),
  event_date: z.string().min(10),
  doors_open_label: z.string().trim().max(80).optional().nullable(),
  early_bird_cutoff: z.string().optional().nullable(),
  early_bird_limit: z.number().int().min(0).max(5000),
  early_bird_price: z.number().int().min(0).max(50000),
  max_seats_per_booking: z.number().int().min(1).max(20),
  convenience_fee_per_seat: z.number().int().min(0).max(1000),
  bookings_open: z.boolean(),
  tiers: z
    .array(
      z.object({
        id: z.string().uuid(),
        name: z.string().trim().min(1).max(80),
        early_bird_price: z.number().int().min(0).max(50000),
        regular_price: z.number().int().min(0).max(50000),
      })
    )
    .optional(),
});

export const qrScanSchema = z.object({
  qrToken: z.string().trim().min(5).max(300),
  eventId: z.string().uuid().optional(),
});
