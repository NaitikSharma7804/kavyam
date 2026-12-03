"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LogOut,
  Menu,
  ShieldCheck,
  Ticket,
  User,
  X,
} from "lucide-react";
import {
  createSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const supabase = createSupabaseBrowserClient();

    async function loadUser() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      setUserEmail(user?.email || null);

      if (user) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .maybeSingle();
        setIsAdmin(profile?.role === "admin");
      } else {
        setIsAdmin(false);
      }
    }

    loadUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      loadUser();
    });

    return () => subscription.unsubscribe();
  }, []);

  async function handleSignOut() {
    if (!isSupabaseConfigured()) return;
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    setUserEmail(null);
    setIsAdmin(false);
    setMobileOpen(false);
    router.refresh();
  }

  const navLinks = [
    { href: "/", label: "Event" },
    { href: "/seats", label: "Book Seats" },
    { href: "/bookings", label: "My Bookings" },
  ];

  return (
    <header className="sticky top-0 z-50 border-b border-white/[0.07] bg-[#07070a]/80 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-2.5 group">
          <Image
            src="/images/funkaar-logo.jpg"
            alt="Funkaar Logo"
            width={40}
            height={40}
            className="w-10 h-10 rounded-full object-cover bg-white ring-1 ring-[#e6b85c]/40 shadow-lg shadow-[#e6b85c]/15 group-hover:scale-105 transition-transform"
          />
          <div className="leading-none">
            <span className="font-display text-lg font-bold tracking-tight text-white">
              FUNKAAR
            </span>
            <span className="block text-[10px] uppercase tracking-[0.18em] text-[#e6b85c]">
              MIT-WPU Pune • Live
            </span>
          </div>
        </Link>

        {/* Desktop Links */}
        <nav className="hidden md:flex items-center gap-1">
          {navLinks.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? "text-[#e6b85c] bg-[#e6b85c]/10"
                    : "text-zinc-300 hover:text-white hover:bg-white/5"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
          {isAdmin && (
            <Link
              href="/admin"
              className={`px-3.5 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5 transition-colors ${
                pathname.startsWith("/admin")
                  ? "text-[#e6b85c] bg-[#e6b85c]/10"
                  : "text-amber-300/90 hover:text-amber-200 hover:bg-white/5"
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              Admin
            </Link>
          )}
        </nav>

        {/* Right Actions */}
        <div className="hidden md:flex items-center gap-3">
          {userEmail ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-zinc-400 max-w-[160px] truncate px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10">
                {userEmail}
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 transition-colors"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="px-3.5 py-2 rounded-lg text-sm font-medium text-zinc-300 hover:text-white border border-white/10 hover:border-white/20 transition-colors flex items-center gap-1.5"
            >
              <User className="w-3.5 h-3.5" />
              Sign In
            </Link>
          )}

          <Link
            href="/seats"
            className="px-4 py-2 rounded-xl text-sm font-semibold bg-gradient-to-r from-[#f5d388] to-[#d9a23b] text-[#07070a] hover:brightness-110 transition-all shadow-lg shadow-[#e6b85c]/15 flex items-center gap-1.5"
          >
            <Ticket className="w-4 h-4" />
            Book Tickets
          </Link>
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setMobileOpen((o) => !o)}
          className="md:hidden p-2 rounded-lg text-zinc-300 hover:text-white hover:bg-white/5"
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-white/10 bg-[#0b0b11] px-4 py-4 space-y-2">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setMobileOpen(false)}
              className={`block px-3.5 py-2.5 rounded-xl text-sm font-medium ${
                pathname === link.href
                  ? "bg-[#e6b85c]/15 text-[#e6b85c]"
                  : "text-zinc-200 hover:bg-white/5"
              }`}
            >
              {link.label}
            </Link>
          ))}
          {isAdmin && (
            <Link
              href="/admin"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium text-amber-300 hover:bg-white/5"
            >
              <ShieldCheck className="w-4 h-4" />
              Admin Dashboard
            </Link>
          )}
          <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
            {userEmail ? (
              <>
                <span className="text-xs text-zinc-400 truncate">{userEmail}</span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="text-xs text-rose-300 px-3 py-1.5 rounded-lg bg-rose-500/10"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="w-full text-center px-4 py-2.5 rounded-xl text-sm font-medium border border-white/10 text-zinc-200"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
