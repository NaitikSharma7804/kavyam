import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function PoliciesPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-12">
      <Link
        href="/"
        className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Event
      </Link>

      <div className="space-y-2">
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
          Terms, Refund &amp; Privacy Policies
        </h1>
        <p className="text-sm text-zinc-400">
          Funkaar Art &amp; Creativity Club • Vivekanand Auditorium MIT-WPU
          Kothrud Pune
        </p>
      </div>

      <section id="terms" className="glass-card rounded-2xl p-6 space-y-3">
        <h2 className="text-xl font-semibold text-[#f5d388]">
          1. Terms &amp; Conditions
        </h2>
        <ul className="list-disc pl-5 space-y-2 text-sm text-zinc-300 leading-relaxed">
          <li>
            Entry to Vivekanand Auditorium MIT-WPU Kothrud Pune requires a
            valid Funkaar e-ticket QR code and a valid college or
            government-issued photo ID.
          </li>
          <li>
            Each QR pass admits the exact number of seats listed on the ticket
            and is valid for a single check-in.
          </li>
          <li>
            Flash photography, professional recording equipment, and outside
            food/beverages are not permitted inside the auditorium.
          </li>
          <li>
            Organizers reserve the right to deny entry or modify seating in the
            interest of auditorium safety.
          </li>
        </ul>
      </section>

      <section id="refund" className="glass-card rounded-2xl p-6 space-y-3">
        <h2 className="text-xl font-semibold text-[#f5d388]">
          2. Refund &amp; Cancellation Policy
        </h2>
        <p className="text-sm text-zinc-300 leading-relaxed">
          Confirmed tickets are non-cancellable and non-refundable by the
          attendee. In the event of show cancellation or rescheduling by Funkaar,
          100% of the ticket price will be refunded via Razorpay to the original
          payment method within 5–7 business days.
        </p>
        <p className="text-sm text-zinc-400 leading-relaxed">
          If your payment was debited but your ticket was not generated due to
          network interruption, our automated webhook verifies and issues your
          pass or initiates a refund automatically.
        </p>
      </section>

      <section id="privacy" className="glass-card rounded-2xl p-6 space-y-3">
        <h2 className="text-xl font-semibold text-[#f5d388]">
          3. Privacy Policy
        </h2>
        <p className="text-sm text-zinc-300 leading-relaxed">
          We collect only the attendee details (name, email, phone number,
          college/organization, and optional roll number) required to issue your
          e-ticket, send confirmation emails, and verify entry at Vivekanand
          Auditorium MIT-WPU Kothrud Pune. Payment card/UPI credentials are
          handled securely by Razorpay and never stored on our servers.
        </p>
      </section>
    </div>
  );
}
