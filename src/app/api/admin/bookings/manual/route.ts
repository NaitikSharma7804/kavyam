import { NextResponse } from "next/server";
import { requireAdminUser } from "@/lib/auth/adminGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { adminManualBookingSchema } from "@/lib/validations";
import { calculatePricingQuote } from "@/lib/pricing";
import { generateBookingCode, generateQrToken } from "@/lib/serverCrypto";
import { sendBookingConfirmationEmail } from "@/lib/email/sendTicket";
import type { BookingRecord, EventRecord, SeatRecord, SeatTierRecord } from "@/types";

export async function POST(request: Request) {
  const guard = await requireAdminUser();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const parsed = adminManualBookingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid manual booking data" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const supabase = createSupabaseAdminClient();

    const [{ data: event }, { data: seats }, { data: tiers }, { count: bookedCount }] =
      await Promise.all([
        supabase.from("events").select("*").eq("id", data.eventId).single(),
        supabase
          .from("seats")
          .select("*")
          .eq("event_id", data.eventId)
          .in("id", data.seatIds),
        supabase
          .from("seat_tiers")
          .select("*")
          .eq("event_id", data.eventId),
        supabase
          .from("seats")
          .select("id", { count: "exact", head: true })
          .eq("event_id", data.eventId)
          .eq("status", "booked"),
      ]);

    if (!event) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

    const seatRows = (seats || []) as SeatRecord[];
    if (seatRows.length !== data.seatIds.length) {
      return NextResponse.json(
        { error: "Some seats not found" },
        { status: 400 }
      );
    }

    const unavailable = seatRows.filter((s) => s.status === "booked");
    if (unavailable.length > 0) {
      return NextResponse.json(
        {
          error: `Seats ${unavailable.map((s) => s.label).join(", ")} are already booked.`,
        },
        { status: 409 }
      );
    }

    const quote = calculatePricingQuote({
      seats: seatRows,
      tiers: (tiers || []) as SeatTierRecord[],
      event: event as EventRecord,
      confirmedSeatsSold: bookedCount || 0,
    });

    const totalAmount =
      data.amountPaid !== undefined ? data.amountPaid : quote.total;
    const bookingCode = generateBookingCode();
    const qrToken = generateQrToken(bookingCode);

    const { data: booking, error: bErr } = await supabase
      .from("bookings")
      .insert({
        booking_code: bookingCode,
        event_id: data.eventId,
        user_id: null,
        attendee_name: data.attendeeName,
        attendee_email: data.attendeeEmail.toLowerCase(),
        attendee_phone: data.attendeePhone,
        attendee_college: data.attendeeCollege,
        attendee_roll_no: data.attendeeRollNo || null,
        subtotal_amount: totalAmount,
        convenience_fee: 0,
        total_amount: totalAmount,
        seat_count: seatRows.length,
        seat_labels: seatRows.map((s) => s.label),
        pricing_tier_label: totalAmount === 0 ? "Guest / Comp" : "Offline / Manual",
        status: "pending",
        payment_provider: "manual",
        qr_token: qrToken,
      })
      .select("*")
      .single();

    if (bErr || !booking) {
      return NextResponse.json(
        { error: bErr?.message || "Failed to create manual booking" },
        { status: 500 }
      );
    }

    await supabase.from("booking_seats").insert(
      quote.items.map((item) => ({
        booking_id: booking.id,
        event_id: data.eventId,
        seat_id: item.seatId,
        seat_label: item.label,
        unit_price: data.amountPaid !== undefined ? Math.round(totalAmount / seatRows.length) : item.unitPrice,
        is_active: false,
      }))
    );

    const { data: confirmRes, error: cErr } = await supabase.rpc(
      "confirm_booking_atomic",
      {
        p_booking_id: booking.id,
        p_razorpay_payment_id: `MANUAL-${bookingCode}`,
        p_razorpay_signature: null,
      }
    );

    if (cErr || !confirmRes?.ok) {
      return NextResponse.json(
        { error: confirmRes?.error || "Failed to confirm manual booking" },
        { status: 409 }
      );
    }

    const { data: finalBooking } = await supabase
      .from("bookings")
      .select("*")
      .eq("id", booking.id)
      .single();

    if (finalBooking) {
      const emailRes = await sendBookingConfirmationEmail({
        booking: finalBooking as BookingRecord,
        event: event as EventRecord,
      });
      if (emailRes.sent) {
        await supabase
          .from("bookings")
          .update({ email_sent: true })
          .eq("id", booking.id);
      }
    }

    return NextResponse.json({ ok: true, booking: finalBooking });
  } catch (err) {
    console.error("Manual booking error:", err);
    return NextResponse.json(
      { error: "Unexpected error creating manual booking" },
      { status: 500 }
    );
  }
}
