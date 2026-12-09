
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useViewingProfile } from "../components/ViewingProfileProvider";

export default function DashboardPage() {
  const router = useRouter();

  const {
    activeProfile,
    loading: profileLoading,
  } = useViewingProfile();

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [watchlistCount, setWatchlistCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadAccount() {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (!active) return;

      if (authError || !authData.user) {
        router.replace("/login");
        return;
      }

      const user = authData.user;

      setEmail(user.email ?? "");

      const { data: profile } = await supabase
        .from("profiles")
        .select("display_name")
        .eq("id", user.id)
        .maybeSingle();

      if (!active) return;

      setDisplayName(profile?.display_name || "Movie Lover");
      setLoading(false);
    }

    void loadAccount();

    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    let active = true;

    async function loadWatchlistCount() {
      if (profileLoading) return;

      if (!activeProfile) {
        setWatchlistCount(0);
        return;
      }

      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (!active) return;

      if (authError || !authData.user) {
        router.replace("/login");
        return;
      }

      if (authData.user.id !== activeProfile.user_id) {
        setWatchlistCount(0);
        return;
      }

      const { count, error } = await supabase
        .from("watchlist")
        .select("*", { count: "exact", head: true })
        .eq("user_id", authData.user.id)
        .eq("viewing_profile_id", activeProfile.id);

      if (!active) return;

      if (error) {
        console.error("Watchlist count error:", error);
        setWatchlistCount(0);
        return;
      }

      setWatchlistCount(count ?? 0);
    }

    void loadWatchlistCount();

    return () => {
      active = false;
    };
  }, [activeProfile, profileLoading, router]);

  async function handleSignOut() {
    setSigningOut(true);

    const { error } = await supabase.auth.signOut();

    if (error) {
      alert(error.message);
      setSigningOut(false);
      return;
    }

    router.replace("/login");
    router.refresh();
  }

  if (loading || profileLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#08090d] text-white">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-white/10 border-t-[#d6aa55]" />
          <p className="mt-4 text-sm text-gray-400">
            Loading your dashboard...
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#08090d] px-5 py-8 text-white sm:px-10">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
          <Link href="/" className="text-2xl font-black tracking-tight">
            JOSHFLIX<span className="text-[#d6aa55]">TECH</span>
          </Link>

          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="rounded-xl border border-white/10 px-4 py-2 text-sm text-gray-300 transition hover:border-[#d6aa55] hover:text-[#e7bc70]"
            >
              Browse Movies
            </Link>

            <button
              onClick={handleSignOut}
              disabled={signingOut}
              className="rounded-xl bg-red-500/10 px-4 py-2 text-sm font-semibold text-red-300 transition hover:bg-red-500/20 disabled:opacity-50"
            >
              {signingOut ? "Signing out..." : "Sign Out"}
            </button>
          </div>
        </header>

        <section className="mt-10 overflow-hidden rounded-3xl border border-[#d6aa55]/20 bg-gradient-to-br from-[#24202a] via-[#15151d] to-[#101116] p-7 sm:p-10">
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-[#d6aa55]">
            Your Personal Space
          </p>

          <h1 className="mt-4 text-3xl font-black sm:text-5xl">
            Welcome back, {displayName}!
          </h1>

          <p className="mt-4 max-w-xl text-sm leading-7 text-gray-400 sm:text-base">
            Your entertainment journey continues here.
            Manage your account, explore your saved titles
            and continue discovering great movies and shows.
          </p>

          <Link
            href="/"
            className="mt-7 inline-flex rounded-xl bg-[#d6aa55] px-6 py-3 text-sm font-bold text-black transition hover:bg-[#e7bc70]"
          >
            Explore Joshflixtech →
          </Link>
        </section>

        <section className="mt-8 rounded-2xl border border-[#d6aa55]/20 bg-gradient-to-r from-[#171820] to-[#11131a] p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-5">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl border border-[#d6aa55]/30 bg-[#d6aa55]/10 text-2xl">
                {activeProfile?.avatar_url ? (
                  <img
                    src={activeProfile.avatar_url}
                    alt={activeProfile.display_name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  "👤"
                )}
              </div>

              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#d6aa55]">
                  Active Viewing Profile
                </p>

                <h2 className="mt-1 text-xl font-black">
                  {activeProfile?.display_name || "No profile selected"}
                </h2>

                {activeProfile?.is_kids && (
                  <p className="mt-1 text-xs font-semibold text-green-400">
                    Kids profile
                  </p>
                )}
              </div>
            </div>

            <Link
              href="/profiles"
              className="rounded-xl border border-[#d6aa55]/40 px-5 py-3 text-sm font-bold text-[#e7bc70] transition hover:bg-[#d6aa55]/10"
            >
              Switch Profile →
            </Link>
          </div>

          <p className="mt-5 text-sm leading-6 text-gray-400">
            Your watchlist, viewing history and playback progress are kept
            separate for each viewing profile.
          </p>

          <Link
            href="/profiles/manage"
            className="mt-4 inline-flex text-sm font-bold text-gray-300 transition hover:text-[#e7bc70]"
          >
            Manage Viewing Profiles →
          </Link>
        </section>

        <section className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <Link
            href="/profile"
            className="group rounded-2xl border border-white/10 bg-white/[0.03] p-6 transition hover:-translate-y-1 hover:border-[#d6aa55]/60"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#d6aa55]/10 text-2xl">
              👤
            </div>

            <h2 className="mt-5 text-xl font-bold transition group-hover:text-[#e7bc70]">
              My Profile
            </h2>

            <p className="mt-2 text-sm leading-6 text-gray-400">
              Update your display name and manage your personal information.
            </p>

            <p className="mt-5 text-sm font-bold text-[#d6aa55]">
              Manage Profile →
            </p>
          </Link>

          <Link
            href="/watchlist"
            className="group rounded-2xl border border-white/10 bg-white/[0.03] p-6 transition hover:-translate-y-1 hover:border-[#d6aa55]/60"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#d6aa55]/10 text-2xl">
              🎬
            </div>

            <h2 className="mt-5 text-xl font-bold transition group-hover:text-[#e7bc70]">
              My Watchlist
            </h2>

            <p className="mt-2 text-sm leading-6 text-gray-400">
              Find the movies and TV shows saved to your active viewing profile.
            </p>

            <p className="mt-5 text-sm font-bold text-[#d6aa55]">
              {watchlistCount} Saved{" "}
              {watchlistCount === 1 ? "Title" : "Titles"} →
            </p>
          </Link>

          <Link
            href="/history"
            className="group rounded-2xl border border-white/10 bg-white/[0.03] p-6 transition hover:-translate-y-1 hover:border-[#d6aa55]/60"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#d6aa55]/10 text-2xl">
              📺
            </div>

            <h2 className="mt-5 text-xl font-bold transition group-hover:text-[#e7bc70]">
              Viewing History
            </h2>

            <p className="mt-2 text-sm leading-6 text-gray-400">
              Review watched episodes and continue where you stopped.
            </p>

            <p className="mt-5 text-sm font-bold text-[#d6aa55]">
              View History →
            </p>
          </Link>

          <Link
            href="/"
            className="group rounded-2xl border border-white/10 bg-white/[0.03] p-6 transition hover:-translate-y-1 hover:border-[#d6aa55]/60"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#d6aa55]/10 text-2xl">
              ▶️
            </div>

            <h2 className="mt-5 text-xl font-bold transition group-hover:text-[#e7bc70]">
              Continue Watching
            </h2>

            <p className="mt-2 text-sm leading-6 text-gray-400">
              Return to Joshflixtech and pick up your entertainment journey.
            </p>

            <p className="mt-5 text-sm font-bold text-[#d6aa55]">
              Start Watching →
            </p>
          </Link>
        </section>

        <section className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
          <h2 className="text-xl font-bold">Account Information</h2>

          <p className="mt-2 text-sm text-gray-500">
            These details belong to your main Joshflixtech account, not an
            individual viewing profile.
          </p>

          <div className="mt-5 space-y-4">
            <div>
              <p className="text-xs uppercase tracking-wider text-gray-500">
                Display Name
              </p>
              <p className="mt-1 font-semibold">{displayName}</p>
            </div>

            <div>
              <p className="text-xs uppercase tracking-wider text-gray-500">
                Email Address
              </p>
              <p className="mt-1 break-all font-semibold">{email}</p>
            </div>
          </div>

          <Link
            href="/profile"
            className="mt-6 inline-flex rounded-xl border border-[#d6aa55]/40 px-5 py-3 text-sm font-bold text-[#e7bc70] transition hover:bg-[#d6aa55]/10"
          >
            Account Settings
          </Link>
        </section>

        <footer className="mt-16 border-t border-white/10 py-8 text-center text-xs text-gray-600">
          JOSHFLIXTECH · Your entertainment, your world.
        </footer>
      </div>
    </main>
  );
}
