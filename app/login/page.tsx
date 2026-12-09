"use client";

import Link from "next/link";
import { useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    setLoading(false);

    if (signInError) {
      setError(
        signInError.message.includes("Invalid login credentials")
          ? "Email or password is incorrect. Check your details or create an account."
          : signInError.message
      );
      return;
    }

    router.replace("/profiles");
router.refresh();
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#08090d] px-5 py-12 text-white">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-8 block text-center text-3xl font-black tracking-tight">
          JOSHFLIX<span className="text-[#d6aa55]">TECH</span>
        </Link>

        <section className="rounded-3xl border border-white/10 bg-white/[0.04] p-7 shadow-2xl sm:p-9">
          <p className="mb-2 text-center text-xs font-bold uppercase tracking-[0.25em] text-[#d6aa55]">
            Welcome back
          </p>
          <h1 className="text-center text-3xl font-black">Sign in to your account</h1>
          <p className="mt-3 text-center text-sm leading-6 text-gray-400">
            Sign in to continue watching and keep your watch history with you.
          </p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            <div>
              <label htmlFor="email" className="mb-2 block text-sm font-semibold text-gray-200">Email address</label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-white/15 bg-black/30 px-4 py-3.5 text-white outline-none transition placeholder:text-gray-600 focus:border-[#d6aa55]"
              />
            </div>

            <div>
              <label htmlFor="password" className="mb-2 block text-sm font-semibold text-gray-200">Password</label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-xl border border-white/15 bg-black/30 px-4 py-3.5 text-white outline-none transition placeholder:text-gray-600 focus:border-[#d6aa55]"
              />
            </div>

            {error && (
              <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#d6aa55] px-5 py-3.5 font-bold text-black transition hover:bg-[#edc77d] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <p className="mt-7 text-center text-sm text-gray-400">
            Don&apos;t have an account?{" "}
            <Link href="/register" className="font-bold text-[#e7bc70] hover:underline">Create one</Link>
          </p>
          <Link href="/" className="mt-5 block text-center text-sm text-gray-500 transition hover:text-white">← Back to Joshflixtech</Link>
        </section>
      </div>
    </main>
  );
}
