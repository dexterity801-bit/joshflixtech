
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type Profile = {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
};

export default function ProfilePage() {
  const router = useRouter();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      setLoading(true);
      setError("");

      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (!active) return;

      if (authError || !authData.user) {
        router.replace("/login");
        return;
      }

      const user = authData.user;
      setEmail(user.email ?? "");

      const fallbackName =
        user.user_metadata?.display_name ||
        user.email?.split("@")[0] ||
        "Joshflixtech User";

      const { data, error: profileError } = await supabase
        .from("profiles")
        .upsert(
          {
            id: user.id,
            display_name: fallbackName,
          },
          {
            onConflict: "id",
            ignoreDuplicates: true,
          }
        )
        .select("id, display_name, avatar_url")
        .maybeSingle();

      if (!active) return;

      if (profileError) {
        setError(profileError.message);
        setLoading(false);
        return;
      }

      let currentProfile = data;

      // If the profile already existed, fetch it without overwriting it.
      if (!currentProfile) {
        const { data: existingProfile, error: fetchError } =
          await supabase
            .from("profiles")
            .select("id, display_name, avatar_url")
            .eq("id", user.id)
            .maybeSingle();

        if (!active) return;

        if (fetchError) {
          setError(fetchError.message);
          setLoading(false);
          return;
        }

        currentProfile = existingProfile;
      }

      if (!currentProfile) {
        setError("Your profile could not be loaded. Please refresh the page.");
        setLoading(false);
        return;
      }

      setProfile(currentProfile);
      setDisplayName(currentProfile.display_name ?? "");
      setLoading(false);
    }

    loadProfile();

    return () => {
      active = false;
    };
  }, [router]);

  async function saveProfile() {
    if (!profile) return;

    const name = displayName.trim();

    if (!name) {
      setError("Please enter your display name.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    const { data, error: updateError } = await supabase
      .from("profiles")
      .update({
        display_name: name,
        updated_at: new Date().toISOString(),
      })
      .eq("id", profile.id)
      .select("id, display_name, avatar_url")
      .single();

    setSaving(false);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setProfile(data);
    setDisplayName(data.display_name ?? "");
    setMessage("Your profile has been updated successfully.");
  }

  async function handleSignOut() {
    setError("");

    const { error: signOutError } = await supabase.auth.signOut();

    if (signOutError) {
      setError(signOutError.message);
      return;
    }

    router.replace("/login");
    router.refresh();
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#08090d] text-white">
        <p className="text-[#d6aa55]">Loading your profile...</p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#08090d] px-5 py-12 text-white">
      <div className="mx-auto max-w-3xl">

        <Link
          href="/"
          className="mb-10 inline-block text-2xl font-black tracking-tight"
        >
          JOSHFLIX<span className="text-[#d6aa55]">TECH</span>
        </Link>

        <section className="rounded-3xl border border-white/10 bg-white/[0.04] p-7 shadow-2xl sm:p-10">

          <div className="mb-8 text-center">
            <div className="mx-auto flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-2 border-[#d6aa55] bg-[#171820] text-4xl font-black text-[#d6aa55]">
              {profile?.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt="Profile avatar"
                  className="h-full w-full object-cover"
                />
              ) : (
                (displayName.charAt(0) || "J").toUpperCase()
              )}
            </div>

            <p className="mt-5 text-xs font-bold uppercase tracking-[0.3em] text-[#d6aa55]">
              Your Account
            </p>

            <h1 className="mt-2 text-3xl font-black">
              My Profile
            </h1>

            <p className="mt-3 text-sm text-gray-400">
              Manage your Joshflixtech account.
            </p>
          </div>

          <div className="space-y-6">

            <div>
              <label className="mb-2 block text-sm font-semibold text-gray-300">
                Display Name
              </label>

              <input
                type="text"
                maxLength={60}
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                placeholder="Enter your name"
                className="w-full rounded-xl border border-white/15 bg-black/30 px-4 py-3.5 text-white outline-none transition focus:border-[#d6aa55]"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-gray-300">
                Email Address
              </label>

              <input
                type="email"
                value={email}
                readOnly
                className="w-full cursor-not-allowed rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3.5 text-gray-400 outline-none"
              />
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300"
              >
                {error}
              </p>
            )}

            {message && (
              <p
                role="status"
                className="rounded-xl border border-green-500/30 bg-green-500/10 px-4 py-3 text-sm text-green-300"
              >
                {message}
              </p>
            )}

            <button
              onClick={saveProfile}
              disabled={saving || !profile}
              className="w-full rounded-xl bg-[#d6aa55] px-5 py-3.5 font-bold text-black transition hover:bg-[#edc77d] disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Profile"}
            </button>

          </div>

          <div className="mt-10 border-t border-white/10 pt-7">

            <Link
              href="/"
              className="block rounded-xl border border-white/10 px-5 py-3 text-center text-sm font-semibold text-gray-300 transition hover:bg-white/5 hover:text-white"
            >
              Back to Homepage
            </Link>

            <button
              onClick={handleSignOut}
              className="mt-4 w-full rounded-xl border border-red-500/30 px-5 py-3 text-sm font-bold text-red-400 transition hover:bg-red-500/10"
            >
              Sign Out
            </button>

          </div>
        </section>

        <p className="mt-7 text-center text-xs text-gray-600">
          JOSHFLIXTECH · Your entertainment, your way.
        </p>

      </div>
    </main>
  );
}
