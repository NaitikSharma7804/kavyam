"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Download,
  Loader2,
  LogIn,
  Ticket,
} from "lucide-react";
import { formatEventDate, formatEventTime, formatINR } from "@/lib/utils";
import type { BookingRecord, EventRecord } from "@/types";

type BookingWithEvent = BookingRecord & {
  events?: Pick<
    EventRecord,
    "title" | "venue" | "event_date" | "performer_name"
  >;
};

export default function MyBookingsPage() {
  const [bookings, setBookings] = useState<BookingWithEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [unauth, setUnauth] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/bookings/mine", { cache: "no-store" });
        if (res.status === 401) {
          setUnauth(true);
        } else if (res.ok) {
          const json = await res.json();
          setBookings(json.bookings || []);
        }
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) {
    return (
      <div className="min-h-[65vh] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#e6b85c]" />
      </div>
    );
  }

  if (unauth) {
    return (
      <div className="min-h-[65vh] flex flex-col items-center justify-center px-4 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-[#e6b85c]/15 border border-[#e6b85c]/30 flex items-center justify-center text-[#e6b85c]">
          <LogIn className="w-7 h-7" />
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
          Sign in to view your tickets
        </h1>
        <p className="text-sm text-zinc-400 max-w-md">
          Sign in with the same email address you used during checkout to view
          your booking history and re-download PDF passes.
        </p>
        <Link
          href="/login?next=/bookings"
          className="px-6 py-3 rounded-xl bg-gradient-to-r from-[#f6d98e] to-[#d9a23b] text-[#07070a] font-bold text-sm"
        >
          Sign In to View Bookings
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">
            My Bookings
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            All your Funkaar passes and downloadable QR tickets.
          </p>
        </div>
        <Link
          href="/seats"
          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#f6d98e] to-[#d9a23b] text-[#07070a] font-semibold text-sm"
        >
          Book More Seats
        </Link>
      </div>

      {bookings.length === 0 ? (
        <div className="glass-card rounded-3xl p-12 text-center space-y-4">
          <Ticket className="w-12 h-12 mx-auto text-zinc-500" />
          <h2 className="text-xl font-semibold text-white">
            No bookings found yet
          </h2>
          <p className="text-sm text-zinc-400">
            Grab your Early Bird seats at Vivekanand Auditorium MIT-WPU Kothrud
            Pune before they sell out.
          </p>
          <Link
            href="/seats"
            className="inline-block px-6 py-3 rounded-xl bg-[#e6b85c] text-[#07070a] font-bold text-sm"
          >
            Select Seats
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((b) => (
            <div
              key={b.id}
              className="glass-card rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5"
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="font-mono-code font-bold text-[#f5d388]">
                    {b.booking_code}
                  </span>
                  <span
                    className={`text-[11px] uppercase tracking-wider px-2.5 py-0.5 rounded-full font-semibold ${
                      b.status === "confirmed"
                        ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                        : b.status === "refunded" || b.status === "cancelled"
                        ? "bg-rose-500/15 text-rose-300 border border-rose-500/30"
                        : "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                    }`}
                  >
                    {b.status}
                  </span>
                  {b.checked_in && (
                    <span className="text-[11px] flex items-center gap-1 text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Checked In
                    </span>
                  )}
                </div>

                <h3 className="font-display text-lg font-bold text-white">
                  {b.events?.title || "Funkaar Event"}
                </h3>

                <p className="text-xs text-zinc-400">
                  {b.events?.venue ||
                    "Vivekanand Auditorium MIT-WPU Kothrud Pune"}{" "}
                  •{" "}
                  {b.events?.event_date
                    ? `${formatEventDate(b.events.event_date)} at ${formatEventTime(
                        b.events.event_date
                      )}`
                    : ""}
                </p>

                <p className="text-sm text-zinc-200 pt-1">
                  Seats:{" "}
                  <span className="font-mono-code font-semibold text-[#e6b85c]">
                    {b.seat_labels.join(", ")}
                  </span>{" "}
                  • Paid <strong>{formatINR(b.total_amount)}</strong>
                </p>
              </div>

              {b.status === "confirmed" && (
                <div className="flex items-center gap-2.5 shrink-0">
                  <a
                    href={`/api/bookings/${b.id}/ticket?token=${encodeURIComponent(
                      b.qr_token
                    )}`}
                    className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#f6d98e] to-[#d9a23b] text-[#07070a] font-bold text-xs sm:text-sm flex items-center gap-2 hover:brightness-110"
                  >
                    <Download className="w-4 h-4" />
                    Download Ticket
                  </a>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
