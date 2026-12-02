import { NextResponse } from "next/server";
import { getPaymentProvider } from "@/lib/payment";
import {
  createSupabaseAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";
import { sendBookingConfirmationEmail } from "@/lib/email/sendTicket";
import type { BookingRecord, EventRecord } from "@/types";

export async function POST(request: Request) {
  try {
    if (!isSupabaseAdminConfigured()) {
      return NextResponse.json({ ok: true, skipped: "no_db" });
    }

    const rawBody = await request.text();
    const signature = request.headers.get("x-razorpay-signature") || "";

    const provider = getPaymentProvider();
    if (!provider.verifyWebhookSignature(rawBody, signature)) {
      return NextResponse.json(
        { error: "Invalid webhook signature" },
        { status: 400 }
      );
    }

    const payload = JSON.parse(rawBody);
    const eventType: string = payload.event || "unknown";
    const paymentEntity = payload?.payload?.payment?.entity;
    const orderEntity = payload?.payload?.order?.entity;

    // Razorpay sends x-razorpay-event-id header; fallback to composite key for idempotency
    const headerEventId = request.headers.get("x-razorpay-event-id");
    const providerEventId =
      headerEventId ||
      `${eventType}:${paymentEntity?.id || orderEntity?.id || Date.now()}`;

    const supabase = createSupabaseAdminClient();

    // Idempotency check
    const { data: existingEvent } = await supabase
      .from("webhook_events")
      .select("id")
      .eq("provider_event_id", providerEventId)
      .maybeSingle();

    if (existingEvent) {
      return NextResponse.json({ ok: true, deduplicated: true });
    }

    // Record webhook event
    await supabase.from("webhook_events").insert({
      provider: provider.name,
      provider_event_id: providerEventId,
      event_type: eventType,
      payload,
      status: "received",
    });

    const orderId: string | undefined =
      paymentEntity?.order_id || orderEntity?.id;
    const paymentId: string | undefined = paymentEntity?.id;

    if (!orderId) {
      return NextResponse.json({ ok: true, ignored: "no_order_id" });
    }

    const { data: booking } = await supabase
      .from("bookings")
      .select("*")
      .eq("razorpay_order_id", orderId)
      .maybeSingle();

    if (!booking) {
      return NextResponse.json({ ok: true, ignored: "booking_not_found" });
    }

    if (eventType === "payment.captured" || eventType === "order.paid") {
      // Source-of-truth confirmation even if user closed browser tab
      const { data: confirmResult } = await supabase.rpc(
        "confirm_booking_atomic",
        {
          p_booking_id: booking.id,
          p_razorpay_payment_id: paymentId || null,
          p_razorpay_signature: null,
        }
      );

      if (confirmResult?.ok) {
        const [{ data: updatedBooking }, { data: event }] = await Promise.all([
          supabase.from("bookings").select("*").eq("id", booking.id).single(),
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
              .eq("id", booking.id);
          }
        }
      }
    } else if (eventType === "payment.failed") {
      if (booking.status === "pending") {
        await supabase
          .from("bookings")
          .update({
            status: "failed",
            razorpay_payment_id: paymentId || booking.razorpay_payment_id,
            updated_at: new Date().toISOString(),
          })
          .eq("id", booking.id);

        if (booking.lock_session_id) {
          await supabase.rpc("release_session_locks", {
            p_event_id: booking.event_id,
            p_session_id: booking.lock_session_id,
            p_seat_ids: null,
          });
        }
      }
    }

    await supabase
      .from("webhook_events")
      .update({ status: "processed" })
      .eq("provider_event_id", providerEventId);

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Razorpay webhook error:", err);
    return NextResponse.json(
      { error: "Webhook processing error" },
      { status: 500 }
    );
  }
}
