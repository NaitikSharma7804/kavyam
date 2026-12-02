import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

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
      .select("*, events(*)")
      .eq("id", id)
      .single();

    if (error || !booking) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }

    // Authorize: matching QR token OR logged-in owner OR admin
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

    return NextResponse.json({ booking });
  } catch (err) {
    console.error("Get booking error:", err);
    return NextResponse.json(
      { error: "Failed to load booking" },
      { status: 500 }
    );
  }
}
