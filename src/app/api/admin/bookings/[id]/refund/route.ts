import { NextResponse } from "next/server";
import { requireAdminUser } from "@/lib/auth/adminGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getPaymentProvider } from "@/lib/payment";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdminUser();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const { id } = await context.params;
    const supabase = createSupabaseAdminClient();

    const { data: booking, error } = await supabase
      .from("bookings")
      .select("*")
      .eq("id", id)
      .single();

    if (error || !booking) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }

    if (booking.status === "refunded" || booking.status === "cancelled") {
      return NextResponse.json(
        { error: "Booking is already refunded or cancelled." },
        { status: 400 }
      );
    }

    let refundId: string | null = null;
    if (
      booking.payment_provider === "razorpay" &&
      booking.razorpay_payment_id &&
      !booking.razorpay_payment_id.startsWith("MANUAL-") &&
      booking.total_amount > 0
    ) {
      const provider = getPaymentProvider();
      const refund = await provider.refundPayment({
        paymentId: booking.razorpay_payment_id,
        amountInPaise: booking.total_amount * 100,
        notes: {
          bookingCode: booking.booking_code,
          refundedBy: guard.email || guard.userId,
        },
      });
      refundId = refund.refundId;
    }

    // Release active booking_seats and mark seats available
    const { data: bookingSeats } = await supabase
      .from("booking_seats")
      .select("seat_id")
      .eq("booking_id", booking.id);

    const seatIds = (bookingSeats || []).map((bs) => bs.seat_id);

    await supabase
      .from("booking_seats")
      .update({ is_active: false })
      .eq("booking_id", booking.id);

    if (seatIds.length > 0) {
      await supabase
        .from("seats")
        .update({
          status: "available",
          locked_by: null,
          locked_session_id: null,
          locked_until: null,
          updated_at: new Date().toISOString(),
        })
        .in("id", seatIds);
    }

    const newStatus = refundId ? "refunded" : "cancelled";
    await supabase
      .from("bookings")
      .update({
        status: newStatus,
        refund_id: refundId,
        refunded_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", booking.id);

    return NextResponse.json({
      ok: true,
      status: newStatus,
      refundId,
      releasedSeats: seatIds.length,
    });
  } catch (err) {
    console.error("Refund booking error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to refund/cancel booking",
      },
      { status: 500 }
    );
  }
}
