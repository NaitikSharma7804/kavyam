import { NextResponse } from "next/server";
import { createOrderSchema } from "@/lib/validations";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import {
  createSupabaseAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { calculatePricingQuote } from "@/lib/pricing";
import { getPaymentProvider } from "@/lib/payment";
import { generateBookingCode, generateQrToken } from "@/lib/serverCrypto";
import type { EventRecord, SeatRecord, SeatTierRecord } from "@/types";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`order:${ip}`, 10, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        {
          error: `Too many payment attempts. Please wait ${rl.retryAfterSeconds}s.`,
        },
        { status: 429 }
      );
    }

    if (!isSupabaseAdminConfigured()) {
      return NextResponse.json(
        { error: "Database is not configured." },
        { status: 503 }
      );
    }

    const body = await request.json();
    const parsed = createOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid checkout data" },
        { status: 400 }
      );
    }

    const { eventId, seatIds, sessionId, attendee } = parsed.data;
    const supabaseAdmin = createSupabaseAdminClient();
    const supabaseServer = await createSupabaseServerClient();
    const authUser = supabaseServer
      ? (await supabaseServer.auth.getUser()).data.user
      : null;

    // 1. Fetch event
    const { data: event, error: eventErr } = await supabaseAdmin
      .from("events")
      .select("*")
      .eq("id", eventId)
      .single();

    if (eventErr || !event) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }
    const eventRecord = event as EventRecord;

    if (!eventRecord.bookings_open) {
      return NextResponse.json(
        { error: "Bookings are currently closed for this event." },
        { status: 403 }
      );
    }

    // 2. Ensure seats are atomically locked by this session (renews/validates lock)
    const { data: lockResult, error: lockErr } = await supabaseAdmin.rpc(
      "lock_seats",
      {
        p_event_id: eventId,
        p_seat_ids: seatIds,
        p_session_id: sessionId,
        p_user_id: authUser?.id || null,
        p_lock_seconds: eventRecord.seat_lock_seconds || 480,
        p_max_seats: eventRecord.max_seats_per_booking || 6,
      }
    );

    if (lockErr || !lockResult?.ok) {
      return NextResponse.json(
        {
          error:
            lockResult?.error ||
            "Your seat hold expired or seats are unavailable.",
        },
        { status: 409 }
      );
    }

    // 3. Fetch authoritative seats, tiers, and confirmed booked count to compute price SERVER-SIDE
    const [{ data: seats }, { data: tiers }, { count: bookedCount }] =
      await Promise.all([
        supabaseAdmin
          .from("seats")
          .select("*")
          .eq("event_id", eventId)
          .in("id", seatIds)
          .order("label", { ascending: true }),
        supabaseAdmin
          .from("seat_tiers")
          .select("*")
          .eq("event_id", eventId)
          .order("sort_order", { ascending: true }),
        supabaseAdmin
          .from("seats")
          .select("id", { count: "exact", head: true })
          .eq("event_id", eventId)
          .eq("status", "booked"),
      ]);

    const seatRows = (seats || []) as SeatRecord[];
    if (seatRows.length !== seatIds.length) {
      return NextResponse.json(
        { error: "Some selected seats could not be found." },
        { status: 400 }
      );
    }

    const quote = calculatePricingQuote({
      seats: seatRows,
      tiers: (tiers || []) as SeatTierRecord[],
      event: eventRecord,
      confirmedSeatsSold: bookedCount || 0,
    });

    // 4. Create booking record (pending) and Razorpay order
    const bookingCode = generateBookingCode();
    const qrToken = generateQrToken(bookingCode);
    const amountInPaise = quote.total * 100;

    const paymentProvider = getPaymentProvider();
    const paymentOrder = await paymentProvider.createOrder({
      amountInPaise,
      currency: "INR",
      receipt: bookingCode,
      notes: {
        eventId,
        bookingCode,
        seats: quote.items.map((i) => i.label).join(","),
        attendeeEmail: attendee.email,
      },
    });

    const { data: booking, error: bookingErr } = await supabaseAdmin
      .from("bookings")
      .insert({
        booking_code: bookingCode,
        event_id: eventId,
        user_id: authUser?.id || null,
        attendee_name: attendee.fullName,
        attendee_email: attendee.email.toLowerCase(),
        attendee_phone: attendee.phone,
        attendee_college: attendee.college,
        attendee_roll_no: attendee.rollNumber || null,
        subtotal_amount: quote.subtotal,
        convenience_fee: quote.convenienceFee,
        total_amount: quote.total,
        seat_count: quote.seatCount,
        seat_labels: quote.items.map((i) => i.label),
        pricing_tier_label: quote.pricingLabel,
        status: "pending",
        payment_provider: paymentProvider.name,
        razorpay_order_id: paymentOrder.providerOrderId,
        qr_token: qrToken,
        lock_session_id: sessionId,
      })
      .select("*")
      .single();

    if (bookingErr || !booking) {
      console.error("Failed to create pending booking:", bookingErr);
      return NextResponse.json(
        { error: "Could not initialize booking record." },
        { status: 500 }
      );
    }

    // Insert booking_seats with is_active = false until payment is confirmed
    const bookingSeatsPayload = quote.items.map((item) => ({
      booking_id: booking.id,
      event_id: eventId,
      seat_id: item.seatId,
      seat_label: item.label,
      unit_price: item.unitPrice,
      is_active: false,
    }));

    const { error: bsErr } = await supabaseAdmin
      .from("booking_seats")
      .insert(bookingSeatsPayload);

    if (bsErr) {
      console.error("Failed to insert booking_seats:", bsErr);
      return NextResponse.json(
        { error: "Could not attach seats to booking." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      bookingId: booking.id,
      bookingCode: booking.booking_code,
      qrToken: booking.qr_token,
      orderId: paymentOrder.providerOrderId,
      amountInPaise: paymentOrder.amountInPaise,
      currency: paymentOrder.currency,
      keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
      lockedUntil: lockResult.lockedUntil,
      quote,
    });
  } catch (err) {
    console.error("Create order error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to create payment order",
      },
      { status: 500 }
    );
  }
}
