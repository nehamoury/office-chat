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
    <main className="min-h-screen flex items-center justify-center bg-[#efeae2] dark:bg-[#0b141a] p-4">
      <div className="w-full max-w-md rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111b21] p-6 shadow-md">
        <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
          Office Chat
        </h1>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
          {isSignUp
            ? "Create an account to start chatting in real time"
            : "Sign in to your account"}
        </p>

        {/* Auth Method Toggle: Phone vs Email */}
        <div className="mt-4 grid grid-cols-2 gap-1 rounded-lg bg-zinc-100 dark:bg-[#202c33] p-1">
          <button
            type="button"
            onClick={() => {
              setAuthMethod("phone");
              setError(null);
            }}
            className={`rounded-md py-1.5 text-xs font-medium transition ${
              authMethod === "phone"
                ? "bg-emerald-600 text-white shadow-sm"
                : "text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white"
            }`}
          >
            📱 Phone Number
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMethod("email");
              setError(null);
            }}
            className={`rounded-md py-1.5 text-xs font-medium transition ${
              authMethod === "email"
                ? "bg-emerald-600 text-white shadow-sm"
                : "text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white"
            }`}
          >
            ✉️ Email
          </button>
        </div>

        {!configured && (
          <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
            Add <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
            <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to{" "}
            <code>.env.local</code> (or Vercel Environment Variables) first.
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {isSignUp && (
            <div>
              <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                Display Name
              </label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. Rahul"
                className="mt-1 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#202c33] px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 outline-none focus:border-emerald-500"
              />
            </div>
          )}

          {authMethod === "phone" ? (
            <div>
              <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                Phone Number
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. 9876543210"
                className="mt-1 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#202c33] px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 outline-none focus:border-emerald-500"
              />
            </div>
          ) : (
            <div>
              <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#202c33] px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 outline-none focus:border-emerald-500"
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300">
              Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="mt-1 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#202c33] px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 outline-none focus:border-emerald-500"
            />
          </div>

          {error && (
            <p className="rounded-lg bg-red-50 dark:bg-red-950/40 p-2.5 text-xs text-red-600 dark:text-red-300">
              {error}
            </p>
          )}

          {info && (
            <p className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 p-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              {info}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {loading
              ? "Please wait..."
              : isSignUp
              ? "Create Account"
              : "Sign In"}
          </button>
        </form>

        <div className="mt-4 text-center text-sm text-zinc-600 dark:text-zinc-400">
          {isSignUp ? "Already have an account?" : "New here?"}{" "}
          <button
            type="button"
            onClick={() => {
              setIsSignUp(!isSignUp);
              setError(null);
              setInfo(null);
            }}
            className="font-medium text-emerald-600 hover:underline"
          >
            {isSignUp ? "Sign In" : "Create Account"}
          </button>
        </div>
      </div>
    </main>
  );
}
