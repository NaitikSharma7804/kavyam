"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Calendar,
  ChevronDown,
  Clock,
  Flame,
  Instagram,
  MapPin,
  ShieldCheck,
  Sparkles,
  Ticket,
  Youtube,
} from "lucide-react";
import { DEFAULT_EVENT_CONFIG } from "@/config/eventConfig";
import type { EventSnapshot } from "@/lib/eventData";
import {
  createSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";
import { formatEventDate, formatEventTime, formatINR } from "@/lib/utils";

interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  ended: boolean;
}

function getCountdown(targetIso: string): CountdownParts {
  const diff = new Date(targetIso).getTime() - Date.now();
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, ended: true };
  }
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  return { days, hours, minutes, seconds, ended: false };
}

const FAQS = [
  {
    q: "What is the entry procedure at Vivekanand Auditorium MIT-WPU Kothrud Pune?",
    a: "Bring your official Funkaar PDF e-ticket (on phone or printed) along with a valid college/government photo ID. Our team will scan the QR code at the Vivekanand Auditorium entrance.",
  },
  {
    q: "When do the gates open and when should I arrive?",
    a: "Doors open 45 minutes prior to the show. We recommend arriving at least 30 minutes early so QR scanning and seating happen smoothly before Manhar Seth takes the stage.",
  },
  {
    q: "How many seats can I book in one transaction?",
    a: "You can book up to 6 seats per transaction so you and your friends can sit together. Seats are held for 8 minutes during checkout.",
  },
  {
    q: "What is the Early Bird pricing rule?",
    a: "Early Bird seats are ₹400 each while the Early Bird quota or cutoff date lasts. Once exhausted, Regular/tier-wise pricing automatically applies.",
  },
  {
    q: "Are tickets refundable or transferable?",
    a: "Tickets are non-refundable once confirmed unless the event is cancelled by Funkaar. For special cases or duplicate payments, contact the Funkaar team.",
  },
];

