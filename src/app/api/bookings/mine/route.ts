import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  createSupabaseAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    if (!isSupabaseAdminConfigured()) {
      return NextResponse.json({ bookings: [] });
    }

    const supabaseServer = await createSupabaseServerClient();
    const user = supabaseServer
      ? (await supabaseServer.auth.getUser()).data.user
      : null;

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabaseAdmin = createSupabaseAdminClient();
    const email = user.email?.toLowerCase() || "";

    const { data: bookings, error } = await supabaseAdmin
      .from("bookings")
      .select("*, events(title, venue, event_date, performer_name)")
      .or(`user_id.eq.${user.id},attendee_email.eq.${email}`)
      .order("created_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ bookings: bookings || [] });
  } catch (err) {
    console.error("My bookings error:", err);
    return NextResponse.json(
      { error: "Failed to load your bookings" },
      { status: 500 }
    );
  }
}
