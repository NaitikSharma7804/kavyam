import React from "react";
import Image from "next/image";
import Link from "next/link";
import { Instagram, Mail, Phone, Youtube } from "lucide-react";
import { DEFAULT_EVENT_CONFIG } from "@/config/eventConfig";

export function Footer() {
  return (
    <footer className="border-t border-white/[0.07] bg-[#050508] text-zinc-400">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-4 gap-8">
        <div className="md:col-span-2 space-y-3">
          <div className="flex items-center gap-2.5">
            <Image
              src="/images/funkaar-logo.jpg"
              alt="Funkaar Logo"
              width={36}
              height={36}
              className="w-9 h-9 rounded-full object-cover bg-white ring-1 ring-[#e6b85c]/40"
            />
            <span className="font-display text-lg font-bold text-white">
              FUNKAAR
            </span>
          </div>
          <p className="text-sm leading-relaxed max-w-md text-zinc-400">
            The College Art &amp; Creativity Club. Curating unforgettable nights
            of poetry, storytelling, music, and visual expression at Vivekanand
            Auditorium MIT-WPU Kothrud Pune.
          </p>
          <div className="flex items-center gap-3 pt-1">
            <a
              href={DEFAULT_EVENT_CONFIG.socials.instagram}
              target="_blank"
              rel="noreferrer"
              aria-label="Funkaar Instagram"
              className="p-2 rounded-lg bg-white/5 hover:bg-[#e6b85c]/15 hover:text-[#e6b85c] transition-colors"
            >
              <Instagram className="w-4 h-4" />
            </a>
            <a
              href={DEFAULT_EVENT_CONFIG.socials.youtube}
              target="_blank"
              rel="noreferrer"
              aria-label="Funkaar YouTube"
              className="p-2 rounded-lg bg-white/5 hover:bg-[#e6b85c]/15 hover:text-[#e6b85c] transition-colors"
            >
              <Youtube className="w-4 h-4" />
            </a>
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-widest text-zinc-200">
            Contact &amp; Venue
          </h3>
          <ul className="space-y-2 text-sm">
            <li className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#e6b85c]" />
              <a
                href={`mailto:${DEFAULT_EVENT_CONFIG.contactEmail}`}
                className="hover:text-white transition-colors"
              >
                {DEFAULT_EVENT_CONFIG.contactEmail}
              </a>
            </li>
            <li className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-[#e6b85c]" />
              <span>{DEFAULT_EVENT_CONFIG.contactPhone}</span>
            </li>
            <li className="text-zinc-500">
              {DEFAULT_EVENT_CONFIG.venueAddress}
            </li>
          </ul>
        </div>

        <div className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-widest text-zinc-200">
            Policies &amp; Links
          </h3>
          <ul className="space-y-2 text-sm">
            <li>
              <Link href="/seats" className="hover:text-white transition-colors">
                Select Seats
              </Link>
            </li>
            <li>
              <Link href="/bookings" className="hover:text-white transition-colors">
                My Bookings
              </Link>
            </li>
            <li>
              <Link href="/policies#terms" className="hover:text-white transition-colors">
                Terms &amp; Conditions
              </Link>
            </li>
            <li>
              <Link href="/policies#refund" className="hover:text-white transition-colors">
                Refund &amp; Cancellation Policy
              </Link>
            </li>
            <li>
              <Link href="/policies#privacy" className="hover:text-white transition-colors">
                Privacy Policy
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/[0.05] py-4 px-4 text-center text-xs text-zinc-500">
        © {new Date().getFullYear()} Funkaar Art &amp; Creativity Club. All rights
        reserved. Payments secured by Razorpay.
      </div>
    </footer>
  );
}