export function LandingClient({
  initialSnapshot,
}: {
  initialSnapshot: EventSnapshot;
}) {
  const [snapshot, setSnapshot] = useState<EventSnapshot>(initialSnapshot);
  const [countdown, setCountdown] = useState<CountdownParts | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // Live event countdown tick (computed client-side after mount to prevent SSR hydration mismatch)
  useEffect(() => {
    setCountdown(getCountdown(snapshot.event.event_date));
    const timer = setInterval(() => {
      setCountdown(getCountdown(snapshot.event.event_date));
    }, 1000);
    return () => clearInterval(timer);
  }, [snapshot.event.event_date]);

  // Realtime live seat & event stats updates + periodic expired-lock sync
  useEffect(() => {
    const refreshStats = async () => {
      try {
        const res = await fetch("/api/event", { cache: "no-store" });
        if (res.ok) {
          const nextData: EventSnapshot = await res.json();
          setSnapshot(nextData);
        }
      } catch {
        // Ignore transient network errors
      }
    };

    refreshStats();
    const poll = setInterval(refreshStats, 15000);

    if (!isSupabaseConfigured() || !snapshot.isLiveDatabase) {
      return () => clearInterval(poll);
    }

    const supabase = createSupabaseBrowserClient();
    const channel = supabase
      .channel(`home-live-${snapshot.event.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "seats",
          filter: `event_id=eq.${snapshot.event.id}`,
        },
        () => {
          refreshStats();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "events",
          filter: `id=eq.${snapshot.event.id}`,
        },
        () => {
          refreshStats();
        }
      )
      .subscribe();

    return () => {
      clearInterval(poll);
      supabase.removeChannel(channel);
    };
  }, [snapshot.event.id, snapshot.isLiveDatabase]);

  const { event, stats } = snapshot;

  return (
    <div className="relative pb-20 md:pb-0">
      {/* HERO SECTION */}
      <section className="relative min-h-[88vh] flex items-center overflow-hidden border-b border-white/[0.06]">
        {/* Atmospheric cinema spotlights */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[900px] h-[520px] rounded-full bg-[#e6b85c]/[0.12] blur-[140px]" />
          <div className="absolute bottom-0 right-0 w-[420px] h-[420px] rounded-full bg-purple-600/[0.08] blur-[130px]" />
          <div
            className="absolute inset-0 opacity-[0.04]"
            style={{
              backgroundImage:
                "radial-gradient(#e6b85c 0.75px, transparent 0.75px)",
              backgroundSize: "28px 28px",
            }}
          />
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-20 grid lg:grid-cols-12 gap-10 items-center w-full">
          {/* Left Hero Copy */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="lg:col-span-7 space-y-6"
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#e6b85c]/10 border border-[#e6b85c]/30 text-[#f5d388] text-xs font-medium tracking-wide">
              <Sparkles className="w-3.5 h-3.5" />
              <span>FUNKAAR • THE ART &amp; CREATIVITY CLUB</span>
            </div>

            <div className="space-y-3">
              <p className="text-sm sm:text-base uppercase tracking-[0.25em] text-zinc-400 font-medium">
                Live at {event.venue}
              </p>
              <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.08] text-white">
                An Evening with{" "}
                <span className="gold-gradient-text block sm:inline">
                  {event.performer_name}
                </span>
              </h1>
              <p className="text-base sm:text-lg text-zinc-300 max-w-xl leading-relaxed">
                {event.subtitle ||
                  "Poetry, stand-up comedy, and raw storytelling under the auditorium lights."}
              </p>
            </div>

            {/* Key Event Pills */}
            <div className="flex flex-wrap gap-3 text-sm">
              <div className="glass-card px-4 py-2.5 rounded-xl flex items-center gap-2.5">
                <Calendar className="w-4 h-4 text-[#e6b85c]" />
                <span className="font-medium text-white">
                  {formatEventDate(event.event_date)}
                </span>
              </div>
              <div className="glass-card px-4 py-2.5 rounded-xl flex items-center gap-2.5">
                <Clock className="w-4 h-4 text-[#e6b85c]" />
                <span className="font-medium text-white">
                  {formatEventTime(event.event_date)}
                </span>
              </div>
              <div className="glass-card px-4 py-2.5 rounded-xl flex items-center gap-2.5">
                <MapPin className="w-4 h-4 text-[#e6b85c]" />
                <span className="font-medium text-white">{event.venue}</span>
              </div>
            </div>

            {/* Live Seats Filling Progress Card */}
            <div className="glass-card rounded-2xl p-4 sm:p-5 max-w-xl space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                <div className="flex items-center gap-2 font-semibold text-amber-300">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-400" />
                  </span>
                  <span>
                    Only {stats.availableCount} seats left out of{" "}
                    {stats.totalBookable}
                  </span>
                </div>
                <span className="font-mono-code text-zinc-300 font-semibold">
                  {stats.percentFilled}% booked
                </span>
              </div>

              <div className="h-2.5 w-full rounded-full bg-white/10 overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.max(4, stats.percentFilled)}%` }}
                  transition={{ duration: 0.8, ease: "easeOut" }}
                  className="h-full rounded-full bg-gradient-to-r from-[#c8912d] via-[#e6b85c] to-[#fbe5ad]"
                />
              </div>

              {stats.earlyBirdActive && (
                <div className="flex items-center justify-between text-xs text-zinc-400 pt-0.5">
                  <span className="flex items-center gap-1.5 text-emerald-300 font-medium">
                    <Flame className="w-3.5 h-3.5" />
                    Early Bird Offer Active: {formatINR(event.early_bird_price)}{" "}
                    / seat
                  </span>
                  <span>{stats.remainingEarlyBirdSeats} Early Bird passes left</span>
                </div>
              )}
            </div>

            {/* Primary CTA */}
            <div className="flex flex-wrap items-center gap-4 pt-1">
              <Link
                href="/seats"
                className="group px-7 py-4 rounded-2xl bg-gradient-to-r from-[#f6d98e] via-[#e6b85c] to-[#c8912d] text-[#07070a] font-bold text-base shadow-xl shadow-[#e6b85c]/20 hover:brightness-110 transition-all flex items-center gap-2.5"
              >
                <Ticket className="w-5 h-5" />
                <span>
                  Book Tickets • {formatINR(event.early_bird_price)}{" "}
                  {stats.earlyBirdActive ? "Early Bird" : "Onwards"}
                </span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </Link>
              <a
                href="#details"
                className="px-6 py-4 rounded-2xl border border-white/15 hover:border-white/30 text-sm font-medium text-zinc-200 hover:bg-white/5 transition-colors"
              >
                Event Details &amp; Rules
              </a>
            </div>
          </motion.div>

          {/* Right Poster & Live Countdown */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.15 }}
            className="lg:col-span-5 space-y-5"
          >
            {/* Cinematic Event Poster Placeholder Card */}
            <div className="relative rounded-3xl overflow-hidden border border-[#e6b85c]/25 bg-gradient-to-b from-[#17141f] via-[#0e0e16] to-[#08080c] p-6 sm:p-8 shadow-2xl">
              <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-transparent via-[#e6b85c] to-transparent" />
              <div className="flex items-center justify-between text-xs text-zinc-400 uppercase tracking-widest mb-8">
                <span>Funkaar Flagship</span>
                <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-[#e6b85c]">
                  {event.venue}
                </span>
              </div>

              <div className="my-5 text-center space-y-4">
                <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-[#e6b85c]/30 shadow-lg">
                  <Image
                    src="/images/manhar-seth.jpg"
                    alt={event.performer_name}
                    fill
                    priority
                    className="object-cover object-top"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0e0e16] via-transparent to-transparent" />
                </div>
                <p className="text-xs uppercase tracking-[0.35em] text-[#e6b85c]">
                  Kavyam &apos;
                  {String(new Date(event.event_date).getFullYear()).slice(-2)}
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-bold text-white">
                  {event.performer_name}
                </h2>
                <p className="text-sm text-zinc-400">
                  Live Spoken Word • Stand-up • Storytelling
                </p>
              </div>

              {/* Countdown Timer */}
              <div className="mt-8 pt-6 border-t border-white/10">
                <p className="text-[11px] text-center uppercase tracking-[0.22em] text-zinc-400 mb-3">
                  {countdown?.ended ? "Event Day Has Arrived" : "Show Starts In"}
                </p>
                <div className="grid grid-cols-4 gap-2.5 text-center">
                  {[
                    { label: "Days", value: countdown?.days ?? null },
                    { label: "Hours", value: countdown?.hours ?? null },
                    { label: "Mins", value: countdown?.minutes ?? null },
                    { label: "Secs", value: countdown?.seconds ?? null },
                  ].map((unit) => (
                    <div
                      key={unit.label}
                      className="rounded-xl bg-black/40 border border-white/10 py-2.5"
                    >
                      <div className="font-mono-code text-xl sm:text-2xl font-bold text-[#f5d388]">
                        {unit.value === null
                          ? "--"
                          : String(unit.value).padStart(2, "0")}
                      </div>
                      <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                        {unit.label}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* EARLY BIRD OFFER BANNER */}
      {stats.earlyBirdActive && (
        <section className="bg-gradient-to-r from-[#e6b85c]/15 via-[#e6b85c]/5 to-[#e6b85c]/15 border-b border-[#e6b85c]/20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-sm">
            <div className="flex items-center gap-3 text-center sm:text-left">
              <span className="px-2.5 py-1 rounded-md bg-[#e6b85c] text-[#07070a] text-xs font-bold uppercase tracking-wider">
                Early Bird
              </span>
              <span className="text-zinc-200">
                Flat{" "}
                <strong className="text-[#f5d388]">
                  {formatINR(event.early_bird_price)}
                </strong>{" "}
                across all tiers for the first {event.early_bird_limit} seats —{" "}
                <strong className="text-white">
                  {stats.remainingEarlyBirdSeats} left
                </strong>{" "}
                — grab yours at Vivekanand Auditorium MIT-WPU Kothrud Pune!
              </span>
            </div>
            <Link
              href="/seats"
              className="text-xs font-semibold uppercase tracking-wider text-[#f5d388] hover:underline flex items-center gap-1 shrink-0"
            >
              Claim Early Bird Seat <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </section>
      )}

      {/* ABOUT GUEST SECTION (MANHAR SETH) */}
      <section className="py-16 sm:py-24 max-w-7xl mx-auto px-4 sm:px-6">
        <div className="grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5">
            <div className="relative aspect-[4/5] max-w-sm mx-auto rounded-3xl overflow-hidden border border-[#e6b85c]/25 bg-[#0e0e16] shadow-2xl">
              <Image
                src="/images/manhar-seth.jpg"
                alt={event.performer_name}
                fill
                className="object-cover object-top"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#07070a] via-[#07070a]/30 to-transparent" />
              <div className="absolute bottom-0 inset-x-0 p-6 text-center">
                <p className="font-display text-2xl font-bold text-white">
                  {event.performer_name}
                </p>
                <p className="text-xs uppercase tracking-[0.2em] text-[#e6b85c] mt-1">
                  {DEFAULT_EVENT_CONFIG.performerTitle}
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-5">
            <span className="text-xs uppercase tracking-[0.25em] text-[#e6b85c] font-semibold">
              Featured Guest Artist
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-white">
              Meet {event.performer_name}
            </h2>
            <p className="text-zinc-300 text-base sm:text-lg leading-relaxed">
              {event.performer_bio || DEFAULT_EVENT_CONFIG.performerBio}
            </p>
            <div className="grid sm:grid-cols-3 gap-4 pt-2">
              {[
                { label: "Format", value: "Poetry & Stand-Up" },
                { label: "Duration", value: "90+ Mins Live" },
                { label: "Hall Seating", value: `${stats.totalBookable} Seats` },
              ].map((item) => (
                <div key={item.label} className="glass-card rounded-xl p-4">
                  <div className="text-xs text-zinc-400">{item.label}</div>
                  <div className="text-base font-semibold text-white mt-0.5">
                    {item.value}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ABOUT FUNKAAR SECTION */}
      <section className="py-16 sm:py-20 border-y border-white/[0.06] bg-[#0b0b11]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 text-center space-y-6">
          <Image
            src="/images/funkaar-logo.jpg"
            alt="Funkaar Logo"
            width={96}
            height={96}
            className="w-20 h-20 sm:w-24 sm:h-24 mx-auto rounded-full object-cover bg-white ring-2 ring-[#e6b85c]/45 shadow-xl shadow-[#e6b85c]/15"
          />
          <div className="space-y-2">
            <span className="text-xs uppercase tracking-[0.25em] text-[#e6b85c] font-semibold">
              The Organizer
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-white">
              About Funkaar
            </h2>
          </div>
          <blockquote className="text-zinc-300 text-base sm:text-lg leading-relaxed max-w-3xl mx-auto">
            &ldquo;{DEFAULT_EVENT_CONFIG.aboutClub}&rdquo;
          </blockquote>
          <div className="flex items-center justify-center gap-4 pt-2">
            <a
              href={DEFAULT_EVENT_CONFIG.socials.instagram}
              target="_blank"
              rel="noreferrer"
              className="glass-card px-4 py-2.5 rounded-xl text-sm text-zinc-200 hover:border-[#e6b85c]/40 transition-colors flex items-center gap-2"
            >
              <Instagram className="w-4 h-4 text-[#e6b85c]" />
              @funkaar.official_
            </a>
            {/* <a
              href={DEFAULT_EVENT_CONFIG.socials.youtube}
              target="_blank"
              rel="noreferrer"
              className="glass-card px-4 py-2.5 rounded-xl text-sm text-zinc-200 hover:border-[#e6b85c]/40 transition-colors flex items-center gap-2"
            >
              <Youtube className="w-4 h-4 text-[#e6b85c]" />
              Funkaar Media
            </a> */}
          </div>
        </div>
      </section>

      {/* EVENT DETAILS, VENUE & FAQ ACCORDION */}
      <section
        id="details"
        className="py-16 sm:py-24 max-w-7xl mx-auto px-4 sm:px-6 space-y-12"
      >
        <div className="grid lg:grid-cols-2 gap-8">
          {/* Venue & Entry Instructions */}
          <div className="glass-card rounded-3xl p-6 sm:p-8 space-y-6">
            <div>
              <span className="text-xs uppercase tracking-[0.2em] text-[#e6b85c] font-semibold">
                Venue &amp; Schedule
              </span>
              <h3 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
                {event.venue}
              </h3>
              <p className="text-sm text-zinc-400 mt-1">
                {event.venue_address || DEFAULT_EVENT_CONFIG.venueAddress}
              </p>
            </div>

            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between py-2.5 border-b border-white/10">
                <span className="text-zinc-400">Event Date</span>
                <span className="font-medium text-white">
                  {formatEventDate(event.event_date)}
                </span>
              </div>
              <div className="flex items-center justify-between py-2.5 border-b border-white/10">
                <span className="text-zinc-400">Doors Open</span>
                <span className="font-medium text-white">
                  {event.doors_open_label || "5:45 PM IST"}
                </span>
              </div>
              <div className="flex items-center justify-between py-2.5 border-b border-white/10">
                <span className="text-zinc-400">Show Starts</span>
                <span className="font-medium text-white">
                  {formatEventTime(event.event_date)}
                </span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-zinc-400">Max Seats / Booking</span>
                <span className="font-medium text-white">
                  Up to {event.max_seats_per_booking} seats
                </span>
              </div>
            </div>

            {/* Venue Map Embed Placeholder */}
            <div className="rounded-2xl border border-white/10 bg-[#0a0a0f] p-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#e6b85c]/15 flex items-center justify-center text-[#e6b85c]">
                  <MapPin className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-medium text-white">
                    {event.venue} Campus Map
                  </p>
                  <p className="text-xs text-zinc-400">
                    Gate entry via QR scan + college/photo ID
                  </p>
                </div>
              </div>
              <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
            </div>
          </div>

          {/* Rules & FAQ Accordion */}
          <div className="space-y-4">
            <div>
              <span className="text-xs uppercase tracking-[0.2em] text-[#e6b85c] font-semibold">
                Guidelines &amp; FAQs
              </span>
              <h3 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
                Everything you need to know
              </h3>
            </div>

            <div className="space-y-3">
              {FAQS.map((item, index) => {
                const isOpen = openFaq === index;
                return (
                  <div
                    key={item.q}
                    className="glass-card rounded-2xl overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : index)}
                      className="w-full px-5 py-4 text-left flex items-center justify-between gap-3 text-sm sm:text-base font-medium text-white hover:bg-white/[0.02]"
                      aria-expanded={isOpen}
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#e6b85c] shrink-0 transition-transform ${isOpen ? "rotate-180" : ""
                          }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-4 text-sm text-zinc-400 leading-relaxed border-t border-white/5 pt-3">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* STICKY MOBILE BOOK NOW BAR */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-white/10 bg-[#09090e]/95 backdrop-blur-xl px-4 py-3 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs text-zinc-400">
            {stats.availableCount} seats left
          </p>
          <p className="text-base font-bold text-white">
            {formatINR(event.early_bird_price)}{" "}
            <span className="text-xs font-normal text-[#e6b85c]">
              {stats.earlyBirdActive ? "Early Bird" : "onwards"}
            </span>
          </p>
        </div>
        <Link
          href="/seats"
          className="px-6 py-3 rounded-xl bg-gradient-to-r from-[#f6d98e] to-[#d9a23b] text-[#07070a] font-bold text-sm shadow-lg"
        >
          Book Now
        </Link>
      </div>
    </div>
  );
}
