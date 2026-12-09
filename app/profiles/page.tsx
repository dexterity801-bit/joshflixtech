
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useViewingProfile } from "../components/ViewingProfileProvider";

export default function ProfilesPage() {
  const router = useRouter();

  const {
    profiles,
    activeProfile,
    loading,
    error,
    selectProfile,
    refreshProfiles,
  } = useViewingProfile();

  const [checkingAuth, setCheckingAuth] = useState(true);
  const [selectingId, setSelectingId] = useState("");
  const [pageError, setPageError] = useState("");

  useEffect(() => {
    let mounted = true;

    async function checkUser() {
      const { data, error: authError } = await supabase.auth.getUser();

      if (!mounted) return;

      if (authError || !data.user) {
        router.replace("/login");
        return;
      }

      setCheckingAuth(false);
    }

    void checkUser();

    return () => {
      mounted = false;
    };
  }, [router]);

  async function handleSelect(profileId: string) {
    setSelectingId(profileId);
    setPageError("");

    selectProfile(profileId);

    router.replace("/");
    router.refresh();
  }

  async function handleRetry() {
    setPageError("");
    await refreshProfiles();
  }

  if (checkingAuth || loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#08090d] text-white">
        <div className="text-center">
          <div className="mx-auto mb-5 h-10 w-10 animate-spin rounded-full border-2 border-white/10 border-t-[#d6aa55]" />
          <p className="text-sm font-medium text-gray-400">
            Preparing your viewing profiles...
          </p>
        </div>
      </main>
    );
  }

  if (error || pageError) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#08090d] px-5 text-white">
        <div className="w-full max-w-md rounded-3xl border border-red-500/20 bg-white/[0.04] p-8 text-center">
          <h1 className="text-xl font-bold">Profiles unavailable</h1>
          <p className="mt-3 text-sm leading-6 text-gray-400">
            {pageError || error}
          </p>
          <button
            onClick={handleRetry}
            className="mt-6 rounded-xl bg-[#d6aa55] px-6 py-3 font-bold text-black transition hover:bg-[#edc77d]"
          >
            Try Again
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#08090d] px-5 py-16 text-white">
      <div className="pointer-events-none absolute left-1/2 top-0 h-[500px] w-[800px] -translate-x-1/2 rounded-full bg-[#d6aa55]/[0.06] blur-[140px]" />

      <div className="relative z-10 w-full max-w-5xl">
        <Link
          href="/"
          className="mb-16 block text-center text-2xl font-black tracking-tight"
        >
          JOSHFLIX<span className="text-[#d6aa55]">TECH</span>
        </Link>

        <div className="mb-12 text-center">
          <p className="mb-4 text-xs font-bold uppercase tracking-[0.35em] text-[#d6aa55]">
            One account. Your own experience.
          </p>

          <h1 className="text-3xl font-black tracking-tight sm:text-5xl">
            Who&apos;s watching?
          </h1>

          <p className="mx-auto mt-4 max-w-lg text-sm leading-7 text-gray-400 sm:text-base">
            Choose your viewing profile to continue enjoying your movies,
            series and personalised watch history.
          </p>
        </div>

        <div className="mx-auto flex max-w-4xl flex-wrap justify-center gap-6 sm:gap-9">
          {profiles.map((profile) => {
            const isActive = activeProfile?.id === profile.id;

            return (
              <button
                key={profile.id}
                type="button"
                onClick={() => handleSelect(profile.id)}
                disabled={!!selectingId}
                className="group flex w-32 flex-col items-center text-center transition disabled:opacity-60 sm:w-40"
              >
                <div
                  className={`relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-2xl border-2 bg-[#171820] shadow-xl transition duration-300 group-hover:-translate-y-2 group-hover:shadow-[0_15px_45px_rgba(214,170,85,0.13)] ${
                    isActive
                      ? "border-[#d6aa55]"
                      : "border-white/10 group-hover:border-[#d6aa55]/70"
                  }`}
                >
                  {profile.avatar_url ? (
                    <img
                      src={profile.avatar_url}
                      alt={`${profile.display_name} avatar`}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="text-5xl font-black text-[#d6aa55] sm:text-6xl">
                      {profile.display_name.charAt(0).toUpperCase()}
                    </span>
                  )}

                  {profile.is_kids && (
                    <span className="absolute bottom-2 rounded-full border border-white/10 bg-black/70 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider text-white">
                      Kids
                    </span>
                  )}

                  {selectingId === profile.id && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/70">
                      <div className="h-7 w-7 animate-spin rounded-full border-2 border-white/20 border-t-[#d6aa55]" />
                    </div>
                  )}
                </div>

                <span className="mt-4 max-w-full truncate text-sm font-bold text-gray-300 transition group-hover:text-white sm:text-base">
                  {profile.display_name}
                </span>

                <span className="mt-1 text-[10px] font-medium uppercase tracking-wider text-gray-600">
                  {profile.is_default ? "Main profile" : "Viewing profile"}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-14 flex flex-col items-center gap-5">
          <Link
            href="/profiles/manage"
            className="rounded-xl border border-white/15 px-8 py-3.5 text-xs font-bold uppercase tracking-[0.18em] text-gray-300 transition hover:border-[#d6aa55] hover:text-[#d6aa55]"
          >
            Manage Profiles
          </Link>

          <p className="text-xs text-gray-600">
            {profiles.length} of 5 viewing profiles
          </p>

          <button
            onClick={async () => {
              const { error: signOutError } = await supabase.auth.signOut();

              if (signOutError) {
                setPageError(signOutError.message);
                return;
              }

              router.replace("/login");
              router.refresh();
            }}
            className="text-xs text-gray-600 transition hover:text-red-400"
          >
            Sign out
          </button>
        </div>

        <p className="mt-16 text-center text-[10px] tracking-widest text-gray-700">
          JOSHFLIXTECH · YOUR ENTERTAINMENT, YOUR WAY.
        </p>
      </div>
    </main>
  );
}
