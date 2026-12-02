import { NextResponse } from "next/server";
import { getEventSnapshot } from "@/lib/eventData";

export const dynamic = "force-dynamic";

export async function GET() {
  const snapshot = await getEventSnapshot();
  return NextResponse.json(snapshot, {
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
