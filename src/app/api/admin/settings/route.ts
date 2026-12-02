import { NextResponse } from "next/server";
import { requireAdminUser } from "@/lib/auth/adminGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { adminEventUpdateSchema } from "@/lib/validations";

export async function PATCH(request: Request) {
  const guard = await requireAdminUser();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const parsed = adminEventUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid settings payload" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const supabase = createSupabaseAdminClient();

    const { error: evErr } = await supabase
      .from("events")
      .update({
        title: data.title,
        subtitle: data.subtitle ?? null,
        venue: data.venue,
        venue_address: data.venue_address ?? null,
        event_date: data.event_date,
        doors_open_label: data.doors_open_label ?? null,
        early_bird_cutoff: data.early_bird_cutoff || null,
        early_bird_limit: data.early_bird_limit,
        early_bird_price: data.early_bird_price,
        max_seats_per_booking: data.max_seats_per_booking,
        convenience_fee_per_seat: data.convenience_fee_per_seat,
        bookings_open: data.bookings_open,
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.eventId);

    if (evErr) {
      return NextResponse.json({ error: evErr.message }, { status: 500 });
    }

    if (data.tiers && data.tiers.length > 0) {
      for (const tier of data.tiers) {
        await supabase
          .from("seat_tiers")
          .update({
            name: tier.name,
            early_bird_price: tier.early_bird_price,
            regular_price: tier.regular_price,
          })
          .eq("id", tier.id)
          .eq("event_id", data.eventId);
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Update settings error:", err);
    return NextResponse.json(
      { error: "Failed to save event settings" },
      { status: 500 }
    );
  }
}
