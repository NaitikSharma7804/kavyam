import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { generateTicketPdf } from "@/lib/pdf/ticket";
import type { BookingRecord, EventRecord } from "@/types";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!isSupabaseAdminConfigured()) {
      return NextResponse.json(
        { error: "Database not configured" },
        { status: 503 }
      );
    }

    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const token = searchParams.get("token");

    const supabaseAdmin = createSupabaseAdminClient();
    const { data: booking, error } = await supabaseAdmin
      .from("bookings")
      .select("*")
      .eq("id", id)
      .single();

    if (error || !booking) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }

    let authorized = Boolean(token && token === booking.qr_token);
    if (!authorized) {
      const supabaseServer = await createSupabaseServerClient();
      const user = supabaseServer
        ? (await supabaseServer.auth.getUser()).data.user
        : null;

      if (user) {
        if (
          booking.user_id === user.id ||
          booking.attendee_email.toLowerCase() === user.email?.toLowerCase()
        ) {
          authorized = true;
        } else {
          const { data: profile } = await supabaseAdmin
            .from("profiles")
            .select("role")
            .eq("id", user.id)
            .single();
          if (profile?.role === "admin") authorized = true;
        }
      }
    }

    if (!authorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    if (booking.status !== "confirmed") {
      return NextResponse.json(
        { error: "Ticket PDF is only available for confirmed bookings." },
        { status: 400 }
      );
    }

    const { data: event, error: evErr } = await supabaseAdmin
      .from("events")
      .select("*")
      .eq("id", booking.event_id)
      .single();

    if (evErr || !event) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

    const pdfBytes = await generateTicketPdf({
      booking: booking as BookingRecord,
      event: event as EventRecord,
    });

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="Funkaar-Ticket-${booking.booking_code}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    console.error("PDF ticket generation error:", err);
    return NextResponse.json(
      { error: "Failed to generate PDF ticket" },
      { status: 500 }
    );
  }
}
