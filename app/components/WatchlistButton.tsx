
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useViewingProfile } from "./ViewingProfileProvider";

type WatchlistButtonProps = {
  itemId: string;
};

export default function WatchlistButton({
  itemId,
}: WatchlistButtonProps) {
  const router = useRouter();
  const { activeProfile, loading: profileLoading } = useViewingProfile();

  const [userId, setUserId] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");

  // Follow the authenticated account session.
  useEffect(() => {
    let active = true;

    async function checkLogin() {
      const { data, error: authError } = await supabase.auth.getUser();

      if (!active) return;

      if (authError || !data.user) {
        setUserId(null);
        return;
      }

      setUserId(data.user.id);
    }

    void checkLogin();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setUserId(session?.user?.id ?? null);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const profileId =
    activeProfile && activeProfile.user_id === userId
      ? activeProfile.id
      : null;

  // Check whether this title belongs to the active viewing profile.
  useEffect(() => {
    let active = true;

    async function checkWatchlist() {
      if (!userId || !profileId || profileLoading) {
        setSaved(false);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");

      try {
        const { data, error: queryError } = await supabase
          .from("watchlist")
          .select("id")
          .eq("user_id", userId)
          .eq("viewing_profile_id", profileId)
          .eq("catalogue_id", itemId)
          .maybeSingle();

        if (!active) return;

        if (queryError) {
          setError(queryError.message);
          setSaved(false);
        } else {
          setSaved(Boolean(data));
        }
      } catch {
        if (active) {
          setError("Unable to check your watchlist.");
          setSaved(false);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void checkWatchlist();

    return () => {
      active = false;
    };
  }, [userId, profileId, itemId, profileLoading]);

  async function toggleWatchlist() {
    if (working) return;

    if (!userId) {
      router.push("/login");
      return;
    }

    if (profileLoading || !profileId) {
      router.push("/profiles");
      return;
    }

    setWorking(true);
    setError("");

    try {
      if (saved) {
        const { error: deleteError } = await supabase
          .from("watchlist")
          .delete()
          .eq("user_id", userId)
          .eq("viewing_profile_id", profileId)
          .eq("catalogue_id", itemId);

        if (deleteError) throw deleteError;

        setSaved(false);
      } else {
        const { error: insertError } = await supabase
          .from("watchlist")
          .insert({
            user_id: userId,
            viewing_profile_id: profileId,
            catalogue_id: itemId,
          });

        if (insertError) throw insertError;

        setSaved(true);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update your watchlist."
      );
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="relative z-20 mt-2">
      <button
        type="button"
        onClick={toggleWatchlist}
        disabled={working || loading || profileLoading}
        aria-label={saved ? "Remove from My List" : "Add to My List"}
        className={`relative z-20 w-full cursor-pointer rounded-xl border px-3 py-2 text-xs font-bold transition disabled:cursor-wait disabled:opacity-60 ${
          saved
            ? "border-[#d6aa55] bg-[#d6aa55]/15 text-[#e7bc70]"
            : "border-white/15 bg-white/[0.04] text-gray-300 hover:border-[#d6aa55] hover:text-[#e7bc70]"
        }`}
      >
        {working
          ? "Please wait..."
          : saved
            ? "✓ Added to My List"
            : "+ Add to My List"}
      </button>

      {loading && (
        <p className="mt-1 text-center text-[10px] text-gray-500">
          Checking your list...
        </p>
      )}

      {error && (
        <p className="mt-1 text-xs text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
