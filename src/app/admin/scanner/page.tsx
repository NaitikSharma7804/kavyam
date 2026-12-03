"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Html5Qrcode } from "html5-qrcode";
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Loader2,
  QrCode,
  XCircle,
} from "lucide-react";
import type { BookingRecord } from "@/types";

interface ScanResult {
  status: "VALID" | "ALREADY_USED" | "INVALID";
  message: string;
  booking?: BookingRecord;
}

export default function AdminScannerPage() {
  const [scanning, setScanning] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [manualCode, setManualCode] = useState("");
  const [result, setResult] = useState<ScanResult | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScannedRef = useRef<{ token: string; at: number }>({
    token: "",
    at: 0,
  });

  const verifyToken = useCallback(async (qrToken: string) => {
    const now = Date.now();
    if (
      lastScannedRef.current.token === qrToken &&
      now - lastScannedRef.current.at < 3500
    ) {
      return;
    }
    lastScannedRef.current = { token: qrToken, at: now };

    setVerifying(true);
    try {
      const res = await fetch("/api/admin/checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ qrToken }),
      });
      const json: ScanResult = await res.json();
      setResult(json);
    } catch {
      setResult({
        status: "INVALID",
        message: "Network error validating ticket.",
      });
    } finally {
      setVerifying(false);
    }
  }, []);

  async function startCamera() {
    setResult(null);
    try {
      const html5QrCode = new Html5Qrcode("qr-reader-region");
      scannerRef.current = html5QrCode;
      await html5QrCode.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decodedText) => {
          verifyToken(decodedText);
        },
        () => {}
      );
      setScanning(true);
    } catch {
      setResult({
        status: "INVALID",
        message:
          "Camera access denied or unavailable. Use manual Booking ID lookup below.",
      });
    }
  }

  async function stopCamera() {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      } catch {
        // ignore cleanup errors
      }
      scannerRef.current = null;
    }
    setScanning(false);
  }

  useEffect(() => {
    return () => {
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, []);

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href="/admin"
          className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white"
        >
          <ArrowLeft className="w-4 h-4" />
          Admin Dashboard
        </Link>
        <span className="text-xs uppercase tracking-widest text-[#e6b85c] font-semibold">
          Vivekanand Auditorium Gate Scanner
        </span>
      </div>

      <div className="glass-card rounded-3xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold text-white">
              QR Ticket Check-In
            </h1>
            <p className="text-xs text-zinc-400">
              Point camera at attendee&apos;s PDF pass QR code.
            </p>
          </div>
          {!scanning ? (
            <button
              type="button"
              onClick={startCamera}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#f6d98e] to-[#d9a23b] text-[#07070a] font-bold text-sm flex items-center gap-2"
            >
              <Camera className="w-4 h-4" />
              Start Camera
            </button>
          ) : (
            <button
              type="button"
              onClick={stopCamera}
              className="px-4 py-2.5 rounded-xl bg-rose-500/20 text-rose-300 border border-rose-500/40 font-semibold text-sm"
            >
              Stop Camera
            </button>
          )}
        </div>

        <div
          id="qr-reader-region"
          className="w-full min-h-[260px] rounded-2xl overflow-hidden bg-black/60 border border-white/10 flex items-center justify-center"
        >
          {!scanning && (
            <div className="text-center text-zinc-500 p-6 space-y-2">
              <QrCode className="w-10 h-10 mx-auto opacity-60" />
              <p className="text-xs">Camera preview inactive</p>
            </div>
          )}
        </div>

        {/* Manual Code Lookup */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (manualCode.trim()) verifyToken(manualCode.trim());
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder="Or enter Booking ID (e.g. FNK-9A4K2M)"
            className="flex-1 px-4 py-2.5 rounded-xl bg-black/40 border border-white/10 text-sm font-mono-code text-white focus:outline-none focus:border-[#e6b85c]"
          />
          <button
            type="submit"
            disabled={verifying}
            className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-semibold text-white"
          >
            {verifying ? <Loader2 className="w-4 h-4 animate-spin" /> : "Verify"}
          </button>
        </form>
      </div>

      {/* Verification Status Banner */}
      {result && (
        <div
          className={`rounded-3xl p-6 border-2 space-y-3 ${
            result.status === "VALID"
              ? "bg-emerald-950/70 border-emerald-400 text-emerald-100"
              : result.status === "ALREADY_USED"
              ? "bg-amber-950/70 border-amber-400 text-amber-100"
              : "bg-rose-950/70 border-rose-500 text-rose-100"
          }`}
        >
          <div className="flex items-center gap-3">
            {result.status === "VALID" && (
              <CheckCircle2 className="w-8 h-8 text-emerald-400 shrink-0" />
            )}
            {result.status === "ALREADY_USED" && (
              <AlertTriangle className="w-8 h-8 text-amber-400 shrink-0" />
            )}
            {result.status === "INVALID" && (
              <XCircle className="w-8 h-8 text-rose-400 shrink-0" />
            )}
            <div>
              <h2 className="text-xl font-bold tracking-wide">
                {result.status.replace("_", " ")}
              </h2>
              <p className="text-sm opacity-90">{result.message}</p>
            </div>
          </div>

          {result.booking && (
            <div className="pt-3 border-t border-white/15 grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="opacity-70 block">Booking ID</span>
                <span className="font-mono-code font-bold text-sm">
                  {result.booking.booking_code}
                </span>
              </div>
              <div>
                <span className="opacity-70 block">
                  Seats ({result.booking.seat_count})
                </span>
                <span className="font-mono-code font-bold text-sm">
                  {result.booking.seat_labels.join(", ")}
                </span>
              </div>
              <div>
                <span className="opacity-70 block">Attendee</span>
                <span className="font-medium">
                  {result.booking.attendee_name}
                </span>
              </div>
              <div>
                <span className="opacity-70 block">College</span>
                <span className="font-medium">
                  {result.booking.attendee_college}
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
