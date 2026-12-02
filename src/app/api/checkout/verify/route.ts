import { NextResponse } from "next/server";
import { verifyPaymentSchema } from "@/lib/validations";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import {
  createSupabaseAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";
import { getPaymentProvider } from "@/lib/payment";
import { sendBookingConfirmationEmail } from "@/lib/email/sendTicket";
import type { BookingRecord, EventRecord } from "@/types";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`verify:${ip}`, 15, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many verification requests." },
        { status: 429 }
      );
    }

    if (!isSupabaseAdminConfigured()) {
      return NextResponse.json(
        { error: "Database not configured." },
        { status: 503 }
      );
    }

    const body = await request.json();
    const parsed = verifyPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid payment verification payload." },
        { status: 400 }
      );
    }

    const {
      bookingId,
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    } = parsed.data;

    const supabase = createSupabaseAdminClient();

    // Fetch pending booking and verify orderId matches
    const { data: booking, error: bErr } = await supabase
      .from("bookings")
      .select("*")
      .eq("id", bookingId)
      .single();

    if (bErr || !booking) {
      return NextResponse.json({ error: "Booking not found." }, { status: 404 });
    }

    if (booking.razorpay_order_id !== razorpay_order_id) {
      return NextResponse.json(
        { error: "Order ID mismatch." },
        { status: 400 }
      );
    }

    // Verify HMAC SHA256 signature server-side
    const provider = getPaymentProvider();
    const valid = provider.verifySignature({
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      signature: razorpay_signature,
    });

    if (!valid) {
      return NextResponse.json(
        { error: "Payment signature verification failed." },
        { status: 400 }
      );
    }

    // Atomically confirm booking and permanently mark seats booked
    const { data: confirmResult, error: confirmErr } = await supabase.rpc(
      "confirm_booking_atomic",
      {
        p_booking_id: bookingId,
        p_razorpay_payment_id: razorpay_payment_id,
        p_razorpay_signature: razorpay_signature,
      }
    );

    if (confirmErr || !confirmResult?.ok) {
      return NextResponse.json(
        {
          error:
            confirmResult?.error ||
            "Could not confirm booking due to seat conflict.",
          requiresRefund: confirmResult?.requiresRefund || false,
        },
        { status: 409 }
      );
    }

    // Fetch updated booking and event for email dispatch
    const [{ data: updatedBooking }, { data: event }] = await Promise.all([
      supabase.from("bookings").select("*").eq("id", bookingId).single(),
      supabase.from("events").select("*").eq("id", booking.event_id).single(),
    ]);

    if (updatedBooking && event && !updatedBooking.email_sent) {
      const emailRes = await sendBookingConfirmationEmail({
        booking: updatedBooking as BookingRecord,
        event: event as EventRecord,
      });

      if (emailRes.sent) {
        await supabase
          .from("bookings")
          .update({ email_sent: true })
          .eq("id", bookingId);
      }
    }

    return NextResponse.json({
      ok: true,
      bookingId,
      bookingCode: booking.booking_code,
      qrToken: booking.qr_token,
    });
  } catch (err) {
    console.error("Verify payment error:", err);
    return NextResponse.json(
      { error: "Failed to verify payment" },
      { status: 500 }
    );
  }
}
