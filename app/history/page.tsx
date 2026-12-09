
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useViewingProfile } from "../components/ViewingProfileProvider";

type ProgressRow = {
  episode_id: string;
  current_time_seconds: number;
  duration_seconds: number;
  is_completed: boolean;
  updated_at: string;
};

type HistoryItem = {
  id: string;
  title: string;
  show_title: string;
  season_number: number;
  episode_number: number;
  image: string | null;
  current_time: number;
  duration: number;
  completed: boolean;
  updated_at: string;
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

function formatDate(date: string) {
  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) {
    return "Date unavailable";
  }

  return parsed.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function HistoryPage() {
  const router = useRouter();

  const {
    activeProfile,
    loading: profileLoading,
  } = useViewingProfile();

  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<"all" | "progress" | "completed">("all");

  const profileId = activeProfile?.id ?? null;
  const profileUserId = activeProfile?.user_id ?? null;

  useEffect(() => {
    if (profileLoading) return;

    if (!profileId || !profileUserId) {
      setItems([]);
      setLoading(false);
      return;
    }

    let active = true;

    async function loadHistory() {
      setLoading(true);
      setError("");
      setItems([]);

      try {
        const { data: authData, error: authError } =
          await supabase.auth.getUser();

        if (authError || !authData.user) {
          router.replace("/login");
          return;
        }

        if (authData.user.id !== profileUserId) {
          setItems([]);
          return;
        }

        const { data: progressRows, error: progressError } =
          await supabase
            .from("watch_progress")
            .select(
              "episode_id, current_time_seconds, duration_seconds, is_completed, updated_at"
            )
            .eq("user_id", profileUserId)
            .eq("viewing_profile_id", profileId)
            .order("updated_at", { ascending: false });

        if (progressError) throw progressError;

        if (!active) return;

        const progress = (progressRows ?? []) as ProgressRow[];

        if (progress.length === 0) {
          setItems([]);
          return;
        }

        const episodeIds = [
          ...new Set(progress.map((row) => row.episode_id)),
        ];

        const { data: episodes, error: episodeError } = await supabase
          .from("episodes")
          .select(
            "id, season_id, episode_number, title, duration_minutes, still_url"
          )
          .eq("status", "published")
          .in("id", episodeIds);

        if (episodeError) throw episodeError;

        if (!active) return;

        const episodeRows = episodes ?? [];

        if (episodeRows.length === 0) {
          setItems([]);
          return;
        }

        const seasonIds = [
          ...new Set(episodeRows.map((episode) => episode.season_id)),
        ];

        const { data: seasons, error: seasonError } = await supabase
          .from("seasons")
          .select("id, tv_show_id, season_number")
          .eq("status", "published")
          .in("id", seasonIds);

        if (seasonError) throw seasonError;

        if (!active) return;

        const seasonRows = seasons ?? [];

        const showIds = [
          ...new Set(seasonRows.map((season) => season.tv_show_id)),
        ];

        const { data: shows, error: showError } = await supabase
          .from("catalogue")
          .select("id, title, poster_url, backdrop_url")
          .eq("status", "published")
          .in("id", showIds);

        if (showError) throw showError;

        if (!active) return;

        const showRows = shows ?? [];

        const results: HistoryItem[] = progress
          .map((saved) => {
            const episode = episodeRows.find(
              (item) => item.id === saved.episode_id
            );

            if (!episode) return null;

            const season = seasonRows.find(
              (item) => item.id === episode.season_id
            );

            if (!season) return null;

            const show = showRows.find(
              (item) => item.id === season.tv_show_id
            );

            if (!show) return null;

            const duration =
              Number(saved.duration_seconds || 0) ||
              Number(episode.duration_minutes || 0) * 60;

            const currentTime = saved.is_completed
              ? duration || Number(saved.current_time_seconds || 0)
              : Number(saved.current_time_seconds || 0);

            return {
              id: episode.id,
              title: episode.title,
              show_title: show.title,
              season_number: season.season_number,
              episode_number: episode.episode_number,
              image:
                episode.still_url ||
                show.backdrop_url ||
                show.poster_url ||
                null,
              current_time: currentTime,
              duration,
              completed: Boolean(saved.is_completed),
              updated_at: saved.updated_at,
            };
          })
          .filter((item): item is HistoryItem => item !== null);

        if (active) setItems(results);
      } catch (err) {
        console.error("Viewing history error:", err);

        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not load your viewing history."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadHistory();

    return () => {
      active = false;
    };
  }, [router, profileId, profileUserId, profileLoading]);

  const filteredItems = items.filter((item) => {
    if (filter === "completed") return item.completed;
    if (filter === "progress") return !item.completed;
    return true;
  });

  const completedCount = items.filter((item) => item.completed).length;
  const progressCount = items.length - completedCount;

  return (
    <main className="min-h-screen bg-[#08090d] px-5 py-8 text-white sm:px-10">
      <div className="mx-auto max-w-7xl">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 text-sm font-semibold text-gray-400 transition hover:text-[#e7bc70]"
        >
          ← Back to Dashboard
        </Link>

        <header className="mb-9 mt-8">
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-[#d6aa55]">
            Your Entertainment Activity
          </p>

          <h1 className="mt-3 text-4xl font-black sm:text-5xl">
            Viewing History
          </h1>

          <p className="mt-3 text-gray-400">
            Keep track of the episodes you've watched and continue where you stopped.
          </p>

          {activeProfile && (
            <p className="mt-3 text-sm text-[#e7bc70]">
              Viewing as: {activeProfile.display_name}
            </p>
          )}

          <Link
            href="/profiles"
            className="mt-3 inline-flex text-xs font-bold text-gray-400 transition hover:text-[#e7bc70]"
          >
            Switch viewing profile →
          </Link>
        </header>

        {!loading && !error && items.length > 0 && (
          <section className="mb-8 grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
              <p className="text-xs uppercase tracking-wider text-gray-500">
                Total Episodes
              </p>
              <p className="mt-2 text-3xl font-black">{items.length}</p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
              <p className="text-xs uppercase tracking-wider text-gray-500">
                In Progress
              </p>
              <p className="mt-2 text-3xl font-black text-[#e7bc70]">
                {progressCount}
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
              <p className="text-xs uppercase tracking-wider text-gray-500">
                Completed
              </p>
              <p className="mt-2 text-3xl font-black text-green-400">
                {completedCount}
              </p>
            </div>
          </section>
        )}

        {!loading && !error && items.length > 0 && (
          <div className="mb-7 flex flex-wrap gap-3">
            <button
              onClick={() => setFilter("all")}
              className={`rounded-full px-5 py-2 text-sm font-bold transition ${
                filter === "all"
                  ? "bg-[#d6aa55] text-black"
                  : "border border-white/10 bg-white/[0.03] text-gray-400 hover:text-white"
              }`}
            >
              All ({items.length})
            </button>

            <button
              onClick={() => setFilter("progress")}
              className={`rounded-full px-5 py-2 text-sm font-bold transition ${
                filter === "progress"
                  ? "bg-[#d6aa55] text-black"
                  : "border border-white/10 bg-white/[0.03] text-gray-400 hover:text-white"
              }`}
            >
              In Progress ({progressCount})
            </button>

            <button
              onClick={() => setFilter("completed")}
              className={`rounded-full px-5 py-2 text-sm font-bold transition ${
                filter === "completed"
                  ? "bg-[#d6aa55] text-black"
                  : "border border-white/10 bg-white/[0.03] text-gray-400 hover:text-white"
              }`}
            >
              Completed ({completedCount})
            </button>
          </div>
        )}

        {loading ? (
          <div className="py-24 text-center">
            <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-white/10 border-t-[#d6aa55]" />
            <p className="mt-4 text-sm text-gray-400">
              Loading your viewing history...
            </p>
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-red-300">
            <p className="font-bold">Unable to load viewing history</p>
            <p className="mt-2 break-words text-sm">{error}</p>
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-3xl border border-white/10 bg-white/[0.03] px-6 py-20 text-center">
            <div className="text-6xl">🎥</div>

            <h2 className="mt-6 text-2xl font-bold">
              No viewing history yet
            </h2>

            <p className="mx-auto mt-3 max-w-md text-gray-400">
              Once you start watching episodes, your viewing activity will appear here.
            </p>

            <Link
              href="/"
              className="mt-7 inline-flex rounded-xl bg-[#d6aa55] px-6 py-3 font-bold text-black transition hover:bg-[#e7bc70]"
            >
              Explore Joshflixtech
            </Link>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-12 text-center">
            <p className="text-lg font-bold">
              Nothing in this category yet.
            </p>
            <p className="mt-2 text-sm text-gray-400">
              Try selecting another filter.
            </p>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredItems.map((item) => {
              const percentage = item.completed
                ? 100
                : item.duration > 0
                  ? Math.min(
                      100,
                      Math.max(
                        0,
                        (item.current_time / item.duration) * 100
                      )
                    )
                  : 0;

              return (
                <article
                  key={item.id}
                  className="overflow-hidden rounded-2xl border border-white/10 bg-[#11131a] transition hover:-translate-y-1 hover:border-[#d6aa55]/50"
                >
                  <div className="relative h-48 overflow-hidden bg-[#20232c]">
                    {item.image ? (
                      <img
                        src={item.image}
                        alt={item.show_title}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-5xl text-[#d6aa55]">
                        ▶
                      </div>
                    )}

                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" />

                    <span
                      className={`absolute right-4 top-4 rounded-full px-3 py-2 text-xs font-bold ${
                        item.completed
                          ? "bg-green-500/20 text-green-300"
                          : "bg-[#d6aa55]/20 text-[#e7bc70]"
                      }`}
                    >
                      {item.completed ? "✓ Completed" : "In Progress"}
                    </span>

                    <div className="absolute bottom-0 left-0 h-1.5 w-full bg-white/20">
                      <div
                        className={`h-full ${
                          item.completed ? "bg-green-400" : "bg-[#d6aa55]"
                        }`}
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                  </div>

                  <div className="p-5">
                    <h2 className="text-lg font-black">
                      {item.show_title}
                    </h2>

                    <p className="mt-1 text-sm text-gray-400">
                      {item.title}
                    </p>

                    <p className="mt-2 text-xs text-gray-500">
                      Season {item.season_number} · Episode {item.episode_number}
                    </p>

                    <div className="mt-4 flex items-center justify-between text-xs">
                      <span className="text-gray-400">
                        {percentage.toFixed(0)}% watched
                      </span>

                      <span className="text-gray-500">
                        {formatDate(item.updated_at)}
                      </span>
                    </div>

                    {item.duration > 0 && (
                      <p className="mt-2 text-xs text-gray-500">
                        {formatTime(item.current_time)} of{" "}
                        {formatTime(item.duration)}
                      </p>
                    )}

                    <Link
                      href={`/watch/${item.id}`}
                      className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-[#d6aa55] px-5 py-3 text-sm font-black text-black transition hover:bg-[#edc77d]"
                    >
                      ▶ {item.completed ? "Watch Again" : "Continue Watching"}
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <footer className="mt-20 border-t border-white/10 py-8 text-center text-xs text-gray-600">
          JOSHFLIXTECH · Your entertainment, your world.
        </footer>
      </div>
    </main>
  );
}
