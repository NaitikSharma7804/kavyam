import type { SupabaseClient } from "@supabase/supabase-js";
import {
  DEFAULT_EVENT_CONFIG,
  SEAT_MATRIX_CONFIG,
} from "@/config/eventConfig";

export async function seedOrSyncEvent(supabase: SupabaseClient) {
  // 1. Upsert default event
  const { data: existingEvent } = await supabase
    .from("events")
    .select("*")
    .eq("slug", DEFAULT_EVENT_CONFIG.slug)
    .maybeSingle();

  let eventId: string;

  if (!existingEvent) {
    const { data: created, error } = await supabase
      .from("events")
      .insert({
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
      })
      .select("id")
      .single();

    if (error || !created) {
      throw new Error(`Failed to create event: ${error?.message}`);
    }
    eventId = created.id;
  } else {
    eventId = existingEvent.id;
    if (
      !existingEvent.venue_address ||
      existingEvent.venue_address === "Main Campus Auditorium Complex, VKT Hall"
    ) {
      await supabase
        .from("events")
        .update({ venue_address: DEFAULT_EVENT_CONFIG.venueAddress })
        .eq("id", eventId);
    }
  }

  // 2. Upsert seat tiers from /config/seatMatrix.json
  const tiersPayload = SEAT_MATRIX_CONFIG.tiers.map((t) => ({
    event_id: eventId,
    tier_key: t.id,
    name: t.name,
    description: t.description || null,
    early_bird_price: t.earlyBirdPrice,
    regular_price: t.regularPrice,
    color: t.color,
    sort_order: t.sortOrder,
  }));

  const { error: tierError } = await supabase
    .from("seat_tiers")
    .upsert(tiersPayload, { onConflict: "event_id,tier_key" });

  if (tierError) {
    throw new Error(`Failed to upsert seat tiers: ${tierError.message}`);
  }

  // 3. Build seat records from /config/seatMatrix.json
  const blockedSet = new Set(SEAT_MATRIX_CONFIG.blockedSeats || []);
  const { data: existingSeats } = await supabase
    .from("seats")
    .select("label, status")
    .eq("event_id", eventId);

  const existingStatusMap = new Map(
    (existingSeats || []).map((s) => [s.label, s.status])
  );

  const seatsToUpsert: Array<{
    event_id: string;
    row_label: string;
    seat_number: number;
    label: string;
    tier_key: string;
    col_index: number;
    status: string;
  }> = [];

  for (const rowObj of SEAT_MATRIX_CONFIG.rows) {
    rowObj.seats.forEach((seatNum, colIdx) => {
      if (seatNum === null) return;
      const label = `${rowObj.row}${seatNum}`;
      const existingStatus = existingStatusMap.get(label);

      // Never overwrite booked or actively locked seats during sync
      let status = existingStatus || "available";
      if (!existingStatus || existingStatus === "available" || existingStatus === "blocked") {
        status = blockedSet.has(label) ? "blocked" : "available";
      }

      seatsToUpsert.push({
        event_id: eventId,
        row_label: rowObj.row,
        seat_number: seatNum,
        label,
        tier_key: rowObj.tier,
        col_index: colIdx,
        status,
      });
    });
  }

  // Batch upsert in chunks of 200
  for (let i = 0; i < seatsToUpsert.length; i += 200) {
    const chunk = seatsToUpsert.slice(i, i + 200);
    const { error: seatError } = await supabase
      .from("seats")
      .upsert(chunk, { onConflict: "event_id,label" });

    if (seatError) {
      throw new Error(`Failed to upsert seats: ${seatError.message}`);
    }
  }

  return {
    eventId,
    tiersCount: tiersPayload.length,
    seatsCount: seatsToUpsert.length,
  };
}
