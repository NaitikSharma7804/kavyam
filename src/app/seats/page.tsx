import React from "react";
import { getEventSnapshot } from "@/lib/eventData";
import { SeatMapClient } from "@/components/seats/SeatMapClient";

export const dynamic = "force-dynamic";

export default async function SeatsPage() {
  const snapshot = await getEventSnapshot();
  return <SeatMapClient initialSnapshot={snapshot} />;
}
