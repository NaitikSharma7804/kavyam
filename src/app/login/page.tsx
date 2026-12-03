"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { KeyRound, Loader2, Mail, ShieldCheck, Sparkles } from "lucide-react";
import {
  createSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";
import { useToast } from "@/components/ui/ToastProvider";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/bookings";
  const { toast } = useToast();

  const [authMode, setAuthMode] = useState<"password" | "otp">("password");
  const [passwordIntent, setPasswordIntent] = useState<"signin" | "signup">(
    "signin"
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState<"email" | "otp">("email");
  const [loading, setLoading] = useState(false);

  const configured = isSupabaseConfigured();

  async function handlePasswordAuth(e: React.FormEvent) {
    e.preventDefault();
    if (!configured) {
      toast("Supabase Auth environment variables are not configured.", "error");
      return;
    }

    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      if (passwordIntent === "signin") {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
        toast("Signed in successfully!", "success");
        router.push(nextPath);
        router.refresh();
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(
              nextPath
            )}`,
          },
        });
        if (error) throw error;
        if (data.session) {
          toast("Account created and signed in!", "success");
          router.push(nextPath);
          router.refresh();
        } else {
          toast(
            "Account created! Check your email to confirm before signing in.",
            "success"
          );
          setPasswordIntent("signin");
        }
      }
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Authentication failed",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!configured) {
      toast("Supabase Auth environment variables are not configured.", "error");
      return;
    }

    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(
            nextPath
          )}`,
        },
      });
      if (error) throw error;
      toast("Sign-in email sent! Check your inbox.", "success");
      setStep("otp");
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Could not send login OTP",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: otp.trim(),
        type: "email",
      });
      if (error) throw error;
      toast("Signed in successfully!", "success");
      router.push(nextPath);
      router.refresh();
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Invalid or expired OTP code",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleLogin() {
    if (!configured) {
      toast("Supabase Auth environment variables are not configured.", "error");
      return;
    }
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(
          nextPath
        )}`,
      },
    });
  }

  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4 py-12">
      <div className="glass-card w-full max-w-md rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-gradient-to-br from-[#f6d98e] to-[#c8912d] flex items-center justify-center text-[#07070a]">
            <Sparkles className="w-6 h-6" />
          </div>
          <h1 className="font-display text-2xl font-bold text-white">
            Sign in to Funkaar
          </h1>
          <p className="text-sm text-zinc-400">
            Access your booked passes, re-download tickets, or manage events.
          </p>
        </div>

        {/* Auth Mode Switcher */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-black/40 border border-white/10 text-xs font-medium">
          <button
            type="button"
            onClick={() => {
              setAuthMode("password");
              setStep("email");
            }}
            className={`py-2 rounded-lg transition-colors ${
              authMode === "password"
                ? "bg-[#e6b85c] text-[#07070a] font-bold"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            Password
          </button>
          <button
            type="button"
            onClick={() => setAuthMode("otp")}
            className={`py-2 rounded-lg transition-colors ${
              authMode === "otp"
                ? "bg-[#e6b85c] text-[#07070a] font-bold"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            Email OTP / Link
          </button>
        </div>

        {authMode === "password" ? (
          <form onSubmit={handlePasswordAuth} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-300">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3.5" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@college.edu"
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-black/40 border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#e6b85c]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-300">
                Password
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3.5" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-black/40 border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#e6b85c]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#f6d98e] to-[#d9a23b] text-[#07070a] font-semibold text-sm hover:brightness-110 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              {passwordIntent === "signin" ? "Sign In" : "Create Account"}
            </button>

            <button
              type="button"
              onClick={() =>
                setPasswordIntent((i) => (i === "signin" ? "signup" : "signin"))
              }
              className="w-full text-xs text-zinc-400 hover:text-white"
            >
              {passwordIntent === "signin"
                ? "New here? Create an account"
                : "Already have an account? Sign in"}
            </button>
          </form>
        ) : step === "email" ? (
          <form onSubmit={handleSendOtp} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-300">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3.5" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@college.edu"
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-black/40 border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#e6b85c]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#f6d98e] to-[#d9a23b] text-[#07070a] font-semibold text-sm hover:brightness-110 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              Send Email OTP / Magic Link
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div className="rounded-xl bg-[#e6b85c]/10 border border-[#e6b85c]/30 p-3.5 text-xs text-zinc-200 leading-relaxed">
              We sent a sign-in email to{" "}
              <strong className="text-[#f5d388]">{email}</strong>. Click the{" "}
              <strong>Sign in</strong> link in that email to log in instantly,
              or enter the 6-digit OTP code below if enabled.
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-300">
                6-digit OTP (optional if you click the email link)
              </label>
              <input
                type="text"
                required
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="123456"
                className="w-full px-4 py-3 rounded-xl bg-black/40 border border-white/10 text-center font-mono-code text-lg tracking-[0.3em] text-white focus:outline-none focus:border-[#e6b85c]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#f6d98e] to-[#d9a23b] text-[#07070a] font-semibold text-sm hover:brightness-110 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              Verify &amp; Continue
            </button>
            <button
              type="button"
              onClick={() => setStep("email")}
              className="w-full text-xs text-zinc-400 hover:text-white"
            >
              Use a different email
            </button>
          </form>
        )}

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-white/10" />
          <span className="px-3 text-xs text-zinc-500">or</span>
          <div className="flex-grow border-t border-white/10" />
        </div>

        <button
          type="button"
          onClick={handleGoogleLogin}
          className="w-full py-3 rounded-xl border border-white/15 hover:border-white/30 hover:bg-white/5 text-sm font-medium text-white transition-colors"
        >
          Continue with Google
        </button>

        <div className="flex items-center justify-center gap-2 text-xs text-zinc-500">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Secured by Supabase Auth</span>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-[60vh]" />}>
      <LoginForm />
    </Suspense>
  );
}
