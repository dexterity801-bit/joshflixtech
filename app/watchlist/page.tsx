
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useViewingProfile } from "../components/ViewingProfileProvider";

type Movie = {
  id: string;
  title: string;
  description: string | null;
  content_type: "movie" | "tv_show";
  genre: string[] | null;
  release_year: number | null;
  rating: number | null;
  poster_url: string | null;
};

function withTimeout<T>(
  request: PromiseLike<T>,
  message: string
): Promise<T> {
  return Promise.race([
    Promise.resolve(request),
    new Promise<T>((_, reject) => {
      setTimeout(() => reject(new Error(message)), 15000);
    }),
  ]);
}

export default function WatchlistPage() {
  const router = useRouter();
  const { activeProfile, loading: profileLoading } = useViewingProfile();

  const [userId, setUserId] = useState<string | null>(null);
  const [movies, setMovies] = useState<Movie[]>([]);
  const [loading, setLoading] = useState(true);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  // Check the authenticated account.
  useEffect(() => {
    let active = true;

    async function checkLogin() {
      const { data, error: authError } = await supabase.auth.getUser();

      if (!active) return;

      if (authError || !data.user) {
        setUserId(null);
        router.replace("/login");
        return;
      }

      setUserId(data.user.id);
    }

    void checkLogin();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;

      const nextUserId = session?.user?.id ?? null;
      setUserId(nextUserId);

      if (!nextUserId) {
        router.replace("/login");
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [router]);

  const profileId =
    activeProfile && activeProfile.user_id === userId
      ? activeProfile.id
      : null;

  // Load only the active viewing profile's watchlist.
  const loadWatchlist = useCallback(async () => {
    if (!userId || !profileId) return;

    setLoading(true);
    setError("");

    try {
      const { data: savedItems, error: watchlistError } =
        await withTimeout(
          supabase
            .from("watchlist")
            .select("catalogue_id, created_at")
            .eq("user_id", userId)
            .eq("viewing_profile_id", profileId)
            .order("created_at", { ascending: false }),
          "Loading your saved titles timed out. Please try again."
        );

      if (watchlistError) throw watchlistError;

      if (!savedItems || savedItems.length === 0) {
        setMovies([]);
        return;
      }

      const ids = savedItems.map((item) => item.catalogue_id);

      const { data: catalogueItems, error: catalogueError } =
        await withTimeout(
          supabase
            .from("catalogue")
            .select("*")
            .in("id", ids),
          "Loading movie details timed out. Please try again."
        );

      if (catalogueError) throw catalogueError;

      const orderedMovies = ids
        .map((id) =>
          catalogueItems?.find((item) => item.id === id)
        )
        .filter((item): item is Movie => Boolean(item));

      setMovies(orderedMovies);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load your watchlist. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, [userId, profileId]);

  useEffect(() => {
    if (profileLoading || !userId || !profileId) {
      setMovies([]);
      setLoading(true);
      return;
    }

    void loadWatchlist();
  }, [profileLoading, userId, profileId, loadWatchlist]);

  // Remove a title from this viewing profile only.
  async function removeFromWatchlist(movieId: string) {
    if (removingId || !userId || !profileId) return;

    setRemovingId(movieId);
    setError("");

    try {
      const { error: deleteError } = await withTimeout(
        supabase
          .from("watchlist")
          .delete()
          .eq("user_id", userId)
          .eq("viewing_profile_id", profileId)
          .eq("catalogue_id", movieId),
        "Removing this title timed out. Please try again."
      );

      if (deleteError) throw deleteError;

      setMovies((current) =>
        current.filter((movie) => movie.id !== movieId)
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to remove this title. Please try again."
      );
    } finally {
      setRemovingId(null);
    }
  }

  if (profileLoading || loading) {
    return (
      <main className="min-h-screen bg-[#08090d] px-5 py-8 text-white sm:px-10">
        <div className="mx-auto max-w-7xl py-32 text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-white/10 border-t-[#d6aa55]" />
          <p className="mt-4 text-gray-400">
            Loading your watchlist...
          </p>
        </div>
      </main>
    );
  }

  if (!activeProfile || !profileId) {
    return (
      <main className="min-h-screen bg-[#08090d] px-5 py-8 text-white sm:px-10">
        <div className="mx-auto max-w-xl py-32 text-center">
          <h1 className="text-2xl font-bold">Select a viewing profile</h1>
          <p className="mt-3 text-sm text-gray-400">
            Choose a profile before accessing your personal watchlist.
          </p>
          <Link
            href="/profiles"
            className="mt-7 inline-flex rounded-xl bg-[#d6aa55] px-6 py-3 font-bold text-black hover:bg-[#e7bc70]"
          >
            Choose Profile
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#08090d] px-5 py-8 text-white sm:px-10">
      <div className="mx-auto max-w-7xl">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm font-semibold text-gray-400 transition hover:text-[#e7bc70]"
        >
          ← Back to Homepage
        </Link>

        <div className="mb-10 mt-8">
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-[#d6aa55]">
            {activeProfile.display_name}'s Personal Collection
          </p>

          <h1 className="mt-3 text-4xl font-black sm:text-5xl">
            My Watchlist
          </h1>

          <p className="mt-3 text-gray-400">
            All your favourite movies and TV shows, saved in one place.
          </p>

          <Link
            href="/profiles"
            className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-[#e7bc70] hover:text-white"
          >
            Switch viewing profile →
          </Link>
        </div>

        {error && (
          <div className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
            {error}
            <button
              type="button"
              onClick={() => void loadWatchlist()}
              className="ml-3 font-bold underline"
            >
              Try again
            </button>
          </div>
        )}

        {movies.length === 0 ? (
          <div className="rounded-3xl border border-white/10 bg-white/[0.03] px-6 py-20 text-center">
            <div className="text-6xl">🎬</div>

            <h2 className="mt-6 text-2xl font-bold">
              Your watchlist is empty
            </h2>

            <p className="mx-auto mt-3 max-w-md text-gray-400">
              Browse Joshflixtech and add movies or TV shows
              to your list. They will appear here.
            </p>

            <Link
              href="/"
              className="mt-7 inline-flex rounded-xl bg-[#d6aa55] px-6 py-3 font-bold text-black transition hover:bg-[#e7bc70]"
            >
              Explore Movies
            </Link>
          </div>
        ) : (
          <>
            <p className="mb-6 text-sm text-gray-400">
              {movies.length} saved{" "}
              {movies.length === 1 ? "title" : "titles"}
            </p>

            <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {movies.map((movie) => (
                <div key={movie.id} className="group min-w-0">
                  <div className="relative aspect-[2/3] overflow-hidden rounded-2xl border border-white/10 bg-[#171820]">
                    {movie.poster_url ? (
                      <img
                        src={movie.poster_url}
                        alt={movie.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center p-4 text-center text-gray-500">
                        {movie.title}
                      </div>
                    )}

                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />

                    <span className="absolute left-3 top-3 rounded-full bg-black/70 px-3 py-1 text-[10px] font-bold uppercase text-[#e7bc70]">
                      {movie.content_type === "tv_show"
                        ? "TV Show"
                        : "Movie"}
                    </span>

                    {movie.rating !== null && (
                      <span className="absolute right-3 top-3 rounded-full bg-black/70 px-2 py-1 text-xs font-bold text-[#e7bc70]">
                        ★ {movie.rating.toFixed(1)}
                      </span>
                    )}
                  </div>

                  <h3 className="mt-3 truncate font-bold">
                    {movie.title}
                  </h3>

                  <p className="mt-1 text-xs text-gray-500">
                    {movie.release_year ?? "Year unavailable"}
                  </p>

                  <button
                    type="button"
                    onClick={() => removeFromWatchlist(movie.id)}
                    disabled={removingId === movie.id}
                    className="mt-3 w-full rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-bold text-red-300 transition hover:bg-red-500/20 disabled:opacity-50"
                  >
                    {removingId === movie.id
                      ? "Removing..."
                      : "Remove from My List"}
                  </button>
                </div>
              ))}
            </div>
          </>
        )}

        <footer className="mt-20 border-t border-white/10 py-8 text-center text-xs text-gray-600">
          JOSHFLIXTECH · Your entertainment, your world.
        </footer>
      </div>
    </main>
  );
}
