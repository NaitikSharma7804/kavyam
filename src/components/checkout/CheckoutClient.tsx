"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Script from "next/script";
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Lock,
  Loader2,
  ShieldCheck,
  Ticket,
} from "lucide-react";
import { attendeeSchema } from "@/lib/validations";
import { formatEventDate, formatEventTime, formatINR } from "@/lib/utils";
import { useToast } from "@/components/ui/ToastProvider";
import type { EventRecord, PricingQuote } from "@/types";
import {
  createSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";

interface CheckoutSessionState {
  eventId: string;
  seatIds: string[];
  sessionId: string;
  lockedUntil: string;
  quote: PricingQuote;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (res: unknown) => void) => void;
    };
  }
}

export function CheckoutClient({ event }: { event: EventRecord }) {
  const router = useRouter();
  const { toast } = useToast();

  const [state, setState] = useState<CheckoutSessionState | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [expired, setExpired] = useState(false);
  const [paying, setPaying] = useState(false);

  // Attendee form fields
  const [fullName, setFullName] = useState("");
  const [college, setCollege] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [rollNumber, setRollNumber] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    const raw = sessionStorage.getItem("funkaar_checkout_state");
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as CheckoutSessionState;
        setState(parsed);
        const rem = Math.max(
          0,
          Math.floor((new Date(parsed.lockedUntil).getTime() - Date.now()) / 1000)
        );
        setSecondsLeft(rem);
        setExpired(rem <= 0);
      } catch {
        setState(null);
      }
    }
    setLoaded(true);

    // Pre-fill email if logged in
    if (isSupabaseConfigured()) {
      const supabase = createSupabaseBrowserClient();
      supabase.auth.getUser().then(({ data }) => {
        if (data.user?.email) {
          setEmail((prev) => prev || data.user!.email!);
        }
      });
    }
  }, []);

  // Live 8-minute seat-lock countdown
  useEffect(() => {
    if (!state || expired) return;
    const timer = setInterval(() => {
      const rem = Math.max(
        0,
        Math.floor((new Date(state.lockedUntil).getTime() - Date.now()) / 1000)
      );
      setSecondsLeft(rem);
      if (rem <= 0) {
        setExpired(true);
        fetch("/api/seats/release", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventId: state.eventId,
            sessionId: state.sessionId,
            seatIds: state.seatIds,
          }),
        }).catch(() => {});
        sessionStorage.removeItem("funkaar_checkout_state");
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [state, expired]);

  async function handleReleaseAndReturn() {
    if (state) {
      await fetch("/api/seats/release", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: state.eventId,
          sessionId: state.sessionId,
          seatIds: state.seatIds,
        }),
      }).catch(() => {});
      sessionStorage.removeItem("funkaar_checkout_state");
    }
    router.push("/seats");
  }

  async function handlePaySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!state || expired) return;

    const validation = attendeeSchema.safeParse({
      fullName,
      college,
      email,
      phone,
      rollNumber,
      acceptedTerms,
    });

    if (!validation.success) {
      const errs: Record<string, string> = {};
      for (const issue of validation.error.issues) {
        const key = String(issue.path[0] || "form");
        if (!errs[key]) errs[key] = issue.message;
      }
      setFieldErrors(errs);
      toast(validation.error.issues[0]?.message || "Check form fields", "error");
      return;
    }

    setFieldErrors({});
    setPaying(true);

    try {
      const orderRes = await fetch("/api/checkout/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: state.eventId,
          seatIds: state.seatIds,
          sessionId: state.sessionId,
          attendee: validation.data,
        }),
      });

      const orderData = await orderRes.json();
      if (!orderRes.ok) {
        toast(orderData.error || "Could not create payment order.", "error");
        setPaying(false);
        return;
      }

      if (!window.Razorpay) {
        toast(
          "Payment gateway script is still loading. Please try again in a second.",
          "error"
        );
        setPaying(false);
        return;
      }

      const options = {
        key: orderData.keyId,
        amount: orderData.amountInPaise,
        currency: orderData.currency,
        name: "Funkaar Events",
        description: `${event.title} (${orderData.quote.items
          .map((i: { label: string }) => i.label)
          .join(", ")})`,
        order_id: orderData.orderId,
        prefill: {
          name: validation.data.fullName,
          email: validation.data.email,
          contact: validation.data.phone,
        },
        theme: {
          color: "#e6b85c",
        },
        modal: {
          ondismiss: () => {
            setPaying(false);
            toast(
              "Payment cancelled. Your seats remain held until the timer ends.",
              "info"
            );
          },
        },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verifyRes = await fetch("/api/checkout/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                bookingId: orderData.bookingId,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });

            const verifyData = await verifyRes.json();
            if (!verifyRes.ok) {
              toast(
                verifyData.error ||
                  "Payment verification failed. If debited, our webhook will reconcile automatically.",
                "error"
              );
              setPaying(false);
              return;
            }

            sessionStorage.removeItem("funkaar_checkout_state");
            router.push(
              `/booking/success?bookingId=${encodeURIComponent(
                orderData.bookingId
              )}&token=${encodeURIComponent(orderData.qrToken)}`
            );
          } catch {
            toast(
              "Network error verifying payment. Check My Bookings or your email shortly.",
              "error"
            );
            setPaying(false);
          }
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on("payment.failed", () => {
        setPaying(false);
        toast("Payment failed. Please try another method or retry.", "error");
      });
      rzp.open();
    } catch {
      toast("Unable to start checkout. Please try again.", "error");
      setPaying(false);
    }
  }

  if (!loaded) {
    return (
      <div className="min-h-[65vh] flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-[#e6b85c]" />
      </div>
    );
  }

  if (!state) {
    return (
      <div className="min-h-[65vh] flex flex-col items-center justify-center px-4 text-center space-y-4">
        <Ticket className="w-12 h-12 text-[#e6b85c]" />
        <h1 className="font-display text-2xl font-bold text-white">
          No seats selected yet
        </h1>
        <p className="text-sm text-zinc-400 max-w-md">
          Pick your seats on the Vivekanand Auditorium MIT-WPU Kothrud Pune map
          first. We hold your seats for 8 minutes while you complete payment.
        </p>
        <Link
          href="/seats"
          className="px-6 py-3 rounded-xl bg-gradient-to-r from-[#f6d98e] to-[#d9a23b] text-[#07070a] font-semibold text-sm"
        >
          Go to Seat Map
        </Link>
      </div>
    );
  }

  if (expired) {
    return (
      <div className="min-h-[65vh] flex flex-col items-center justify-center px-4 text-center space-y-4">
        <AlertTriangle className="w-12 h-12 text-amber-400" />
        <h1 className="font-display text-2xl font-bold text-white">
          Seat Hold Expired
        </h1>
        <p className="text-sm text-zinc-400 max-w-md">
          Your 8-minute seat reservation expired and the seats were released so
          other students can book them.
        </p>
        <Link
          href="/seats"
          className="px-6 py-3 rounded-xl bg-gradient-to-r from-[#f6d98e] to-[#d9a23b] text-[#07070a] font-semibold text-sm"
        >
          Select Seats Again
        </Link>
      </div>
    );
  }

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
      <Script
        src="https://checkout.razorpay.com/v1/checkout.js"
        strategy="afterInteractive"
      />

      {/* Top Bar with Lock Timer */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={handleReleaseAndReturn}
          className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white"
        >
          <ArrowLeft className="w-4 h-4" />
          Change Seats (Release Hold)
        </button>

        <div
          className={`flex items-center gap-2 px-4 py-2 rounded-xl border text-sm font-medium ${
            secondsLeft <= 90
              ? "bg-rose-500/15 border-rose-500/40 text-rose-200 animate-pulse"
              : "bg-amber-500/10 border-amber-500/30 text-amber-200"
          }`}
        >
          <Clock className="w-4 h-4" />
          <span>Seats held for</span>
          <span className="font-mono-code font-bold">
            {String(mins).padStart(2, "0")}:{String(secs).padStart(2, "0")}
          </span>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-8 items-start">
        {/* Attendee Form */}
        <form
          onSubmit={handlePaySubmit}
          className="lg:col-span-7 glass-card rounded-3xl p-6 sm:p-8 space-y-5"
        >
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Attendee Details
            </h1>
            <p className="text-sm text-zinc-400 mt-1">
              Your e-ticket PDF with QR code will be emailed immediately after
              payment.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs font-medium text-zinc-300">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Aarav Sharma"
                className="w-full px-4 py-3 rounded-xl bg-black/40 border border-white/10 text-sm text-white focus:outline-none focus:border-[#e6b85c]"
              />
              {fieldErrors.fullName && (
                <p className="text-xs text-rose-400">{fieldErrors.fullName}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-300">
                Email Address *
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="aarav@college.edu"
                className="w-full px-4 py-3 rounded-xl bg-black/40 border border-white/10 text-sm text-white focus:outline-none focus:border-[#e6b85c]"
              />
              {fieldErrors.email && (
                <p className="text-xs text-rose-400">{fieldErrors.email}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-300">
                Mobile Number *
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9876543210"
                className="w-full px-4 py-3 rounded-xl bg-black/40 border border-white/10 text-sm text-white focus:outline-none focus:border-[#e6b85c]"
              />
              {fieldErrors.phone && (
                <p className="text-xs text-rose-400">{fieldErrors.phone}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-300">
                College / Organization *
              </label>
              <input
                type="text"
                required
                value={college}
                onChange={(e) => setCollege(e.target.value)}
                placeholder="e.g. Institute of Technology"
                className="w-full px-4 py-3 rounded-xl bg-black/40 border border-white/10 text-sm text-white focus:outline-none focus:border-[#e6b85c]"
              />
              {fieldErrors.college && (
                <p className="text-xs text-rose-400">{fieldErrors.college}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-300">
                College Roll No. / ID (Optional)
              </label>
              <input
                type="text"
                value={rollNumber}
                onChange={(e) => setRollNumber(e.target.value)}
                placeholder="e.g. 23BCS104"
                className="w-full px-4 py-3 rounded-xl bg-black/40 border border-white/10 text-sm text-white focus:outline-none focus:border-[#e6b85c]"
              />
            </div>
          </div>

          <label className="flex items-start gap-3 text-xs text-zinc-300 pt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={acceptedTerms}
              onChange={(e) => setAcceptedTerms(e.target.checked)}
              className="mt-0.5 rounded border-white/20 bg-black/40 text-[#e6b85c] focus:ring-[#e6b85c]"
            />
            <span>
              I agree to the{" "}
              <Link
                href="/policies"
                target="_blank"
                className="text-[#e6b85c] underline"
              >
                Terms &amp; Conditions and Refund Policy
              </Link>
              , and confirm I will carry a valid photo ID to Vivekanand
              Auditorium MIT-WPU Kothrud Pune.
            </span>
          </label>
          {fieldErrors.acceptedTerms && (
            <p className="text-xs text-rose-400">{fieldErrors.acceptedTerms}</p>
          )}

          <button
            type="submit"
            disabled={paying}
            className="w-full py-4 rounded-2xl bg-gradient-to-r from-[#f6d98e] via-[#e6b85c] to-[#c8912d] text-[#07070a] font-bold text-base shadow-xl shadow-[#e6b85c]/20 hover:brightness-110 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {paying ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Opening Razorpay Checkout...
              </>
            ) : (
              <>
                <Lock className="w-4 h-4" />
                Pay {formatINR(state.quote.total)}
              </>
            )}
          </button>

          <div className="flex items-center justify-center gap-2 text-xs text-zinc-500">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>
              UPI, Cards &amp; Netbanking • Server-verified Razorpay Checkout
            </span>
          </div>
        </form>

        {/* Order Summary */}
        <div className="lg:col-span-5 glass-card rounded-3xl p-6 sm:p-7 space-y-5">
          <div>
            <span className="text-xs uppercase tracking-[0.2em] text-[#e6b85c] font-semibold">
              Order Summary
            </span>
            <h2 className="font-display text-xl font-bold text-white mt-1">
              {event.title}
            </h2>
            <p className="text-xs text-zinc-400 mt-1">
              {event.venue} • {formatEventDate(event.event_date)} •{" "}
              {formatEventTime(event.event_date)}
            </p>
          </div>

          <div className="border-t border-white/10 pt-4 space-y-2.5">
            {state.quote.items.map((item) => (
              <div
                key={item.seatId}
                className="flex items-center justify-between text-sm"
              >
                <div>
                  <span className="font-mono-code font-bold text-[#f5d388]">
                    {item.label}
                  </span>
                  <span className="text-xs text-zinc-400 ml-2">
                    ({item.tierName})
                  </span>
                </div>
                <span className="text-white font-medium">
                  {formatINR(item.unitPrice)}
                </span>
              </div>
            ))}
          </div>

          <div className="border-t border-white/10 pt-4 space-y-2 text-sm">
            <div className="flex justify-between text-zinc-400">
              <span>Tickets Subtotal ({state.quote.seatCount})</span>
              <span>{formatINR(state.quote.subtotal)}</span>
            </div>
            <div className="flex justify-between text-zinc-400">
              <span>Convenience Fee</span>
              <span>
                {state.quote.convenienceFee > 0
                  ? formatINR(state.quote.convenienceFee)
                  : "₹0 (Waived)"}
              </span>
            </div>
            <div className="flex justify-between text-lg font-bold text-white pt-2 border-t border-white/10">
              <span>Total Amount</span>
              <span className="text-[#f5d388]">
                {formatINR(state.quote.total)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
