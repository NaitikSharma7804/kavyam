"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Info,
  Loader2,
  Map as MapIcon,
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
  Sparkles,
  Wifi,
} from "lucide-react";
import { SEAT_MATRIX_CONFIG } from "@/config/eventConfig";
import type { EventSnapshot } from "@/lib/eventData";
import {
  createSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";
import { calculatePricingQuote } from "@/lib/pricing";
import {
  formatEventDate,
  formatEventTime,
  formatINR,
  getEffectiveSeatStatus,
} from "@/lib/utils";
import { useToast } from "@/components/ui/ToastProvider";
import type { SeatRecord } from "@/types";

function getOrCreateLockSessionId(): string {
  if (typeof window === "undefined") return "";
  let id = sessionStorage.getItem("funkaar_lock_session");
  if (!id) {
    id =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `sess-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem("funkaar_lock_session", id);
  }
  return id;
}

export function SeatMapClient({
  initialSnapshot,
}: {
  initialSnapshot: EventSnapshot;
}) {
  const router = useRouter();
  const { toast } = useToast();

  const [snapshot, setSnapshot] = useState<EventSnapshot>(initialSnapshot);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [locking, setLocking] = useState(false);
  const [sessionId, setSessionId] = useState<string>("");
  const [realtimeConnected, setRealtimeConnected] = useState(false);

  // Zoom & Pan state
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [showMiniMap, setShowMiniMap] = useState<boolean>(true);
  const viewportRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  }>({
    dragging: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
    moved: false,
  });
  const pinchRef = useRef<{ initialDist: number | null; initialZoom: number }>({
    initialDist: null,
    initialZoom: 1,
  });

  useEffect(() => {
    setSessionId(getOrCreateLockSessionId());
  }, []);

  // Auto-fit initial zoom on narrow mobile screens
  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth < 640) {
      setZoom(0.68);
    }
  }, []);

  // Periodic local expiry check for locked seats
  const [, setTick] = useState(0);
  useEffect(() => {
    const interval = setInterval(() => setTick((t) => t + 1), 5000);
    return () => clearInterval(interval);
  }, []);

  // Supabase Realtime subscription + periodic lock-expiry resync
  useEffect(() => {
    if (!snapshot.isLiveDatabase) return;

    const refreshAll = async () => {
      try {
        const res = await fetch("/api/event", { cache: "no-store" });
        if (res.ok) {
          setSnapshot(await res.json());
        }
      } catch {
        // Ignore transient network errors
      }
    };

    refreshAll();
    const poll = setInterval(refreshAll, 15000);

    if (!isSupabaseConfigured()) {
      return () => clearInterval(poll);
    }

    const supabase = createSupabaseBrowserClient();

    const channel = supabase
      .channel(`seat-map-${snapshot.event.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "seats",
          filter: `event_id=eq.${snapshot.event.id}`,
        },
        (payload) => {
          const updatedSeat = payload.new as SeatRecord | undefined;
          if (!updatedSeat?.id) return;

          setSnapshot((prev) => {
            const nextSeats = prev.seats.map((s) =>
              s.id === updatedSeat.id ? updatedSeat : s
            );
            let bookedCount = 0;
            let lockedCount = 0;
            let blockedCount = 0;
            let availableCount = 0;
            for (const s of nextSeats) {
              const eff = getEffectiveSeatStatus(s);
              if (eff === "booked") bookedCount++;
              else if (eff === "locked") lockedCount++;
              else if (eff === "blocked") blockedCount++;
              else availableCount++;
            }
            const totalBookable = nextSeats.length - blockedCount;
            return {
              ...prev,
              seats: nextSeats,
              stats: {
                ...prev.stats,
                bookedCount,
                lockedCount,
                blockedCount,
                availableCount,
                totalBookable,
                percentFilled:
                  totalBookable > 0
                    ? Number(((bookedCount / totalBookable) * 100).toFixed(1))
                    : 0,
              },
            };
          });

          // If a seat we had selected got booked/locked by someone else, deselect it
          const eff = getEffectiveSeatStatus(updatedSeat);
          if (
            eff === "booked" ||
            eff === "blocked" ||
            (eff === "locked" && updatedSeat.locked_session_id !== sessionId)
          ) {
            setSelectedIds((prev) => {
              if (prev.includes(updatedSeat.id)) {
                toast(
                  `Seat ${updatedSeat.label} was just reserved by another viewer.`,
                  "info"
                );
                return prev.filter((id) => id !== updatedSeat.id);
              }
              return prev;
            });
          }
        }
      )
      .subscribe((status) => {
        setRealtimeConnected(status === "SUBSCRIBED");
      });

    return () => {
      clearInterval(poll);
      supabase.removeChannel(channel);
    };
  }, [snapshot.event.id, snapshot.isLiveDatabase, sessionId, toast]);

  const seatsByLabel = useMemo(() => {
    const map = new Map<string, SeatRecord>();
    for (const s of snapshot.seats) {
      map.set(s.label, s);
    }
    return map;
  }, [snapshot.seats]);

  const tiersByKey = useMemo(() => {
    return new Map(snapshot.tiers.map((t) => [t.tier_key, t]));
  }, [snapshot.tiers]);

  const selectedSeats = useMemo(
    () =>
      snapshot.seats
        .filter((s) => selectedIds.includes(s.id))
        .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true })),
    [snapshot.seats, selectedIds]
  );

  const liveQuote = useMemo(() => {
    return calculatePricingQuote({
      seats: selectedSeats,
      tiers: snapshot.tiers,
      event: snapshot.event,
      confirmedSeatsSold: snapshot.stats.bookedCount,
    });
  }, [selectedSeats, snapshot.tiers, snapshot.event, snapshot.stats.bookedCount]);

  const toggleSeat = useCallback(
    (seat: SeatRecord) => {
      if (dragRef.current.moved) return;

      const eff = getEffectiveSeatStatus(seat);
      const lockedByOther =
        eff === "locked" && seat.locked_session_id !== sessionId;

      if (eff === "booked" || eff === "blocked" || lockedByOther) {
        return;
      }

      setSelectedIds((prev) => {
        if (prev.includes(seat.id)) {
          return prev.filter((id) => id !== seat.id);
        }
        if (prev.length >= snapshot.event.max_seats_per_booking) {
          toast(
            `You can select up to ${snapshot.event.max_seats_per_booking} seats per booking.`,
            "info"
          );
          return prev;
        }
        return [...prev, seat.id];
      });
    },
    [sessionId, snapshot.event.max_seats_per_booking, toast]
  );

  async function handleProceedToCheckout() {
    if (selectedIds.length === 0) return;

    if (!snapshot.isLiveDatabase) {
      toast(
        snapshot.fallbackReason ||
          "Demo mode: Configure Supabase credentials & run migrations to enable live checkout.",
        "error"
      );
      return;
    }

    if (!snapshot.event.bookings_open) {
      toast("Bookings are currently closed by the organizer.", "error");
      return;
    }

    setLocking(true);
    try {
      const res = await fetch("/api/seats/lock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: snapshot.event.id,
          seatIds: selectedIds,
          sessionId,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        toast(data.error || "Could not reserve selected seats.", "error");
        // Refresh full snapshot on conflict
        const fresh = await fetch("/api/event", { cache: "no-store" });
        if (fresh.ok) setSnapshot(await fresh.json());
        if (data.conflicts?.length) {
          setSelectedIds((prev) =>
            prev.filter((id) => {
              const seat = snapshot.seats.find((s) => s.id === id);
              return seat ? !data.conflicts.includes(seat.label) : true;
            })
          );
        }
        return;
      }

      sessionStorage.setItem(
        "funkaar_checkout_state",
        JSON.stringify({
          eventId: snapshot.event.id,
          seatIds: selectedIds,
          sessionId,
          lockedUntil: data.lockedUntil,
          quote: data.quote,
        })
      );

      router.push("/checkout");
    } catch {
      toast("Network error while locking seats. Please retry.", "error");
    } finally {
      setLocking(false);
    }
  }

  // Pan & Pinch handlers
  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("button[data-seat]")) return;
    dragRef.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
      moved: false,
    };
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragRef.current.dragging) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      dragRef.current.moved = true;
    }
    setPan({ x: dragRef.current.origX + dx, y: dragRef.current.origY + dy });
  }

  function handlePointerUp() {
    dragRef.current.dragging = false;
    setTimeout(() => {
      dragRef.current.moved = false;
    }, 50);
  }

  function handleTouchMove(e: React.TouchEvent<HTMLDivElement>) {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      if (pinchRef.current.initialDist === null) {
        pinchRef.current = { initialDist: dist, initialZoom: zoom };
      } else {
        const scale = dist / pinchRef.current.initialDist;
        setZoom(Math.min(1.6, Math.max(0.5, pinchRef.current.initialZoom * scale)));
      }
    }
  }

  function handleTouchEnd() {
    pinchRef.current.initialDist = null;
  }

  // Group rows by tier for visual section headers (BookMyShow style)
  let lastTierRendered = "";

  return (
    <div className="min-h-[calc(100vh-4rem)] flex flex-col bg-[#07070a] pb-32">
      {/* TOP INFO STRIP */}
      <div className="border-b border-white/10 bg-[#0c0c12]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-lg sm:text-xl font-bold text-white flex items-center gap-2">
              {snapshot.event.venue} — {snapshot.event.performer_name}
            </h1>
            <p className="text-xs text-zinc-400">
              {formatEventDate(snapshot.event.event_date)} •{" "}
              {formatEventTime(snapshot.event.event_date)} • Max{" "}
              {snapshot.event.max_seats_per_booking} seats
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs sm:text-sm font-medium text-zinc-200">
              <span className="text-[#f5d388] font-bold">
                {snapshot.stats.availableCount}
              </span>{" "}
              seats remaining out of{" "}
              <span className="text-zinc-400">
                {snapshot.stats.totalBookable}
              </span>
            </div>

            <div
              className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs border ${
                realtimeConnected
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                  : "bg-zinc-800/60 border-white/10 text-zinc-400"
              }`}
            >
              <Wifi className="w-3.5 h-3.5" />
              <span>{realtimeConnected ? "Live Sync" : "Sync Ready"}</span>
            </div>
          </div>
        </div>

        {!snapshot.isLiveDatabase && (
          <div className="bg-amber-500/10 border-t border-amber-500/20 px-4 py-2 text-xs text-amber-200 flex items-center justify-center gap-2">
            <Info className="w-3.5 h-3.5 shrink-0" />
            <span>
              {snapshot.fallbackReason
                ? `Preview Mode (${snapshot.fallbackReason})`
                : "Preview Mode: Seat layout loaded from /config/seatMatrix.json."}
            </span>
          </div>
        )}
      </div>

      {/* LEGEND & ZOOM CONTROLS */}
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-300">
          <div className="flex items-center gap-1.5">
            <span className="w-4 h-4 rounded-md border border-[#e6b85c]/60 bg-white/[0.04]" />
            <span>Available</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-4 h-4 rounded-md bg-[#e6b85c] border border-[#fbe5ad]" />
            <span>Selected</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-4 h-4 rounded-md bg-amber-500/25 border border-amber-400 animate-pulse" />
            <span>Locked (Paying)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-4 h-4 rounded-md bg-zinc-800 border border-zinc-700" />
            <span>Sold / Booked</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-4 h-4 rounded-md border border-dashed border-zinc-700 bg-transparent opacity-50" />
            <span>Blocked</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 rounded-xl p-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.15).toFixed(2)))}
            className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-300"
            aria-label="Zoom out"
          >
            <Minus className="w-4 h-4" />
          </button>
          <span className="text-xs font-mono-code w-11 text-center text-zinc-300">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.6, +(z + 0.15).toFixed(2)))}
            className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-300"
            aria-label="Zoom in"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(window.innerWidth < 640 ? 0.68 : 1);
              setPan({ x: 0, y: 0 });
            }}
            className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-300"
            aria-label="Reset view"
            title="Reset zoom and pan"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowMiniMap((m) => !m)}
            className={`p-1.5 rounded-lg transition-colors ${
              showMiniMap
                ? "bg-[#e6b85c]/20 text-[#e6b85c]"
                : "hover:bg-white/10 text-zinc-400"
            }`}
            aria-label="Toggle mini-map"
            title="Toggle mini-map"
          >
            <MapIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* INTERACTIVE SEAT MAP VIEWPORT */}
      <div className="relative flex-1 max-w-7xl w-full mx-auto px-2 sm:px-6 mt-4">
        <div
          ref={viewportRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#0b0b10] min-h-[540px] cursor-grab active:cursor-grabbing select-none touch-none flex items-start justify-center p-6 sm:p-10"
        >
          {/* Mini-Map Overview */}
          {showMiniMap && (
            <div className="hidden md:block absolute top-4 right-4 z-20 w-44 rounded-2xl bg-[#07070a]/90 border border-white/15 p-3 shadow-2xl backdrop-blur-md">
              <div className="flex items-center justify-between text-[10px] text-zinc-400 mb-1.5">
                <span className="uppercase tracking-wider font-semibold">
                  Auditorium Map
                </span>
                <Maximize2 className="w-3 h-3 text-[#e6b85c]" />
              </div>
              <div className="h-1 w-20 mx-auto rounded-full bg-[#e6b85c]/60 mb-2" />
              <div className="space-y-0.5">
                {SEAT_MATRIX_CONFIG.rows.map((rowCfg) => (
                  <div key={rowCfg.row} className="flex justify-center gap-[1.5px]">
                    {rowCfg.seats.map((num, idx) => {
                      if (num === null) {
                        return <span key={idx} className="w-1.5" />;
                      }
                      const seat = seatsByLabel.get(`${rowCfg.row}${num}`);
                      const eff = seat ? getEffectiveSeatStatus(seat) : "available";
                      const isSel = seat ? selectedIds.includes(seat.id) : false;
                      return (
                        <span
                          key={idx}
                          className={`w-1 h-1 rounded-[1px] ${
                            isSel
                              ? "bg-[#e6b85c]"
                              : eff === "booked"
                              ? "bg-zinc-600"
                              : eff === "locked"
                              ? "bg-amber-400"
                              : eff === "blocked"
                              ? "bg-transparent"
                              : "bg-emerald-400/50"
                          }`}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Transformable Auditorium Canvas */}
          <div
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: "top center",
            }}
            className="transition-transform duration-75 ease-out flex flex-col items-center"
          >
            {/* CURVED STAGE INDICATOR */}
            <div className="w-full max-w-xl mb-10 text-center">
              <div className="h-7 w-full rounded-t-[100%] border-t-[3px] border-[#e6b85c] bg-gradient-to-b from-[#e6b85c]/20 to-transparent shadow-[0_-12px_35px_rgba(230,184,92,0.22)]" />
              <p className="text-[11px] uppercase tracking-[0.35em] text-[#f5d388] font-semibold -mt-2">
                {SEAT_MATRIX_CONFIG.stageLabel}
              </p>
            </div>

            {/* DATA-DRIVEN SEAT ROWS */}
            <div className="space-y-2">
              {SEAT_MATRIX_CONFIG.rows.map((rowCfg) => {
                const showTierHeader = rowCfg.tier !== lastTierRendered;
                lastTierRendered = rowCfg.tier;
                const tierInfo = tiersByKey.get(rowCfg.tier);
                const tierPrice = snapshot.stats.earlyBirdActive
                  ? tierInfo?.early_bird_price ?? snapshot.event.early_bird_price
                  : tierInfo?.regular_price ?? 500;

                return (
                  <React.Fragment key={rowCfg.row}>
                    {showTierHeader && (
                      <>
                        {rowCfg.tier === "upper-deck" && (
                          <div className="my-5 py-2 border-y border-[#e6b85c]/30 bg-[#e6b85c]/[0.06] text-center">
                            <span className="text-[11px] font-bold uppercase tracking-[0.28em] text-[#f5d388]">
                              Upper Decker • Balcony (400 Seats)
                            </span>
                          </div>
                        )}
                        <div className="pt-4 pb-1.5 flex items-center justify-center gap-3">
                          <div className="h-px w-14 bg-white/10" />
                          <span
                            className="text-[11px] font-semibold uppercase tracking-[0.2em]"
                            style={{ color: tierInfo?.color || "#e6b85c" }}
                          >
                            {rowCfg.tier === "vip-reserved"
                              ? tierInfo?.name || "VIP Reserved (First 2 Rows)"
                              : `${tierInfo?.name || rowCfg.tier} • ${formatINR(
                                  tierPrice
                                )}${
                                  snapshot.stats.earlyBirdActive
                                    ? " (Early Bird)"
                                    : ""
                                }`}
                          </span>
                          <div className="h-px w-14 bg-white/10" />
                        </div>
                      </>
                    )}

                    <div className="flex items-center justify-center gap-2 sm:gap-3">
                      {/* Left Row Label */}
                      <span className="w-7 text-right text-xs font-mono-code font-semibold text-zinc-500">
                        {rowCfg.row}
                      </span>

                      <div className="flex items-center gap-1.5">
                        {rowCfg.seats.map((seatNum, colIdx) => {
                          if (seatNum === null) {
                            return (
                              <div
                                key={`aisle-${rowCfg.row}-${colIdx}`}
                                className="w-6 sm:w-8"
                                aria-hidden
                              />
                            );
                          }

                          const label = `${rowCfg.row}${seatNum}`;
                          const seat = seatsByLabel.get(label);
                          if (!seat) {
                            return (
                              <div
                                key={`empty-${label}`}
                                className="w-7 h-7 sm:w-8 sm:h-8"
                              />
                            );
                          }

                          const eff = getEffectiveSeatStatus(seat);
                          const isSelected = selectedIds.includes(seat.id);
                          const isLockedByMe =
                            eff === "locked" &&
                            seat.locked_session_id === sessionId;
                          const isLockedByOther =
                            eff === "locked" && !isLockedByMe;
                          const isDisabled =
                            eff === "booked" ||
                            eff === "blocked" ||
                            isLockedByOther;

                          return (
                            <button
                              key={seat.id}
                              type="button"
                              data-seat={label}
                              disabled={isDisabled}
                              onClick={() => toggleSeat(seat)}
                              aria-label={`Seat ${label}, ${
                                tierInfo?.name || seat.tier_key
                              }, ${formatINR(tierPrice)}, status ${
                                isSelected ? "selected" : eff
                              }`}
                              aria-pressed={isSelected}
                              className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg text-[10px] font-mono-code font-semibold transition-all flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#e6b85c] ${
                                isSelected
                                  ? "bg-[#e6b85c] text-[#07070a] border border-[#fbe5ad] shadow-md shadow-[#e6b85c]/30 scale-105"
                                  : eff === "booked"
                                  ? "bg-zinc-800/80 text-zinc-600 border border-zinc-700/60 cursor-not-allowed"
                                  : eff === "blocked"
                                  ? "bg-transparent text-zinc-700 border border-dashed border-zinc-800 cursor-not-allowed opacity-45"
                                  : isLockedByOther
                                  ? "bg-amber-500/20 text-amber-300 border border-amber-400/70 animate-pulse cursor-not-allowed"
                                  : "bg-white/[0.04] text-zinc-200 border border-white/15 hover:border-[#e6b85c] hover:bg-[#e6b85c]/15 cursor-pointer"
                              }`}
                            >
                              {eff === "blocked" ? "×" : seatNum}
                            </button>
                          );
                        })}
                      </div>

                      {/* Right Row Label */}
                      <span className="w-7 text-left text-xs font-mono-code font-semibold text-zinc-500">
                        {rowCfg.row}
                      </span>
                    </div>
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM SUMMARY BAR */}
      <motion.div
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="fixed bottom-0 inset-x-0 z-40 border-t border-white/15 bg-[#0b0b11]/95 backdrop-blur-2xl shadow-2xl"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex items-center gap-4 min-w-0">
            <div className="hidden sm:flex w-11 h-11 rounded-2xl bg-[#e6b85c]/15 border border-[#e6b85c]/30 items-center justify-center text-[#e6b85c] shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              {selectedSeats.length === 0 ? (
                <>
                  <p className="text-sm font-medium text-white">
                    Tap available seats to select
                  </p>
                  <p className="text-xs text-zinc-400">
                    Pinch or drag to navigate Vivekanand Auditorium •{" "}
                    {formatINR(snapshot.event.early_bird_price)}{" "}
                    {snapshot.stats.earlyBirdActive ? "Early Bird" : "onwards"}
                  </p>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs uppercase tracking-wider text-zinc-400">
                      {selectedSeats.length}{" "}
                      {selectedSeats.length === 1 ? "Seat" : "Seats"}:
                    </span>
                    <span className="font-mono-code text-sm font-bold text-[#f5d388] truncate">
                      {selectedSeats.map((s) => s.label).join(", ")}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400">
                    {liveQuote.pricingLabel} • Subtotal{" "}
                    {formatINR(liveQuote.subtotal)}
                    {liveQuote.convenienceFee > 0
                      ? ` + ${formatINR(liveQuote.convenienceFee)} fee`
                      : " • Zero convenience fee"}
                  </p>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-4">
            {selectedSeats.length > 0 && (
              <div className="text-left sm:text-right">
                <span className="text-[11px] uppercase tracking-wider text-zinc-400 block">
                  Total Payable
                </span>
                <span className="text-xl font-bold text-white">
                  {formatINR(liveQuote.total)}
                </span>
              </div>
            )}

            <button
              type="button"
              disabled={selectedSeats.length === 0 || locking}
              onClick={handleProceedToCheckout}
              className="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-[#f6d98e] via-[#e6b85c] to-[#c8912d] text-[#07070a] font-bold text-sm shadow-lg shadow-[#e6b85c]/20 hover:brightness-110 transition-all disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2 shrink-0"
            >
              {locking ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Reserving Seats...
                </>
              ) : (
                <>
                  Proceed to Pay
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
