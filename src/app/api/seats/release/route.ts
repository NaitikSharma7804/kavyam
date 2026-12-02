import { NextResponse } from "next/server";
import { releaseSeatsSchema } from "@/lib/validations";
import {
  createSupabaseAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";

export async function POST(request: Request) {
  try {
    if (!isSupabaseAdminConfigured()) {
      return NextResponse.json({ ok: true, released: 0 });
    }

    const body = await request.json();
    const parsed = releaseSeatsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid release request" },
        { status: 400 }
      );
    }

    const { eventId, sessionId, seatIds } = parsed.data;
    const supabase = createSupabaseAdminClient();

    const { data: releasedCount, error } = await supabase.rpc(
      "release_session_locks",
      {
        p_event_id: eventId,
        p_session_id: sessionId,
        p_seat_ids: seatIds && seatIds.length > 0 ? seatIds : null,
      }
    );

    if (error) {
      console.error("release_session_locks error:", error);
      return NextResponse.json(
        { error: "Failed to release locks" },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, released: releasedCount ?? 0 });
  } catch (err) {
    console.error("Release seats route error:", err);
    return NextResponse.json(
      { error: "Unexpected error releasing seats" },
      { status: 500 }
    );
  }
}
