import React from "react";
import { getEventSnapshot } from "@/lib/eventData";
import { CheckoutClient } from "@/components/checkout/CheckoutClient";

export const dynamic = "force-dynamic";

export default async function CheckoutPage() {
  const snapshot = await getEventSnapshot();
  return <CheckoutClient event={snapshot.event} />;
}
