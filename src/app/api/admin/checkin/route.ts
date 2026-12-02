import { NextResponse } from "next/server";
import { requireAdminUser } from "@/lib/auth/adminGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { qrScanSchema } from "@/lib/validations";
import { verifyQrTokenFormat } from "@/lib/serverCrypto";

export async function POST(request: Request) {
  const guard = await requireAdminUser();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const parsed = qrScanSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { status: "INVALID", message: "Malformed QR payload." },
        { status: 400 }
      );
    }

    const rawToken = parsed.data.qrToken.trim();
    const supabase = createSupabaseAdminClient();

    // Support scanning either full signed qr_token OR manual booking_code lookup
    let bookingQuery = supabase.from("bookings").select("*");
    if (rawToken.includes(".")) {
      if (!verifyQrTokenFormat(rawToken)) {
        return NextResponse.json({
          status: "INVALID",
          message: "Tampered or unrecognized QR signature.",
        });
      }
      bookingQuery = bookingQuery.eq("qr_token", rawToken);
    } else {
      bookingQuery = bookingQuery.eq("booking_code", rawToken.toUpperCase());
    }

    const { data: booking } = await bookingQuery.maybeSingle();

    if (!booking) {
      return NextResponse.json({
        status: "INVALID",
        message: "No matching ticket found in database.",
      });
    }

    if (booking.status !== "confirmed") {
      await supabase.from("checkins").insert({
        booking_id: booking.id,
        event_id: booking.event_id,
        scanned_by: guard.userId,
        scan_result: "cancelled",
        notes: `Booking status is ${booking.status}`,
      });

      return NextResponse.json({
        status: "INVALID",
        message: `Ticket is ${booking.status.toUpperCase()} and cannot be admitted.`,
        booking,
      });
    }

    if (booking.checked_in) {
      await supabase.from("checkins").insert({
        booking_id: booking.id,
        event_id: booking.event_id,
        scanned_by: guard.userId,
        scan_result: "already_used",
        notes: `Already scanned at ${booking.checked_in_at}`,
      });

      return NextResponse.json({
        status: "ALREADY_USED",
        message: `Ticket already checked in at ${new Date(
          booking.checked_in_at
        ).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" })}.`,
        booking,
      });
    }

    // Mark checked in atomically (guard checked_in = false)
    const nowIso = new Date().toISOString();
    const { data: updated, error: updateErr } = await supabase
      .from("bookings")
      .update({
        checked_in: true,
        checked_in_at: nowIso,
        checked_in_by: guard.userId,
        updated_at: nowIso,
      })
      .eq("id", booking.id)
      .eq("checked_in", false)
      .select("*")
      .single();

    if (updateErr || !updated) {
      return NextResponse.json({
        status: "ALREADY_USED",
        message: "Ticket was just checked in on another scanner.",
        booking,
      });
    }

    await supabase.from("checkins").insert({
      booking_id: booking.id,
      event_id: booking.event_id,
      scanned_by: guard.userId,
      scan_result: "valid",
    });

    return NextResponse.json({
      status: "VALID",
      message: `Admit ${updated.seat_count} — ${updated.attendee_name}`,
      booking: updated,
    });
  } catch (err) {
    console.error("QR checkin error:", err);
    return NextResponse.json(
      { status: "INVALID", message: "Scanner error. Please retry." },
      { status: 500 }
    );
  }
}
