import { NextResponse } from "next/server";
import { lockSeatsSchema } from "@/lib/validations";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import {
  createSupabaseAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { calculatePricingQuote } from "@/lib/pricing";
import type { EventRecord, SeatRecord, SeatTierRecord } from "@/types";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`lock:${ip}`, 25, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        {
          error: `Too many seat lock requests. Please wait ${rl.retryAfterSeconds}s.`,
        },
        { status: 429 }
      );
    }

    if (!isSupabaseAdminConfigured()) {
      return NextResponse.json(
        {
          error:
            "Database not configured. Add Supabase credentials in .env.local to enable live seat locking.",
        },
        { status: 503 }
      );
    }

    const body = await request.json();
    const parsed = lockSeatsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid lock request" },
        { status: 400 }
      );
    }

    const { eventId, seatIds, sessionId } = parsed.data;
    const supabaseAdmin = createSupabaseAdminClient();
    const supabaseServer = await createSupabaseServerClient();
    const authUser = supabaseServer
      ? (await supabaseServer.auth.getUser()).data.user
      : null;

    // Fetch event config
    const { data: event, error: eventErr } = await supabaseAdmin
      .from("events")
      .select("*")
      .eq("id", eventId)
      .single();

    if (eventErr || !event) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

    const eventRecord = event as EventRecord;

    // Anti-hoarding check for logged-in user across different browser sessions
    if (authUser) {
      const { count: otherSessionLocks } = await supabaseAdmin
        .from("seats")
        .select("id", { count: "exact", head: true })
        .eq("event_id", eventId)
        .eq("status", "locked")
        .eq("locked_by", authUser.id)
        .neq("locked_session_id", sessionId)
        .gt("locked_until", new Date().toISOString());

      if ((otherSessionLocks || 0) + seatIds.length > eventRecord.max_seats_per_booking) {
        return NextResponse.json(
          {
            error: `You already have seats locked in another tab or session. Max ${eventRecord.max_seats_per_booking} seats allowed per user.`,
          },
          { status: 409 }
        );
      }
    }

    // Call atomic PostgreSQL lock_seats RPC
    const { data: rpcResult, error: rpcErr } = await supabaseAdmin.rpc(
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

    if (rpcErr) {
      console.error("lock_seats RPC error:", rpcErr);
      return NextResponse.json(
        { error: "Failed to lock seats. Please try again." },
        { status: 500 }
      );
    }

    if (!rpcResult?.ok) {
      return NextResponse.json(
        {
          error: rpcResult?.error || "Seats unavailable",
          conflicts: rpcResult?.conflicts || [],
        },
        { status: 409 }
      );
    }

    // Compute authoritative quote
    const [{ data: seats }, { data: tiers }, { count: bookedCount }] =
      await Promise.all([
        supabaseAdmin
          .from("seats")
          .select("*")
          .eq("event_id", eventId)
          .in("id", seatIds),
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

    const quote = calculatePricingQuote({
      seats: (seats || []) as SeatRecord[],
      tiers: (tiers || []) as SeatTierRecord[],
      event: eventRecord,
      confirmedSeatsSold: bookedCount || 0,
    });

    return NextResponse.json({
      ok: true,
      lockedUntil: rpcResult.lockedUntil,
      quote,
    });
  } catch (err) {
    console.error("Lock seats route error:", err);
    return NextResponse.json(
      { error: "Unexpected error locking seats" },
      { status: 500 }
    );
  }
}
