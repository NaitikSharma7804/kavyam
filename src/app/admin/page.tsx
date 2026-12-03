"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  Download,
  Loader2,
  Lock,
  PlusCircle,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Ticket,
  Unlock,
  Users,
} from "lucide-react";
import { SEAT_MATRIX_CONFIG } from "@/config/eventConfig";
import type { EventSnapshot } from "@/lib/eventData";
import { formatINR, getEffectiveSeatStatus } from "@/lib/utils";
import { useToast } from "@/components/ui/ToastProvider";
import type { BookingRecord, SeatRecord } from "@/types";

interface AdminOverviewData {
  snapshot: EventSnapshot;
  metrics: {
    totalRevenue: number;
    ticketsSold: number;
    seatsRemaining: number;
    checkedInCount: number;
    earlyBirdTickets: number;
    regularTickets: number;
  };
  salesSeries: Array<{ date: string; revenue: number; tickets: number }>;
  bookings: BookingRecord[];
}

type AdminTab = "overview" | "bookings" | "seats" | "settings";

export default function AdminDashboardPage() {
  const { toast } = useToast();
  const [tab, setTab] = useState<AdminTab>("overview");
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Bookings filter state
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Seat management state
  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
  const [manualName, setManualName] = useState("");
  const [manualEmail, setManualEmail] = useState("");
  const [manualPhone, setManualPhone] = useState("");
  const [manualCollege, setManualCollege] = useState("");
  const [manualAmount, setManualAmount] = useState<string>("0");

  // Settings form state
  const [settingsForm, setSettingsForm] = useState<{
    title: string;
    subtitle: string;
    venue: string;
    venue_address: string;
    event_date: string;
    doors_open_label: string;
    early_bird_cutoff: string;
    early_bird_limit: number;
    early_bird_price: number;
    max_seats_per_booking: number;
    convenience_fee_per_seat: number;
    bookings_open: boolean;
    tiers: Array<{
      id: string;
      name: string;
      early_bird_price: number;
      regular_price: number;
    }>;
  } | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Failed to load admin overview", "error");
        return;
      }
      setData(json);
      const ev = json.snapshot.event;
      setSettingsForm({
        title: ev.title,
        subtitle: ev.subtitle || "",
        venue: ev.venue,
        venue_address: ev.venue_address || "",
        event_date: ev.event_date.slice(0, 16),
        doors_open_label: ev.doors_open_label || "",
        early_bird_cutoff: ev.early_bird_cutoff
          ? ev.early_bird_cutoff.slice(0, 16)
          : "",
        early_bird_limit: ev.early_bird_limit,
        early_bird_price: ev.early_bird_price,
        max_seats_per_booking: ev.max_seats_per_booking,
        convenience_fee_per_seat: ev.convenience_fee_per_seat,
        bookings_open: ev.bookings_open,
        tiers: json.snapshot.tiers.map((t: { id: string; name: string; early_bird_price: number; regular_price: number }) => ({
          id: t.id,
          name: t.name,
          early_bird_price: t.early_bird_price,
          regular_price: t.regular_price,
        })),
      });
    } catch {
      toast("Network error loading admin dashboard", "error");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const filteredBookings = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.bookings.filter((b) => {
      if (statusFilter !== "all" && b.status !== statusFilter) return false;
      if (!q) return true;
      return (
        b.booking_code.toLowerCase().includes(q) ||
        b.attendee_name.toLowerCase().includes(q) ||
        b.attendee_email.toLowerCase().includes(q) ||
        b.attendee_phone.toLowerCase().includes(q) ||
        b.seat_labels.join(",").toLowerCase().includes(q) ||
        (b.razorpay_payment_id || "").toLowerCase().includes(q)
      );
    });
  }, [data, search, statusFilter]);

  function handleExportCsv() {
    if (!filteredBookings.length) {
      toast("No bookings to export.", "info");
      return;
    }
    const headers = [
      "Booking Code",
      "Name",
      "Phone",
      "Email",
      "College",
      "Roll No",
      "Seats",
      "Amount INR",
      "Payment ID",
      "Status",
      "Checked In",
      "Created At",
    ];
    const rows = filteredBookings.map((b) => [
      b.booking_code,
      `"${b.attendee_name.replace(/"/g, '""')}"`,
      b.attendee_phone,
      b.attendee_email,
      `"${b.attendee_college.replace(/"/g, '""')}"`,
      b.attendee_roll_no || "",
      `"${b.seat_labels.join(", ")}"`,
      b.total_amount,
      b.razorpay_payment_id || "",
      b.status,
      b.checked_in ? "Yes" : "No",
      b.created_at,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `funkaar-bookings-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleRefund(booking: BookingRecord) {
    if (
      !window.confirm(
        `Cancel & refund booking ${booking.booking_code} (${booking.seat_labels.join(
          ", "
        )}) for ${formatINR(booking.total_amount)}?`
      )
    ) {
      return;
    }

    setBusy(true);
    try {
      const res = await fetch(`/api/admin/bookings/${booking.id}/refund`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Failed to refund booking", "error");
      } else {
        toast(
          `Booking ${booking.booking_code} ${json.status} and ${json.releasedSeats} seat(s) released.`,
          "success"
        );
        await loadOverview();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSeatAction(action: "block" | "unblock" | "sync") {
    if (!data) return;
    if (action !== "sync" && selectedSeatIds.length === 0) {
      toast("Select seats on the map first.", "info");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/admin/seats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: data.snapshot.event.id,
          seatIds: selectedSeatIds,
          action,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Seat action failed", "error");
      } else {
        toast(
          action === "sync"
            ? `Synced ${json.seatsCount} seats from /config/seatMatrix.json.`
            : `Updated ${json.updated?.length || 0} seat(s).`,
          "success"
        );
        setSelectedSeatIds([]);
        await loadOverview();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleManualBooking(e: React.FormEvent) {
    e.preventDefault();
    if (!data || selectedSeatIds.length === 0) {
      toast("Select available seats first.", "info");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/admin/bookings/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: data.snapshot.event.id,
          seatIds: selectedSeatIds,
          attendeeName: manualName,
          attendeeEmail: manualEmail,
          attendeePhone: manualPhone,
          attendeeCollege: manualCollege,
          amountPaid: Number(manualAmount || 0),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Manual booking failed", "error");
      } else {
        toast(
          `Manual booking ${json.booking.booking_code} confirmed!`,
          "success"
        );
        setSelectedSeatIds([]);
        setManualName("");
        setManualEmail("");
        setManualPhone("");
        setManualCollege("");
        await loadOverview();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!data || !settingsForm) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: data.snapshot.event.id,
          ...settingsForm,
          event_date: new Date(settingsForm.event_date).toISOString(),
          early_bird_cutoff: settingsForm.early_bird_cutoff
            ? new Date(settingsForm.early_bird_cutoff).toISOString()
            : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Failed to save settings", "error");
      } else {
        toast("Event settings updated!", "success");
        await loadOverview();
      }
    } finally {
      setBusy(false);
    }
  }

  if (loading || !data) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#e6b85c]" />
      </div>
    );
  }

  const seatsByLabel = new Map<string, SeatRecord>(
    data.snapshot.seats.map((s) => [s.label, s])
  );
  const maxSalesRev = Math.max(
    1,
    ...data.salesSeries.map((s) => s.revenue)
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs uppercase tracking-[0.22em] text-[#e6b85c] font-semibold">
            Funkaar Admin Console
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            {data.snapshot.event.title}
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={loadOverview}
            className="px-3.5 py-2.5 rounded-xl border border-white/15 hover:bg-white/5 text-sm text-zinc-200 flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
          <Link
            href="/admin/scanner"
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#f6d98e] to-[#d9a23b] text-[#07070a] font-bold text-sm flex items-center gap-2 shadow-lg"
          >
            <QrCode className="w-4 h-4" />
            QR Entry Scanner
          </Link>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
        {(
          [
            { id: "overview", label: "Overview", icon: BarChart3 },
            { id: "bookings", label: "Bookings", icon: Ticket },
            { id: "seats", label: "Seat Map & Offline", icon: Users },
            { id: "settings", label: "Event Settings", icon: Settings },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-4 py-2 rounded-xl text-sm font-medium flex items-center gap-2 transition-colors ${
                active
                  ? "bg-[#e6b85c] text-[#07070a] font-bold"
                  : "bg-white/5 text-zinc-300 hover:bg-white/10"
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* OVERVIEW TAB */}
      {tab === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                label: "Total Revenue",
                value: formatINR(data.metrics.totalRevenue),
                sub: "Verified & manual",
              },
              {
                label: "Tickets Sold",
                value: `${data.metrics.ticketsSold}`,
                sub: `${data.snapshot.stats.percentFilled}% capacity`,
              },
              {
                label: "Seats Remaining",
                value: `${data.metrics.seatsRemaining}`,
                sub: `of ${data.snapshot.stats.totalBookable} bookable`,
              },
              {
                label: "Gate Checked-In",
                value: `${data.metrics.checkedInCount}`,
                sub: "QR validated passes",
              },
            ].map((card) => (
              <div key={card.label} className="glass-card rounded-2xl p-5">
                <span className="text-xs text-zinc-400">{card.label}</span>
                <div className="text-2xl sm:text-3xl font-bold text-white mt-1">
                  {card.value}
                </div>
                <span className="text-xs text-[#e6b85c] mt-1 block">
                  {card.sub}
                </span>
              </div>
            ))}
          </div>

          <div className="grid lg:grid-cols-3 gap-6">
            {/* Sales Over Time Chart */}
            <div className="lg:col-span-2 glass-card rounded-2xl p-6 space-y-4">
              <h2 className="font-semibold text-white">Sales Over Time</h2>
              {data.salesSeries.length === 0 ? (
                <p className="text-sm text-zinc-500 py-10 text-center">
                  No confirmed sales recorded yet.
                </p>
              ) : (
                <div className="flex items-end gap-3 h-48 pt-4">
                  {data.salesSeries.map((pt) => {
                    const heightPct = Math.max(
                      8,
                      Math.round((pt.revenue / maxSalesRev) * 100)
                    );
                    return (
                      <div
                        key={pt.date}
                        className="flex-1 flex flex-col items-center gap-2 h-full justify-end"
                      >
                        <span className="text-[11px] font-mono-code text-[#f5d388]">
                          {formatINR(pt.revenue)}
                        </span>
                        <div
                          style={{ height: `${heightPct}%` }}
                          className="w-full max-w-[44px] rounded-t-lg bg-gradient-to-t from-[#b58934] to-[#f6d98e]"
                          title={`${pt.date}: ${pt.tickets} tickets (${formatINR(
                            pt.revenue
                          )})`}
                        />
                        <span className="text-[10px] text-zinc-400 font-mono-code">
                          {pt.date.slice(5)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Early Bird vs Regular Breakdown */}
            <div className="glass-card rounded-2xl p-6 space-y-5">
              <h2 className="font-semibold text-white">
                Early Bird vs Regular
              </h2>
              <div className="space-y-4 text-sm">
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-emerald-300">Early Bird</span>
                    <span className="font-mono-code font-bold text-white">
                      {data.metrics.earlyBirdTickets} seats
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 rounded-full"
                      style={{
                        width: `${
                          data.metrics.ticketsSold
                            ? Math.round(
                                (data.metrics.earlyBirdTickets /
                                  data.metrics.ticketsSold) *
                                  100
                              )
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-[#e6b85c]">Regular / VIP / Other</span>
                    <span className="font-mono-code font-bold text-white">
                      {data.metrics.regularTickets} seats
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-[#e6b85c] rounded-full"
                      style={{
                        width: `${
                          data.metrics.ticketsSold
                            ? Math.round(
                                (data.metrics.regularTickets /
                                  data.metrics.ticketsSold) *
                                  100
                              )
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* BOOKINGS TAB */}
      {tab === "bookings" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, email, seat, booking ID..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm text-white focus:outline-none focus:border-[#e6b85c]"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3.5 py-2.5 rounded-xl bg-[#101017] border border-white/10 text-sm text-white"
              >
                <option value="all">All Statuses</option>
                <option value="confirmed">Confirmed</option>
                <option value="pending">Pending</option>
                <option value="refunded">Refunded</option>
                <option value="cancelled">Cancelled</option>
                <option value="failed">Failed</option>
              </select>
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              className="px-4 py-2.5 rounded-xl border border-white/15 hover:bg-white/5 text-sm font-medium text-white flex items-center gap-2"
            >
              <Download className="w-4 h-4 text-[#e6b85c]" />
              Export CSV ({filteredBookings.length})
            </button>
          </div>

          <div className="glass-card rounded-2xl overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/10 text-xs uppercase text-zinc-400">
                <tr>
                  <th className="p-4">Booking</th>
                  <th className="p-4">Attendee</th>
                  <th className="p-4">Seats</th>
                  <th className="p-4">Amount</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredBookings.map((b) => (
                  <tr key={b.id} className="hover:bg-white/[0.02]">
                    <td className="p-4">
                      <div className="font-mono-code font-bold text-[#f5d388]">
                        {b.booking_code}
                      </div>
                      <div className="text-xs text-zinc-500">
                        {b.razorpay_payment_id || b.payment_provider}
                      </div>
                    </td>
                    <td className="p-4">
                      <div className="font-medium text-white">
                        {b.attendee_name}
                      </div>
                      <div className="text-xs text-zinc-400">
                        {b.attendee_email} • {b.attendee_phone}
                      </div>
                    </td>
                    <td className="p-4 font-mono-code text-zinc-200">
                      {b.seat_labels.join(", ")}
                    </td>
                    <td className="p-4 font-semibold text-white">
                      {formatINR(b.total_amount)}
                    </td>
                    <td className="p-4">
                      <span
                        className={`text-[11px] uppercase px-2.5 py-0.5 rounded-full font-semibold ${
                          b.status === "confirmed"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : b.status === "refunded" || b.status === "cancelled"
                            ? "bg-rose-500/15 text-rose-300"
                            : "bg-amber-500/15 text-amber-300"
                        }`}
                      >
                        {b.status}
                      </span>
                      {b.checked_in && (
                        <span className="block text-[11px] text-emerald-400 mt-1">
                          Checked in
                        </span>
                      )}
                    </td>
                    <td className="p-4 text-right space-x-2">
                      {b.status === "confirmed" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleRefund(b)}
                          className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-medium inline-flex items-center gap-1"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Refund / Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SEATS & MANUAL BOOKING TAB */}
      {tab === "seats" && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 glass-card rounded-2xl p-5 space-y-4 overflow-x-auto">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold text-white">
                Admin Seat Map ({selectedSeatIds.length} selected)
              </h2>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleSeatAction("block")}
                  className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-white flex items-center gap-1.5"
                >
                  <Lock className="w-3.5 h-3.5" /> Block Selected
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleSeatAction("unblock")}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-xs text-emerald-300 flex items-center gap-1.5"
                >
                  <Unlock className="w-3.5 h-3.5" /> Unblock Selected
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleSeatAction("sync")}
                  className="px-3 py-1.5 rounded-lg bg-[#e6b85c]/20 hover:bg-[#e6b85c]/30 text-xs text-[#f5d388] flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Sync seatMatrix.json
                </button>
              </div>
            </div>

            <div className="space-y-1.5 min-w-[640px]">
              {SEAT_MATRIX_CONFIG.rows.map((rowCfg) => (
                <div
                  key={rowCfg.row}
                  className={`flex items-center justify-center gap-1.5 ${
                    rowCfg.row === "UA"
                      ? "pt-4 mt-3 border-t border-[#e6b85c]/30"
                      : ""
                  }`}
                >
                  <span className="w-7 text-right text-[11px] font-mono-code text-zinc-500">
                    {rowCfg.row}
                  </span>
                  {rowCfg.seats.map((num, idx) => {
                    if (num === null) {
                      return <div key={idx} className="w-4" />;
                    }
                    const seat = seatsByLabel.get(`${rowCfg.row}${num}`);
                    if (!seat) return null;
                    const eff = getEffectiveSeatStatus(seat);
                    const isSel = selectedSeatIds.includes(seat.id);
                    return (
                      <button
                        key={seat.id}
                        type="button"
                        disabled={eff === "booked"}
                        onClick={() =>
                          setSelectedSeatIds((prev) =>
                            prev.includes(seat.id)
                              ? prev.filter((id) => id !== seat.id)
                              : [...prev, seat.id]
                          )
                        }
                        title={`${seat.label} (${eff})`}
                        className={`w-6 h-6 rounded text-[9px] font-mono-code font-bold ${
                          isSel
                            ? "bg-[#e6b85c] text-[#07070a]"
                            : eff === "booked"
                            ? "bg-zinc-800 text-zinc-600 cursor-not-allowed"
                            : eff === "blocked"
                            ? "bg-rose-950/60 text-rose-400 border border-rose-500/40"
                            : eff === "locked"
                            ? "bg-amber-500/20 text-amber-300 border border-amber-400"
                            : "bg-white/5 text-zinc-300 border border-white/10 hover:border-[#e6b85c]"
                        }`}
                      >
                        {num}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* Offline / Manual Booking Form */}
          <form
            onSubmit={handleManualBooking}
            className="lg:col-span-4 glass-card rounded-2xl p-5 space-y-4"
          >
            <h2 className="font-semibold text-white flex items-center gap-2">
              <PlusCircle className="w-4 h-4 text-[#e6b85c]" />
              Offline / VIP Manual Booking
            </h2>
            <p className="text-xs text-zinc-400">
              Select available seats on the left map, then issue an instant
              confirmed pass (₹0 for VIP/Guest or offline cash amount).
            </p>
            <input
              type="text"
              required
              placeholder="Attendee Full Name"
              value={manualName}
              onChange={(e) => setManualName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-sm text-white"
            />
            <input
              type="email"
              required
              placeholder="Email (for PDF pass)"
              value={manualEmail}
              onChange={(e) => setManualEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-sm text-white"
            />
            <input
              type="tel"
              required
              placeholder="Phone Number"
              value={manualPhone}
              onChange={(e) => setManualPhone(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-sm text-white"
            />
            <input
              type="text"
              required
              placeholder="College / VIP Guest Note"
              value={manualCollege}
              onChange={(e) => setManualCollege(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-sm text-white"
            />
            <div className="space-y-1">
              <label className="text-xs text-zinc-400">
                Total Amount Collected (INR)
              </label>
              <input
                type="number"
                min={0}
                value={manualAmount}
                onChange={(e) => setManualAmount(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-sm text-white"
              />
            </div>

            <button
              type="submit"
              disabled={busy || selectedSeatIds.length === 0}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#f6d98e] to-[#d9a23b] text-[#07070a] font-bold text-sm disabled:opacity-40"
            >
              Issue Confirmed Pass ({selectedSeatIds.length} seats)
            </button>
          </form>
        </div>
      )}

      {/* SETTINGS TAB */}
      {tab === "settings" && settingsForm && (
        <form
          onSubmit={handleSaveSettings}
          className="glass-card rounded-2xl p-6 sm:p-8 space-y-6 max-w-4xl"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-white">
              Event &amp; Pricing Settings
            </h2>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={settingsForm.bookings_open}
                onChange={(e) =>
                  setSettingsForm({
                    ...settingsForm,
                    bookings_open: e.target.checked,
                  })
                }
              />
              <span className="text-zinc-200 font-medium">Bookings Open</span>
            </label>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 text-sm">
            <div className="sm:col-span-2 space-y-1">
              <label className="text-xs text-zinc-400">Event Title</label>
              <input
                type="text"
                value={settingsForm.title}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, title: e.target.value })
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-white"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-zinc-400">Venue</label>
              <input
                type="text"
                value={settingsForm.venue}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, venue: e.target.value })
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-white"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-zinc-400">Venue Address</label>
              <input
                type="text"
                value={settingsForm.venue_address}
                onChange={(e) =>
                  setSettingsForm({
                    ...settingsForm,
                    venue_address: e.target.value,
                  })
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-white"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-zinc-400">Event Date &amp; Time</label>
              <input
                type="datetime-local"
                value={settingsForm.event_date}
                onChange={(e) =>
                  setSettingsForm({
                    ...settingsForm,
                    event_date: e.target.value,
                  })
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-white"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-zinc-400">Early Bird Cutoff</label>
              <input
                type="datetime-local"
                value={settingsForm.early_bird_cutoff}
                onChange={(e) =>
                  setSettingsForm({
                    ...settingsForm,
                    early_bird_cutoff: e.target.value,
                  })
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-white"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-zinc-400">
                Early Bird Seat Limit
              </label>
              <input
                type="number"
                value={settingsForm.early_bird_limit}
                onChange={(e) =>
                  setSettingsForm({
                    ...settingsForm,
                    early_bird_limit: Number(e.target.value),
                  })
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-white"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-zinc-400">
                Max Seats per Booking
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={settingsForm.max_seats_per_booking}
                onChange={(e) =>
                  setSettingsForm({
                    ...settingsForm,
                    max_seats_per_booking: Number(e.target.value),
                  })
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-white"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-zinc-400">
                Convenience Fee / Seat (INR)
              </label>
              <input
                type="number"
                min={0}
                value={settingsForm.convenience_fee_per_seat}
                onChange={(e) =>
                  setSettingsForm({
                    ...settingsForm,
                    convenience_fee_per_seat: Number(e.target.value),
                  })
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-white"
              />
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-white/10">
            <h3 className="text-sm font-semibold text-[#f5d388]">
              Seat Tier Pricing (INR)
            </h3>
            {settingsForm.tiers.map((tier, idx) => (
              <div key={tier.id} className="grid grid-cols-3 gap-3 text-sm">
                <input
                  type="text"
                  value={tier.name}
                  onChange={(e) => {
                    const next = [...settingsForm.tiers];
                    next[idx] = { ...next[idx], name: e.target.value };
                    setSettingsForm({ ...settingsForm, tiers: next });
                  }}
                  className="px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white"
                />
                <input
                  type="number"
                  value={tier.early_bird_price}
                  onChange={(e) => {
                    const next = [...settingsForm.tiers];
                    next[idx] = {
                      ...next[idx],
                      early_bird_price: Number(e.target.value),
                    };
                    setSettingsForm({ ...settingsForm, tiers: next });
                  }}
                  placeholder="Early Bird ₹"
                  className="px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white"
                />
                <input
                  type="number"
                  value={tier.regular_price}
                  onChange={(e) => {
                    const next = [...settingsForm.tiers];
                    next[idx] = {
                      ...next[idx],
                      regular_price: Number(e.target.value),
                    };
                    setSettingsForm({ ...settingsForm, tiers: next });
                  }}
                  placeholder="Regular ₹"
                  className="px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white"
                />
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={busy}
            className="px-6 py-3 rounded-xl bg-gradient-to-r from-[#f6d98e] to-[#d9a23b] text-[#07070a] font-bold text-sm"
          >
            Save Event Settings
          </button>
        </form>
      )}
    </div>
  );
}
