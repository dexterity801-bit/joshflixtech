
"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#08090d] px-4 py-8 text-white sm:px-6">
      <div className="pointer-events-none absolute -left-40 top-0 h-96 w-96 rounded-full bg-[#d6aa55]/10 blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-40 right-0 h-96 w-96 rounded-full bg-[#d6aa55]/10 blur-[120px]" />

      <div className="relative grid w-full max-w-6xl overflow-hidden rounded-[30px] border border-[#d6aa55]/20 bg-[#101116] shadow-[0_30px_100px_rgba(0,0,0,0.65)] lg:min-h-[690px] lg:grid-cols-2">

        {/* Welcome panel */}
        <section className="relative hidden overflow-hidden bg-[#17140f] p-12 lg:flex lg:flex-col lg:justify-between">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_70%_20%,rgba(214,170,85,0.23),transparent_50%),linear-gradient(145deg,#211b12,#090a0e_75%)]" />

          <div className="absolute -right-20 top-20 h-72 w-72 rounded-full border border-[#d6aa55]/20" />
          <div className="absolute -right-10 top-32 h-52 w-52 rounded-full border border-[#d6aa55]/20" />

          <div className="relative z-10">
            <Link href="/" className="text-2xl font-black tracking-tight">
              JOSHFLIX<span className="text-[#d6aa55]">TECH</span>
            </Link>

            <div className="mt-28 max-w-md">
              <span className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#d6aa55]/30 bg-[#d6aa55]/10 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.25em] text-[#e7bc70]">
                <span className="h-2 w-2 rounded-full bg-[#d6aa55]" />
                Your private cinema
              </span>

              <h1 className="text-5xl font-black leading-[1.08] tracking-tight xl:text-6xl">
                Every story.
                <br />
                Every moment.
                <br />
                <span className="text-[#d6aa55]">One destination.</span>
              </h1>

              <p className="mt-7 max-w-sm text-sm leading-8 text-gray-400">
                Step into a world of exceptional movies and television
                series. Your next unforgettable experience starts here.
              </p>
            </div>
          </div>

          <div className="relative z-10 flex items-center justify-between border-t border-white/10 pt-6 text-[10px] uppercase tracking-[0.2em] text-gray-500">
            <span>Entertainment. Discovery. Experience.</span>
            <span className="text-[#d6aa55]">JFT</span>
          </div>
        </section>

        {/* Login panel */}
        <section className="flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-14">
          <div className="mb-10 text-center lg:hidden">
            <Link href="/" className="text-2xl font-black tracking-tight">
              JOSHFLIX<span className="text-[#d6aa55]">TECH</span>
            </Link>
          </div>

          <div className="mx-auto w-full max-w-md">
            <div className="mb-8">
              <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.3em] text-[#d6aa55]">
                Welcome back
              </p>

              <h2 className="text-3xl font-black tracking-tight sm:text-4xl">
                Sign in to your account
              </h2>

              <p className="mt-3 text-sm leading-7 text-gray-400">
                Your next favourite movie is waiting. Sign in to continue.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label htmlFor="email" className="mb-2 block text-xs font-semibold text-gray-300">
                  Email address
                </label>

                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-white/10 bg-[#08090d] px-4 py-4 text-sm text-white outline-none transition placeholder:text-gray-600 focus:border-[#d6aa55] focus:ring-2 focus:ring-[#d6aa55]/10"
                />
              </div>

              <div>
                <label htmlFor="password" className="mb-2 block text-xs font-semibold text-gray-300">
                  Password
                </label>

                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-xl border border-white/10 bg-[#08090d] px-4 py-4 pr-20 text-sm text-white outline-none transition placeholder:text-gray-600 focus:border-[#d6aa55] focus:ring-2 focus:ring-[#d6aa55]/10"
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-[10px] font-bold uppercase tracking-wider text-[#d6aa55] hover:text-[#f0d6a5]"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              {error && (
                <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm leading-6 text-red-300">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-gradient-to-r from-[#e8c783] via-[#d6aa55] to-[#b58a43] px-5 py-4 text-sm font-black uppercase tracking-wider text-[#17130d] shadow-lg shadow-[#d6aa55]/10 transition duration-300 hover:-translate-y-0.5 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? "Signing in..." : "Sign In"}
              </button>
            </form>

            <div className="my-8 flex items-center gap-4">
              <div className="h-px flex-1 bg-white/10" />
              <span className="text-[9px] uppercase tracking-[0.2em] text-gray-600">
                New to Joshflixtech?
              </span>
              <div className="h-px flex-1 bg-white/10" />
            </div>

            <Link
              href="/register"
              className="block w-full rounded-xl border border-[#d6aa55]/40 bg-[#d6aa55]/[0.06] px-5 py-4 text-center text-sm font-bold text-[#e7bc70] transition hover:border-[#d6aa55] hover:bg-[#d6aa55]/10"
            >
              Create an Account
            </Link>

            <Link
              href="/"
              className="mt-8 block text-center text-xs text-gray-500 transition hover:text-[#d6aa55]"
            >
              ← Back to Joshflixtech
            </Link>

            <p className="mt-8 text-center text-[9px] uppercase tracking-[0.2em] text-gray-700">
              © 2026 Joshflixtech. All rights reserved.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
