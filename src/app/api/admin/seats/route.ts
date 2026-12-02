import { NextResponse } from "next/server";
import { requireAdminUser } from "@/lib/auth/adminGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { adminSeatActionSchema } from "@/lib/validations";
import { seedOrSyncEvent } from "@/lib/seedEvent";

export async function POST(request: Request) {
  const guard = await requireAdminUser();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const supabase = createSupabaseAdminClient();

    if (body?.action === "sync") {
      const result = await seedOrSyncEvent(supabase);
      return NextResponse.json({ ok: true, ...result });
    }

    const parsed = adminSeatActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid seat action payload" },
        { status: 400 }
      );
    }

    const { eventId, seatIds, action } = parsed.data;
    const nextStatus = action === "block" ? "blocked" : "available";

    // Only allow blocking/unblocking seats that are not currently booked
    const { data: updated, error } = await supabase
      .from("seats")
      .update({
        status: nextStatus,
        locked_by: null,
        locked_session_id: null,
        locked_until: null,
        updated_at: new Date().toISOString(),
      })
      .eq("event_id", eventId)
      .in("id", seatIds)
      .neq("status", "booked")
      .select("id, label, status");

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, updated: updated || [] });
  } catch (err) {
    console.error("Admin seat action error:", err);
    return NextResponse.json(
      { error: "Failed to update seats" },
      { status: 500 }
    );
  }
}
