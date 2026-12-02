import { createClient } from "@supabase/supabase-js";
import { seedOrSyncEvent } from "../src/lib/seedEvent";

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    console.error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. Load your .env.local first."
    );
    process.exit(1);
  }

  const supabase = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  console.log("Seeding Funkaar Kavyam event & VKT Hall seat matrix...");
  const result = await seedOrSyncEvent(supabase);
  console.log(
    `Done! Event ID: ${result.eventId} | Tiers: ${result.tiersCount} | Seats: ${result.seatsCount}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
