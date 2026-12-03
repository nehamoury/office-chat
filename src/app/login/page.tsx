"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";

type AuthMethod = "phone" | "email";

function normalizePhone(raw: string): string {
  return raw.replace(/\D/g, "");
}

export default function LoginPage() {
  const router = useRouter();
  const [authMethod, setAuthMethod] = useState<AuthMethod>("phone");
  const [isSignUp, setIsSignUp] = useState(false);
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const configured = isSupabaseConfigured();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (!configured) {
      setError("Supabase environment variables are not configured yet.");
      return;
    }

    let authEmail = email.trim();
    let displayContact = authEmail;

    if (authMethod === "phone") {
      const digits = normalizePhone(phone);
      if (digits.length < 10 || digits.length > 15) {
        setError("Please enter a valid 10-15 digit phone number.");
        return;
      }
      authEmail = `phone_${digits}@officechat.local`;
      displayContact = digits;
    }

    setLoading(true);
    const supabase = getSupabaseClient();

    try {
      if (isSignUp) {
        const cleanName = username.trim() || displayContact;
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: authEmail,
          password,
          options: {
            data: { username: cleanName, contact: displayContact },
          },
        });

        if (signUpError) throw signUpError;

        if (data.session && data.user) {
          await supabase.from("profiles").upsert({
            id: data.user.id,
            username: cleanName,
            email: displayContact,
          });
          router.push("/");
          return;
        }

        setInfo(
          "Account created! Check your email to confirm (or disable 'Confirm email' in Supabase Auth settings for instant login)."
        );
      } else {
        const { data, error: signInError } =
          await supabase.auth.signInWithPassword({
            email: authEmail,
            password,
          });

        if (signInError) throw signInError;

        if (data.user) {
          const fallbackName =
            (data.user.user_metadata?.username as string | undefined) ||
            displayContact;
          await supabase.from("profiles").upsert({
            id: data.user.id,
            username: fallbackName,
            email: displayContact,
          });
        }

        router.push("/");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="h-dvh overflow-y-auto flex items-center justify-center bg-gradient-to-br from-[#071329] via-[#0B1B38] to-[#061024] p-4">
      <div className="w-full max-w-md rounded-3xl border border-[rgba(110,160,255,0.2)] bg-[rgba(11,27,56,0.8)] backdrop-blur-xl p-7 shadow-[0_20px_60px_rgba(0,0,0,0.45)] text-[#F4F7FF]">
        <h1 className="text-2xl font-bold tracking-tight">Office Chat</h1>
        <p className="mt-1 text-sm text-[#A9BAD6]">
          {isSignUp
            ? "Create an account to start chatting in real time"
            : "Connect · Collaborate · Grow"}
        </p>

        {/* Auth Method Toggle: Phone vs Email */}
        <div className="mt-5 grid grid-cols-2 gap-1 rounded-2xl bg-[rgba(25,55,105,0.45)] p-1 border border-[rgba(110,160,255,0.16)]">
          <button
            type="button"
            onClick={() => {
              setAuthMethod("phone");
              setError(null);
            }}
            className={`rounded-xl py-2 text-xs font-semibold transition ${
              authMethod === "phone"
                ? "bg-gradient-to-r from-[#2998FF] to-[#1A73E8] text-white shadow-sm"
                : "text-[#A9BAD6] hover:text-white"
            }`}
          >
            Phone Number
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMethod("email");
              setError(null);
            }}
            className={`rounded-xl py-2 text-xs font-semibold transition ${
              authMethod === "email"
                ? "bg-gradient-to-r from-[#2998FF] to-[#1A73E8] text-white shadow-sm"
                : "text-[#A9BAD6] hover:text-white"
            }`}
          >
            Email
          </button>
        </div>

        {!configured && (
          <div className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
            Add <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
            <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to{" "}
            <code>.env.local</code> (or Vercel Environment Variables) first.
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {isSignUp && (
            <div>
              <label className="block text-xs font-medium text-[#A9BAD6] mb-1.5">
                Display Name
              </label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. Rahul"
                className="w-full rounded-xl border border-[rgba(110,160,255,0.2)] bg-[rgba(25,55,105,0.35)] px-3.5 py-2.5 text-sm text-[#F4F7FF] placeholder-[#A9BAD6]/60 outline-none focus:ring-1 focus:ring-[#2998FF]"
              />
            </div>
          )}

          {authMethod === "phone" ? (
            <div>
              <label className="block text-xs font-medium text-[#A9BAD6] mb-1.5">
                Phone Number
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. 9876543210"
                className="w-full rounded-xl border border-[rgba(110,160,255,0.2)] bg-[rgba(25,55,105,0.35)] px-3.5 py-2.5 text-sm text-[#F4F7FF] placeholder-[#A9BAD6]/60 outline-none focus:ring-1 focus:ring-[#2998FF]"
              />
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-[#A9BAD6] mb-1.5">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-[rgba(110,160,255,0.2)] bg-[rgba(25,55,105,0.35)] px-3.5 py-2.5 text-sm text-[#F4F7FF] placeholder-[#A9BAD6]/60 outline-none focus:ring-1 focus:ring-[#2998FF]"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#A9BAD6] mb-1.5">
              Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full rounded-xl border border-[rgba(110,160,255,0.2)] bg-[rgba(25,55,105,0.35)] px-3.5 py-2.5 text-sm text-[#F4F7FF] placeholder-[#A9BAD6]/60 outline-none focus:ring-1 focus:ring-[#2998FF]"
            />
          </div>

          {error && (
            <p className="rounded-xl bg-rose-500/15 p-2.5 text-xs text-rose-300">
              {error}
            </p>
          )}

          {info && (
            <p className="rounded-xl bg-emerald-500/15 p-2.5 text-xs text-emerald-300">
              {info}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-gradient-to-r from-[#2998FF] to-[#1A73E8] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_4px_18px_rgba(41,152,255,0.4)] hover:opacity-95 disabled:opacity-50 transition"
          >
            {loading
              ? "Please wait..."
              : isSignUp
              ? "Create Account"
              : "Sign In"}
          </button>
        </form>

        <div className="mt-5 text-center text-sm text-[#A9BAD6]">
          {isSignUp ? "Already have an account?" : "New here?"}{" "}
          <button
            type="button"
            onClick={() => {
              setIsSignUp(!isSignUp);
              setError(null);
              setInfo(null);
            }}
            className="font-semibold text-[#38C8F5] hover:underline"
          >
            {isSignUp ? "Sign In" : "Create Account"}
          </button>
        </div>
      </div>
    </main>
  );
}
