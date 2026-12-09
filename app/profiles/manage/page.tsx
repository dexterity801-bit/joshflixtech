"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  useViewingProfile,
  type ViewingProfile,
} from "@/app/components/ViewingProfileProvider";

const IMAGE_BUCKET = "joshflixtech-images";
const MAX_PROFILES = 5;
const MAX_AVATAR_SIZE = 5 * 1024 * 1024;

export default function ManageProfilesPage() {
  const router = useRouter();
  const { profiles, activeProfile, loading, error, refreshProfiles, selectProfile } =
    useViewingProfile();

  const [userId, setUserId] = useState("");
  const [pageLoading, setPageLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingProfile, setEditingProfile] = useState<ViewingProfile | null>(null);
  const [name, setName] = useState("");
  const [isKids, setIsKids] = useState(false);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState("");
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [deletingId, setDeletingId] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let mounted = true;

    async function checkUser() {
      const { data, error: authError } = await supabase.auth.getUser();

      if (!mounted) return;

      if (authError || !data.user) {
        router.replace("/login");
        return;
      }

      setUserId(data.user.id);
      setPageLoading(false);
    }

    checkUser();

    return () => {
      mounted = false;
    };
  }, [router]);

  function resetForm() {
    setEditingProfile(null);
    setName("");
    setIsKids(false);
    setAvatarFile(null);
    setAvatarPreview("");
    setMessage("");
    setErrorMessage("");

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function startCreate() {
    resetForm();
    setEditingProfile(null);
    setMessage("");
    setErrorMessage("");
  }

  function startEdit(profile: ViewingProfile) {
    setEditingProfile(profile);
    setName(profile.display_name);
    setIsKids(profile.is_kids);
    setAvatarFile(null);
    setAvatarPreview(profile.avatar_url ?? "");
    setMessage("");
    setErrorMessage("");

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleAvatarChange(file?: File) {
    if (!file) return;

    setErrorMessage("");
    setMessage("");

    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

    if (!allowedTypes.includes(file.type)) {
      setErrorMessage("Please choose a JPG, PNG or WEBP image.");
      return;
    }

    if (file.size > MAX_AVATAR_SIZE) {
      setErrorMessage("Your avatar must be 5MB or smaller.");
      return;
    }

    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  }

  async function uploadAvatar(profileId: string): Promise<string | null> {
    if (!avatarFile || !userId) return editingProfile?.avatar_url ?? null;

    const extension = avatarFile.type === "image/jpeg"
      ? "jpg"
      : avatarFile.type === "image/png"
        ? "png"
        : "webp";

    const filePath = `profile-avatars/${userId}/${profileId}-${Date.now()}.${extension}`;

    const { error: uploadError } = await supabase.storage
      .from(IMAGE_BUCKET)
      .upload(filePath, avatarFile, {
        cacheControl: "3600",
        upsert: false,
        contentType: avatarFile.type,
      });

    if (uploadError) throw uploadError;

    const { data } = supabase.storage
      .from(IMAGE_BUCKET)
      .getPublicUrl(filePath);

    return data.publicUrl;
  }

  async function removePreviousAvatar(previousUrl: string | null, nextUrl: string | null) {
    if (!previousUrl || previousUrl === nextUrl || !userId) return;

    const marker = `/${IMAGE_BUCKET}/`;
    const markerIndex = previousUrl.indexOf(marker);

    if (markerIndex === -1) return;

    const oldPath = decodeURIComponent(
      previousUrl.slice(markerIndex + marker.length).split("?")[0]
    );

    if (!oldPath.startsWith(`profile-avatars/${userId}/`)) return;

    await supabase.storage.from(IMAGE_BUCKET).remove([oldPath]);
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const cleanName = name.trim();

    if (!cleanName) {
      setErrorMessage("Please enter a profile name.");
      return;
    }

    if (!userId) {
      setErrorMessage("Your account session could not be verified.");
      return;
    }

    if (!editingProfile && profiles.length >= MAX_PROFILES) {
      setErrorMessage("You have reached the five-profile limit.");
      return;
    }

    setSaving(true);
    setMessage("");
    setErrorMessage("");

    try {
      let profileId = editingProfile?.id;

      if (!editingProfile) {
        const { data, error: insertError } = await supabase
          .from("viewing_profiles")
          .insert({
            user_id: userId,
            display_name: cleanName,
            is_kids: isKids,
            is_default: false,
          })
          .select()
          .single();

        if (insertError) throw insertError;
        profileId = data.id;
      }

      if (!profileId) {
        throw new Error("Could not identify the profile.");
      }

      const previousAvatar = editingProfile?.avatar_url ?? null;
      const nextAvatar = await uploadAvatar(profileId);

      const { error: updateError } = await supabase
        .from("viewing_profiles")
        .update({
          display_name: cleanName,
          is_kids: isKids,
          avatar_url: nextAvatar,
          updated_at: new Date().toISOString(),
        })
        .eq("id", profileId)
        .eq("user_id", userId);

      if (updateError) throw updateError;

      await removePreviousAvatar(previousAvatar, nextAvatar);
      await refreshProfiles();

      setMessage(editingProfile ? "Profile updated successfully." : "Profile created successfully.");
      setEditingProfile(null);
      setName("");
      setIsKids(false);
      setAvatarFile(null);
      setAvatarPreview("");

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    } catch (err) {
      const error = err as { message?: string };
      setErrorMessage(error.message || "Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(profile: ViewingProfile) {
    if (profile.is_default) {
      setErrorMessage("Your default profile cannot be deleted.");
      return;
    }

    if (profiles.length <= 1) {
      setErrorMessage("You must keep at least one viewing profile.");
      return;
    }

    const confirmed = window.confirm(
      `Delete "${profile.display_name}"? Its watchlist and viewing history will also be deleted. This cannot be undone.`
    );

    if (!confirmed) return;

    setDeletingId(profile.id);
    setErrorMessage("");
    setMessage("");

    try {
      const defaultProfile = profiles.find((item) => item.is_default);

      if (activeProfile?.id === profile.id && defaultProfile) {
        await selectProfile(defaultProfile.id);
      }

      const { error: deleteError } = await supabase
        .from("viewing_profiles")
        .delete()
        .eq("id", profile.id)
        .eq("user_id", userId)
        .eq("is_default", false);

      if (deleteError) throw deleteError;

      await refreshProfiles();
      setMessage(`${profile.display_name} was deleted.`);
      
      if (editingProfile?.id === profile.id) {
        resetForm();
      }
    } catch (err) {
      const error = err as { message?: string };
      setErrorMessage(error.message || "Could not delete this profile.");
    } finally {
      setDeletingId("");
    }
  }

  if (pageLoading || loading) {
    return (
      <main className="min-h-screen bg-[#08090d] text-white flex items-center justify-center">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-2 border-[#d6aa55] border-t-transparent" />
          <p className="mt-4 text-sm text-white/50">Loading your profiles...</p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#08090d] px-5 py-10 text-white sm:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="mb-10 flex flex-wrap items-center justify-between gap-4">
          <Link href="/" className="text-xl font-black tracking-tight">
            JOSHFLIX<span className="text-[#d6aa55]">TECH</span>
          </Link>

          <Link
            href="/profiles"
            className="rounded-full border border-white/10 px-5 py-2.5 text-sm text-white/70 transition hover:border-[#d6aa55]/50 hover:text-white"
          >
            Back to profiles
          </Link>
        </header>

        <section className="mb-9">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.3em] text-[#d6aa55]">
            Personalise your experience
          </p>
          <h1 className="text-3xl font-black tracking-tight sm:text-5xl">
            Manage Profiles
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-7 text-white/50 sm:text-base">
            Create a separate entertainment space for everyone using your account.
            Each profile has its own watchlist and viewing history.
          </p>

          <div className="mt-6 flex items-center gap-3">
            <div className="h-1.5 w-40 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-[#d6aa55]"
                style={{ width: `${(profiles.length / MAX_PROFILES) * 100}%` }}
              />
            </div>
            <span className="text-xs text-white/50">
              {profiles.length} of {MAX_PROFILES} profiles used
            </span>
          </div>
        </section>

        {(error || errorMessage) && (
          <div className="mb-5 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {errorMessage || error}
          </div>
        )}

        {message && (
          <div className="mb-5 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
            {message}
          </div>
        )}

        <div className="grid gap-8 lg:grid-cols-[0.85fr_1.15fr]">
          <section className="h-fit rounded-3xl border border-white/10 bg-[#101116] p-6 sm:p-8">
            <div className="mb-6">
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#d6aa55]">
                {editingProfile ? "Edit profile" : "New profile"}
              </p>
              <h2 className="mt-2 text-2xl font-bold">
                {editingProfile ? "Update details" : "Create a profile"}
              </h2>
            </div>

            <form onSubmit={handleSave} className="space-y-6">
              <div className="flex items-center gap-5">
                <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[#d6aa55]/30 bg-[#1d1c19] text-3xl font-bold text-[#d6aa55]">
                  {avatarPreview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={avatarPreview}
                      alt="Profile avatar preview"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    (name.trim()[0] || "?").toUpperCase()
                  )}
                </div>

                <div>
                  <p className="font-semibold">Profile picture</p>
                  <p className="mt-1 text-xs leading-5 text-white/40">
                    JPG, PNG or WEBP. Maximum 5MB.
                  </p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-3 text-sm font-semibold text-[#e7bc70] hover:text-white"
                  >
                    Choose image
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(event) => handleAvatarChange(event.target.files?.[0])}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="profileName" className="mb-2 block text-sm font-medium text-white/70">
                  Profile name
                </label>
                <input
                  id="profileName"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={40}
                  placeholder="Enter a profile name"
                  className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3.5 text-sm text-white outline-none transition placeholder:text-white/25 focus:border-[#d6aa55]/60"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-black/20 p-4">
                <input
                  type="checkbox"
                  checked={isKids}
                  onChange={(event) => setIsKids(event.target.checked)}
                  className="h-4 w-4 accent-[#d6aa55]"
                />
                <span>
                  <span className="block text-sm font-semibold">Kids profile</span>
                  <span className="mt-1 block text-xs text-white/40">
                    Mark this profile as intended for children.
                  </span>
                </span>
              </label>

              <div className="flex flex-wrap gap-3">
                <button
                  type="submit"
                  disabled={saving || !name.trim()}
                  className="rounded-xl bg-[#d6aa55] px-6 py-3.5 text-sm font-bold text-black transition hover:bg-[#e7bc70] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? "Saving..." : editingProfile ? "Save changes" : "Create profile"}
                </button>

                {editingProfile && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="rounded-xl border border-white/10 px-5 py-3.5 text-sm text-white/70 transition hover:bg-white/5"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </section>

          <section>
            <div className="mb-5 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold">Your profiles</h2>
                <p className="mt-1 text-xs text-white/40">
                  Select a profile to edit or manage it.
                </p>
              </div>

              <button
                type="button"
                onClick={startCreate}
                disabled={profiles.length >= MAX_PROFILES}
                className="rounded-full border border-[#d6aa55]/40 px-4 py-2.5 text-xs font-bold text-[#e7bc70] transition hover:bg-[#d6aa55]/10 disabled:cursor-not-allowed disabled:opacity-40"
              >
                + Add profile
              </button>
            </div>

            <div className="space-y-3">
              {profiles.map((profile) => (
                <article
                  key={profile.id}
                  className={`flex flex-wrap items-center gap-4 rounded-2xl border p-4 transition sm:p-5 ${
                    activeProfile?.id === profile.id
                      ? "border-[#d6aa55]/40 bg-[#d6aa55]/[0.06]"
                      : "border-white/10 bg-[#101116] hover:border-white/20"
                  }`}
                >
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#24211a] text-xl font-bold text-[#d6aa55]">
                    {profile.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={profile.avatar_url}
                        alt={profile.display_name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      profile.display_name.charAt(0).toUpperCase()
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate font-bold">{profile.display_name}</h3>
                      {profile.is_default && (
                        <span className="rounded-full bg-[#d6aa55]/15 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-[#e7bc70]">
                          Default
                        </span>
                      )}
                      {activeProfile?.id === profile.id && (
                        <span className="rounded-full bg-emerald-500/10 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-emerald-300">
                          Active
                        </span>
                      )}
                    </div>

                    <p className="mt-1 text-xs text-white/40">
                      {profile.is_kids ? "Kids profile" : "Standard profile"}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => startEdit(profile)}
                      className="rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-white/70 transition hover:border-[#d6aa55]/50 hover:text-[#e7bc70]"
                    >
                      Edit
                    </button>

                    {!profile.is_default && (
                      <button
                        type="button"
                        onClick={() => handleDelete(profile)}
                        disabled={deletingId === profile.id}
                        className="rounded-lg border border-red-500/20 px-3 py-2 text-xs font-semibold text-red-300 transition hover:bg-red-500/10 disabled:opacity-50"
                      >
                        {deletingId === profile.id ? "Deleting..." : "Delete"}
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>

            {profiles.length === 0 && (
              <div className="rounded-2xl border border-white/10 bg-[#101116] p-8 text-center text-sm text-white/50">
                No viewing profiles were found. Refresh the page and try again.
              </div>
            )}

            <p className="mt-5 text-xs leading-6 text-white/35">
              Your default profile is protected from deletion. Deleting another
              profile also deletes its associated watchlist and viewing progress.
            </p>
          </section>
        </div>

        <footer className="mt-12 border-t border-white/10 pt-6 text-xs text-white/35">
          Joshflixtech · Profile settings
        </footer>
      </div>
    </main>
  );
}