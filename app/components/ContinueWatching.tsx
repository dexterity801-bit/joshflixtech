
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useViewingProfile } from "./ViewingProfileProvider";

type WatchItem = {
  id: string;
  title: string;
  episode_number: number;
  season_number: number;
  show_title: string;
  image: string | null;
  current_time: number;
  duration: number;
};

type SavedProgress = {
  id: string;
  time: number;
  duration: number;
  completed: boolean;
};

function formatTime(seconds: number) {
  const safe = Math.max(0, Math.floor(seconds || 0));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const remainingSeconds = safe % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
  }

  return `${minutes}:${String(remainingSeconds).padStart(2, "0")}`;
}

export default function ContinueWatching() {
  const { activeProfile, loading: profileLoading } = useViewingProfile();

  const [items, setItems] = useState<WatchItem[]>([]);
  const [loading, setLoading] = useState(true);

  const profileId = activeProfile?.id ?? null;
  const profileUserId = activeProfile?.user_id ?? null;

  const loadContinueWatching = useCallback(async () => {
    if (!profileId || !profileUserId) {
      setItems([]);
      setLoading(false);
      return;
    }

    setLoading(true);

    try {
      const progressMap = new Map<string, SavedProgress>();

      // Local progress is isolated by account AND viewing profile.
      const prefix = `joshflixtech-progress-${profileUserId}-${profileId}-`;

      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);

        if (!key?.startsWith(prefix)) continue;

        const id = key.slice(prefix.length);
        const time = Number(localStorage.getItem(key));

        if (id && Number.isFinite(time) && time > 0) {
          progressMap.set(id, {
            id,
            time,
            duration: 0,
            completed: false,
          });
        }
      }

      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError) throw authError;

      // Never load progress belonging to another account.
      if (!authData.user || authData.user.id !== profileUserId) {
        setItems([]);
        return;
      }

      const { data: cloudRows, error: cloudError } = await supabase
        .from("watch_progress")
        .select(
          "episode_id, current_time_seconds, duration_seconds, is_completed, updated_at"
        )
        .eq("user_id", profileUserId)
        .eq("viewing_profile_id", profileId)
        .order("updated_at", { ascending: false });

      if (cloudError) throw cloudError;

      for (const row of cloudRows ?? []) {
        const id = String(row.episode_id);

        if (row.is_completed) {
          progressMap.delete(id);
          localStorage.removeItem(`${prefix}${id}`);
        } else {
          progressMap.set(id, {
            id,
            time: Number(row.current_time_seconds || 0),
            duration: Number(row.duration_seconds || 0),
            completed: false,
          });

          if (Number(row.current_time_seconds) > 0) {
            localStorage.setItem(
              `${prefix}${id}`,
              String(row.current_time_seconds)
            );
          }
        }
      }

      const saved = [...progressMap.values()].filter(
        (item) => item.time > 0 && !item.completed
      );

      if (saved.length === 0) {
        setItems([]);
        return;
      }

      const episodeIds = saved.map((item) => item.id);

      const { data: episodeData, error: episodeError } = await supabase
        .from("episodes")
        .select(
          "id, season_id, episode_number, title, duration_minutes, still_url"
        )
        .eq("status", "published")
        .in("id", episodeIds);

      if (episodeError) throw episodeError;

      const episodeRows = episodeData ?? [];

      if (episodeRows.length === 0) {
        setItems([]);
        return;
      }

      const seasonIds = [
        ...new Set(episodeRows.map((episode) => episode.season_id)),
      ];

      const { data: seasonData, error: seasonError } = await supabase
        .from("seasons")
        .select("id, tv_show_id, season_number")
        .eq("status", "published")
        .in("id", seasonIds);

      if (seasonError) throw seasonError;

      const seasonRows = seasonData ?? [];

      const showIds = [
        ...new Set(seasonRows.map((season) => season.tv_show_id)),
      ];

      const { data: showData, error: showError } = await supabase
        .from("catalogue")
        .select("id, title, poster_url, backdrop_url")
        .eq("status", "published")
        .in("id", showIds);

      if (showError) throw showError;

      const showRows = showData ?? [];

      const results: WatchItem[] = episodeRows
        .map((episode) => {
          const season = seasonRows.find(
            (item) => item.id === episode.season_id
          );

          if (!season) return null;

          const show = showRows.find(
            (item) => item.id === season.tv_show_id
          );

          if (!show) return null;

          const progress = progressMap.get(episode.id);

          if (!progress) return null;

          const estimatedDuration =
            Number(episode.duration_minutes || 0) * 60;

          const duration =
            progress.duration > 0
              ? progress.duration
              : estimatedDuration;

          const currentTime =
            duration > 0
              ? Math.min(progress.time, duration)
              : progress.time;

          if (duration > 0 && currentTime / duration >= 0.95) {
            localStorage.removeItem(`${prefix}${episode.id}`);
            return null;
          }

          return {
            id: episode.id,
            title: episode.title,
            episode_number: episode.episode_number,
            season_number: season.season_number,
            show_title: show.title,
            image:
              episode.still_url ||
              show.backdrop_url ||
              show.poster_url ||
              null,
            current_time: currentTime,
            duration,
          };
        })
        .filter((item): item is WatchItem => item !== null)
        .sort((a, b) => b.current_time - a.current_time);

      setItems(results);
    } catch (error) {
      console.error("Continue Watching error:", error);
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [profileId, profileUserId]);

  useEffect(() => {
    if (profileLoading) return;

    void loadContinueWatching();

    const refresh = () => {
      void loadContinueWatching();
    };

    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        refresh();
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);

    const { data: authListener } = supabase.auth.onAuthStateChange(() => {
      refresh();
    });

    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
      document.removeEventListener("visibilitychange", handleVisibility);
      authListener.subscription.unsubscribe();
    };
  }, [loadContinueWatching, profileLoading]);

  if (loading || profileLoading || items.length === 0) return null;

  return (
    <section className="mx-auto max-w-7xl px-5 py-12">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-[#d6aa55]">
            Pick up where you left off
          </p>

          <h2 className="mt-2 text-3xl font-black text-white sm:text-4xl">
            Continue Watching
          </h2>

          <p className="mt-2 text-sm text-gray-400">
            Your entertainment is right where you left it.
          </p>
        </div>

        <span className="rounded-full border border-[#d6aa55]/30 bg-[#d6aa55]/10 px-4 py-2 text-xs font-bold text-[#e7bc70]">
          {items.length} {items.length === 1 ? "episode" : "episodes"}
        </span>
      </div>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => {
          const percentage =
            item.duration > 0
              ? Math.min(
                  100,
                  Math.max(0, (item.current_time / item.duration) * 100)
                )
              : 0;

          const remaining =
            item.duration > 0
              ? Math.max(0, item.duration - item.current_time)
              : 0;

          return (
            <article
              key={item.id}
              className="group overflow-hidden rounded-2xl border border-white/10 bg-[#11131a] transition duration-300 hover:-translate-y-1 hover:border-[#d6aa55]/60 hover:shadow-xl hover:shadow-[#d6aa55]/5"
            >
              <div className="relative h-48 overflow-hidden bg-[#20232c]">
                {item.image ? (
                  <img
                    src={item.image}
                    alt={item.show_title}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-5xl text-[#d6aa55]">
                    ▶
                  </div>
                )}

                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-transparent" />

                <span className="absolute bottom-5 left-4 rounded-full border border-[#d6aa55]/40 bg-black/80 px-3 py-2 text-xs font-bold text-[#e7bc70]">
                  Season {item.season_number}
                  <span className="mx-2 text-white/50">·</span>
                  Episode {item.episode_number}
                </span>

                <span className="absolute right-4 top-4 rounded-full border border-white/10 bg-black/80 px-3 py-2 text-xs font-bold text-white">
                  {percentage.toFixed(0)}% watched
                </span>

                <div className="absolute bottom-0 left-0 h-1.5 w-full bg-white/20">
                  <div
                    className="h-full bg-[#d6aa55] transition-all duration-500"
                    style={{ width: `${percentage}%` }}
                  />
                </div>
              </div>

              <div className="p-5">
                <h3 className="text-lg font-black text-white">
                  {item.show_title}
                </h3>

                <p className="mt-1 text-sm text-gray-400">
                  {item.title}
                </p>

                <div className="mt-5 grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                      Resume position
                    </p>
                    <p className="mt-1 text-sm font-bold text-white">
                      {formatTime(item.current_time)}
                    </p>
                  </div>

                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                      Time remaining
                    </p>
                    <p className="mt-1 text-sm font-bold text-[#e7bc70]">
                      {remaining > 0 ? formatTime(remaining) : "Unavailable"}
                    </p>
                  </div>
                </div>

                <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-[#d6aa55]"
                    style={{ width: `${percentage}%` }}
                  />
                </div>

                <Link
                  href={`/watch/${item.id}`}
                  className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-[#d6aa55] px-5 py-3.5 text-sm font-black text-black transition hover:bg-[#edc77d]"
                >
                  <span>▶</span>
                  Resume Watching
                </Link>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
