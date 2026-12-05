"use client";

import Link from "next/link";
import { useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function RegisterPage() {
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (password.length < 8) {
      setError("Please use a password with at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setLoading(true);

    const { data, error: signUpError } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          display_name: displayName.trim(),
        },
      },
    });

    setLoading(false);

    if (signUpError) {
      setError(signUpError.message);
      return;
    }

    if (data.session) {
      router.replace("/");
      router.refresh();
      return;
    }

    setMessage("Your account has been created. Check your email for a confirmation link, then return here to sign in.");
    setPassword("");
    setConfirmPassword("");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#08090d] px-5 py-12 text-white">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-8 block text-center text-3xl font-black tracking-tight">
          JOSHFLIX<span className="text-[#d6aa55]">TECH</span>
        </Link>

        <section className="rounded-3xl border border-white/10 bg-white/[0.04] p-7 shadow-2xl sm:p-9">
          <p className="mb-2 text-center text-xs font-bold uppercase tracking-[0.25em] text-[#d6aa55]">
            Join Joshflixtech
          </p>
          <h1 className="text-center text-3xl font-black">Create your account</h1>
          <p className="mt-3 text-center text-sm leading-6 text-gray-400">
            Create an account to keep your viewing progress available when you use another device.
          </p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-4">
            <div>
              <label htmlFor="displayName" className="mb-2 block text-sm font-semibold text-gray-200">Display name</label>
              <input
                id="displayName"
                type="text"
                autoComplete="name"
                required
                maxLength={60}
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                placeholder="Your name"
                className="w-full rounded-xl border border-white/15 bg-black/30 px-4 py-3.5 text-white outline-none transition placeholder:text-gray-600 focus:border-[#d6aa55]"
              />
            </div>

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
                autoComplete="new-password"
                minLength={8}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="At least 8 characters"
                className="w-full rounded-xl border border-white/15 bg-black/30 px-4 py-3.5 text-white outline-none transition placeholder:text-gray-600 focus:border-[#d6aa55]"
              />
            </div>

            <div>
              <label htmlFor="confirmPassword" className="mb-2 block text-sm font-semibold text-gray-200">Confirm password</label>
              <input
                id="confirmPassword"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="Enter your password again"
                className="w-full rounded-xl border border-white/15 bg-black/30 px-4 py-3.5 text-white outline-none transition placeholder:text-gray-600 focus:border-[#d6aa55]"
              />
            </div>

            {error && (
              <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>
            )}
            {message && (
              <div role="status" className="rounded-xl border border-green-500/30 bg-green-500/10 px-4 py-3 text-sm leading-6 text-green-200">
                {message} <Link href="/login" className="font-bold underline">Go to Sign In</Link>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#d6aa55] px-5 py-3.5 font-bold text-black transition hover:bg-[#edc77d] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Creating account..." : "Create Account"}
            </button>
          </form>

          <p className="mt-7 text-center text-sm text-gray-400">
            Already have an account?{" "}
            <Link href="/login" className="font-bold text-[#e7bc70] hover:underline">Sign in</Link>
          </p>
          <Link href="/" className="mt-5 block text-center text-sm text-gray-500 transition hover:text-white">← Back to Joshflixtech</Link>
        </section>
      </div>
    </main>
  );
}
