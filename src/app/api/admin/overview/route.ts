import { NextResponse } from "next/server";
import { requireAdminUser } from "@/lib/auth/adminGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getEventSnapshot } from "@/lib/eventData";

export const dynamic = "force-dynamic";

export async function GET() {
  const guard = await requireAdminUser();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const snapshot = await getEventSnapshot();
  const supabase = createSupabaseAdminClient();

  const [{ data: bookings }, { data: checkins }] = await Promise.all([
    supabase
      .from("bookings")
      .select("*")
      .eq("event_id", snapshot.event.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("checkins")
      .select("*")
      .eq("event_id", snapshot.event.id)
      .order("scanned_at", { ascending: false })
      .limit(50),
  ]);

  const allBookings = bookings || [];
  const confirmed = allBookings.filter((b) => b.status === "confirmed");

  const totalRevenue = confirmed.reduce(
    (sum, b) => sum + (b.total_amount || 0),
    0
  );
  const ticketsSold = confirmed.reduce(
    (sum, b) => sum + (b.seat_count || 0),
    0
  );
  const earlyBirdTickets = confirmed
    .filter((b) => b.pricing_tier_label === "Early Bird")
    .reduce((sum, b) => sum + (b.seat_count || 0), 0);
  const regularTickets = ticketsSold - earlyBirdTickets;

  // Group sales by day (IST) for chart
  const salesByDayMap = new Map<string, { date: string; revenue: number; tickets: number }>();
  for (const b of confirmed) {
    const day = new Date(b.created_at).toLocaleDateString("en-CA", {
      timeZone: "Asia/Kolkata",
    });
    const prev = salesByDayMap.get(day) || { date: day, revenue: 0, tickets: 0 };
    prev.revenue += b.total_amount || 0;
    prev.tickets += b.seat_count || 0;
    salesByDayMap.set(day, prev);
  }

  const salesSeries = Array.from(salesByDayMap.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  return NextResponse.json({
    snapshot,
    metrics: {
      totalRevenue,
      ticketsSold,
      seatsRemaining: snapshot.stats.availableCount,
      checkedInCount: confirmed.filter((b) => b.checked_in).length,
      earlyBirdTickets,
      regularTickets,
    },
    salesSeries,
    bookings: allBookings,
    recentCheckins: checkins || [],
  });
}
