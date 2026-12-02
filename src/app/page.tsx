import React from "react";
import { getEventSnapshot } from "@/lib/eventData";
import { LandingClient } from "@/components/home/LandingClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const snapshot = await getEventSnapshot();
  return <LandingClient initialSnapshot={snapshot} />;
}
