import {
  DEFAULT_EVENT_CONFIG,
  DEFAULT_EVENT_SLUG,
  SEAT_MATRIX_CONFIG,
} from "@/config/eventConfig";
import {
  createSupabaseAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";
import { evaluateEarlyBirdState } from "@/lib/pricing";
import { seedOrSyncEvent } from "@/lib/seedEvent";
import { getEffectiveSeatStatus } from "@/lib/utils";
import type { EventRecord, SeatRecord, SeatTierRecord } from "@/types";

export interface EventSnapshot {
  isLiveDatabase: boolean;
  fallbackReason?: string;
  event: EventRecord;
  tiers: SeatTierRecord[];
  seats: SeatRecord[];
  stats: {
    totalBookable: number;
    bookedCount: number;
    lockedCount: number;
    blockedCount: number;
    availableCount: number;
    percentFilled: number;
    earlyBirdActive: boolean;
    remainingEarlyBirdSeats: number;
  };
}

function buildFallbackSnapshot(fallbackReason?: string): EventSnapshot {
  const nowIso = new Date().toISOString();
  const eventId = "00000000-0000-0000-0000-000000000001";
  const event: EventRecord = {
    id: eventId,
    slug: DEFAULT_EVENT_CONFIG.slug,
    title: DEFAULT_EVENT_CONFIG.title,
    subtitle: DEFAULT_EVENT_CONFIG.subtitle,
    performer_name: DEFAULT_EVENT_CONFIG.performerName,
    performer_bio: DEFAULT_EVENT_CONFIG.performerBio,
    venue: DEFAULT_EVENT_CONFIG.venueName,
    venue_address: DEFAULT_EVENT_CONFIG.venueAddress,
    event_date: DEFAULT_EVENT_CONFIG.eventDateIso,
    doors_open_label: DEFAULT_EVENT_CONFIG.doorsOpenTime,
    early_bird_cutoff: DEFAULT_EVENT_CONFIG.earlyBirdCutoffIso,
    early_bird_limit: DEFAULT_EVENT_CONFIG.earlyBirdLimit,
    early_bird_price: DEFAULT_EVENT_CONFIG.earlyBirdPrice,
    max_seats_per_booking: DEFAULT_EVENT_CONFIG.maxSeatsPerBooking,
    seat_lock_seconds: DEFAULT_EVENT_CONFIG.seatLockDurationSeconds,
    convenience_fee_per_seat: DEFAULT_EVENT_CONFIG.convenienceFeePerSeat,
    bookings_open: DEFAULT_EVENT_CONFIG.bookingsOpen,
    banner_url: null,
    created_at: nowIso,
    updated_at: nowIso,
  };

  const tiers: SeatTierRecord[] = SEAT_MATRIX_CONFIG.tiers.map((t, i) => ({
    id: `00000000-0000-0000-0001-00000000000${i + 1}`,
    event_id: eventId,
    tier_key: t.id,
    name: t.name,
    description: t.description || null,
    early_bird_price: t.earlyBirdPrice,
    regular_price: t.regularPrice,
    color: t.color,
    sort_order: t.sortOrder,
  }));

  const blockedSet = new Set(SEAT_MATRIX_CONFIG.blockedSeats || []);
  const seats: SeatRecord[] = [];
  let idx = 1;

  for (const rowObj of SEAT_MATRIX_CONFIG.rows) {
    rowObj.seats.forEach((seatNum, colIdx) => {
      if (seatNum === null) return;
      const label = `${rowObj.row}${seatNum}`;
      seats.push({
        id: `00000000-0000-0000-0002-${String(idx++).padStart(12, "0")}`,
        event_id: eventId,
        row_label: rowObj.row,
        seat_number: seatNum,
        label,
        tier_key: rowObj.tier,
        col_index: colIdx,
        status: blockedSet.has(label) ? "blocked" : "available",
        locked_by: null,
        locked_session_id: null,
        locked_until: null,
        price_override: null,
      });
    });
  }

  const blockedCount = seats.filter((s) => s.status === "blocked").length;
  const totalBookable = seats.length - blockedCount;

  return {
    isLiveDatabase: false,
    fallbackReason,
    event,
    tiers,
    seats,
    stats: {
      totalBookable,
      bookedCount: 0,
      lockedCount: 0,
      blockedCount,
      availableCount: totalBookable,
      percentFilled: 0,
      earlyBirdActive: true,
      remainingEarlyBirdSeats: event.early_bird_limit,
    },
  };
}

export async function getEventSnapshot(): Promise<EventSnapshot> {
  if (!isSupabaseAdminConfigured()) {
    return buildFallbackSnapshot(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY."
    );
  }

  try {
    const supabase = createSupabaseAdminClient();

    const initialEventRes = await supabase
      .from("events")
      .select("*")
      .eq("slug", DEFAULT_EVENT_SLUG)
      .maybeSingle();

    const eventErr = initialEventRes.error;
    let event = initialEventRes.data;

    if (eventErr) {
      console.error("Supabase events query error:", eventErr.message);
      return buildFallbackSnapshot(
        `Database error: ${eventErr.message}. Run the latest SQL migration & GRANT statements in Supabase.`
      );
    }

    // Auto-seed on first load if schema exists but event hasn't been seeded yet
    if (!event) {
      await seedOrSyncEvent(supabase);
      const seededRes = await supabase
        .from("events")
        .select("*")
        .eq("slug", DEFAULT_EVENT_SLUG)
        .maybeSingle();
      event = seededRes.data;
      if (!event) {
        return buildFallbackSnapshot("Event could not be seeded.");
      }
    }

    // Lazily release expired locks so counts and seats stay fresh
    await supabase.rpc("release_expired_locks", { p_event_id: event.id });

    const [{ data: tiers }, { data: seats }] = await Promise.all([
      supabase
        .from("seat_tiers")
        .select("*")
        .eq("event_id", event.id)
        .order("sort_order", { ascending: true }),
      supabase
        .from("seats")
        .select("*")
        .eq("event_id", event.id)
        .order("row_label", { ascending: true })
        .order("seat_number", { ascending: true }),
    ]);

    const seatList = (seats || []) as SeatRecord[];
    let bookedCount = 0;
    let lockedCount = 0;
    let blockedCount = 0;
    let availableCount = 0;

    for (const s of seatList) {
      const eff = getEffectiveSeatStatus(s);
      if (eff === "booked") bookedCount++;
      else if (eff === "locked") lockedCount++;
      else if (eff === "blocked") blockedCount++;
      else availableCount++;
    }

    const totalBookable = seatList.length - blockedCount;
    const percentFilled =
      totalBookable > 0
        ? Number(((bookedCount / totalBookable) * 100).toFixed(1))
        : 0;

    const ebState = evaluateEarlyBirdState(event as EventRecord, bookedCount);

    return {
      isLiveDatabase: true,
      event: event as EventRecord,
      tiers: (tiers || []) as SeatTierRecord[],
      seats: seatList,
      stats: {
        totalBookable,
        bookedCount,
        lockedCount,
        blockedCount,
        availableCount,
        percentFilled,
        earlyBirdActive: ebState.isActive,
        remainingEarlyBirdSeats: ebState.remainingEarlyBirdSeats,
      },
    };
  } catch (err) {
    console.error("Error fetching event snapshot:", err);
    return buildFallbackSnapshot(
      err instanceof Error ? err.message : "Database connection failed."
    );
  }
}
