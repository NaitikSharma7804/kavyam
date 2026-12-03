"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import confetti from "canvas-confetti";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  Download,
  Loader2,
  Mail,
  MapPin,
  QrCode,
  Ticket,
} from "lucide-react";
import { formatEventDate, formatEventTime, formatINR } from "@/lib/utils";
import type { BookingRecord, EventRecord } from "@/types";

interface BookingResponse {
  booking: BookingRecord & { events?: EventRecord };
}

function BookingSuccessContent() {
  const searchParams = useSearchParams();
  const bookingId = searchParams.get("bookingId");
  const token = searchParams.get("token");

  const [data, setData] = useState<BookingResponse["booking"] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!bookingId) {
      setError("Missing booking reference.");
      setLoading(false);
      return;
    }

    async function load() {
      try {
        const qs = token ? `?token=${encodeURIComponent(token)}` : "";
        const res = await fetch(`/api/bookings/${bookingId}${qs}`);
        const json = await res.json();
        if (!res.ok) {
          setError(json.error || "Unable to load booking.");
        } else {
          setData(json.booking);
          confetti({
            particleCount: 90,
            spread: 75,
            origin: { y: 0.6 },
            colors: ["#e6b85c", "#fbe5ad", "#ffffff", "#34d399"],
          });
        }
      } catch {
        setError("Network error loading confirmation.");
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [bookingId, token]);

  if (loading) {
    return (
      <div className="min-h-[65vh] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#e6b85c]" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-[65vh] flex flex-col items-center justify-center px-4 text-center space-y-4">
        <Ticket className="w-12 h-12 text-zinc-500" />
        <h1 className="font-display text-2xl font-bold text-white">
          {error || "Booking not found"}
        </h1>
        <Link
          href="/bookings"
          className="px-5 py-2.5 rounded-xl bg-[#e6b85c] text-[#07070a] font-semibold text-sm"
        >
          View My Bookings
        </Link>
      </div>
    );
  }

  const ticketUrl = `/api/bookings/${data.id}/ticket${
    token ? `?token=${encodeURIComponent(token)}` : ""
  }`;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <motion.div
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        className="text-center space-y-3"
      >
        <div className="w-16 h-16 mx-auto rounded-full bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
          <CheckCircle2 className="w-9 h-9" />
        </div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
          Seats Confirmed!
        </h1>
        <p className="text-sm sm:text-base text-zinc-300">
          We&apos;ve locked in your passes for{" "}
          <strong className="text-[#f5d388]">
            {data.events?.performer_name || "Manhar Seth"}
          </strong>{" "}
          at {data.events?.venue || "Vivekanand Auditorium MIT-WPU Kothrud Pune"}.
        </p>
      </motion.div>

      {/* Perforated Digital Ticket Preview */}
      <div className="relative rounded-3xl overflow-hidden border border-[#e6b85c]/30 bg-gradient-to-br from-[#14141e] to-[#0a0a0f] shadow-2xl">
        <div className="h-2 bg-gradient-to-r from-[#c8912d] via-[#fbe5ad] to-[#c8912d]" />
        <div className="p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <span className="text-xs uppercase tracking-[0.25em] text-[#e6b85c] font-semibold">
                Funkaar • Official Pass
              </span>
              <h2 className="font-display text-2xl font-bold text-white mt-1">
                {data.events?.title || "Kavyam — An Evening with Manhar Seth"}
              </h2>
            </div>
            <div className="text-right">
              <span className="text-[11px] uppercase tracking-wider text-zinc-400 block">
                Booking ID
              </span>
              <span className="font-mono-code text-lg font-bold text-[#f5d388]">
                {data.booking_code}
              </span>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4 py-4 border-y border-dashed border-white/15 text-sm">
            <div>
              <span className="text-xs text-zinc-400 block">Venue</span>
              <span className="font-semibold text-white flex items-center gap-1.5 mt-0.5">
                <MapPin className="w-3.5 h-3.5 text-[#e6b85c]" />
                {data.events?.venue || "Vivekanand Auditorium MIT-WPU Kothrud Pune"}
              </span>
            </div>
            <div>
              <span className="text-xs text-zinc-400 block">Date &amp; Time</span>
              <span className="font-semibold text-white mt-0.5 block">
                {data.events?.event_date
                  ? `${formatEventDate(data.events.event_date)} • ${formatEventTime(
                      data.events.event_date
                    )}`
                  : "TBA"}
              </span>
            </div>
            <div>
              <span className="text-xs text-zinc-400 block">
                Seats ({data.seat_count})
              </span>
              <span className="font-mono-code font-bold text-[#f5d388] mt-0.5 block">
                {data.seat_labels.join(", ")}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 text-sm">
            <div>
              <span className="text-xs text-zinc-400 block">Attendee</span>
              <span className="font-medium text-white">
                {data.attendee_name} ({data.attendee_college})
              </span>
            </div>
            <div className="text-right">
              <span className="text-xs text-zinc-400 block">Total Paid</span>
              <span className="text-lg font-bold text-white">
                {formatINR(data.total_amount)}
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <Mail className="w-4 h-4 text-[#e6b85c]" />
              <span>
                {data.email_sent
                  ? `PDF pass emailed to ${data.attendee_email}`
                  : `Pass ready for ${data.attendee_email}`}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <a
                href={ticketUrl}
                className="px-6 py-3 rounded-xl bg-gradient-to-r from-[#f6d98e] to-[#d9a23b] text-[#07070a] font-bold text-sm hover:brightness-110 transition-all flex items-center justify-center gap-2 shadow-lg"
              >
                <Download className="w-4 h-4" />
                Download PDF Ticket
              </a>
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center gap-4 text-sm">
        <Link
          href="/bookings"
          className="text-zinc-300 hover:text-white underline flex items-center gap-1.5"
        >
          <QrCode className="w-4 h-4 text-[#e6b85c]" />
          Go to My Bookings
        </Link>
        <span className="text-zinc-600">•</span>
        <Link href="/" className="text-zinc-400 hover:text-white">
          Back to Home
        </Link>
      </div>
    </div>
  );
}

export default function BookingSuccessPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[65vh] flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-[#e6b85c]" />
        </div>
      }
    >
      <BookingSuccessContent />
    </Suspense>
  );
}
