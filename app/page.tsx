
"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import ContinueWatching from "./components/ContinueWatching";

type Season = {
  id: string;
  tv_show_id: string;
  season_number: number;
  title: string | null;
  description: string | null;
  release_year: number | null;
};

type Episode = {
  id: string;
  season_id: string;
  episode_number: number;
  title: string;
  description: string | null;
  duration_minutes: number | null;
  still_url: string | null;
  trailer_url: string | null;
  video_url: string | null;
  video_path: string | null;
};

type Movie = {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  content_type: "movie" | "tv_show";
  genre: string[] | null;
  release_year: number | null;
  rating: number | null;
  poster_url: string | null;
  backdrop_url: string | null;
  trailer_url: string | null;
};

const categories = [
  "All", "Action", "Adventure", "Sci-Fi", "Drama",
  "Crime", "Fantasy", "Thriller", "Horror",
  "Comedy", "Mystery",
];

export default function Home() {
  const [movies, setMovies] = useState<Movie[]>([]);
  const [tvShows, setTvShows] = useState<Movie[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");

  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(null);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [selectedSeason, setSelectedSeason] = useState<Season | null>(null);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [selectedEpisode, setSelectedEpisode] = useState<Episode | null>(null);

  const [seasonsLoading, setSeasonsLoading] = useState(false);
  const [episodesLoading, setEpisodesLoading] = useState(false);
  const [seriesError, setSeriesError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadCatalogue() {
      setLoading(true);
      setError("");

      const { data, error } = await supabase
        .from("catalogue")
        .select(
          "id, title, slug, description, content_type, genre, release_year, rating, poster_url, backdrop_url, trailer_url"
        )
        .eq("status", "published")
        .order("created_at", { ascending: false });

      if (!active) return;

      if (error) {
        console.error("Supabase error:", error.message);
        setError("Unable to load entertainment catalogue. Please try again later.");
      } else {
        const catalogue = (data ?? []) as Movie[];
        setMovies(catalogue.filter((item) => item.content_type === "movie"));
        setTvShows(catalogue.filter((item) => item.content_type === "tv_show"));
      }

      setLoading(false);
    }

    void loadCatalogue();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function loadSeasons() {
      setSeasons([]);
      setSelectedSeason(null);
      setEpisodes([]);
      setSelectedEpisode(null);
      setSeriesError("");

      if (!selectedMovie || selectedMovie.content_type !== "tv_show") return;

      setSeasonsLoading(true);

      const { data, error } = await supabase
        .from("seasons")
        .select("id, tv_show_id, season_number, title, description, release_year")
        .eq("tv_show_id", selectedMovie.id)
        .eq("status", "published")
        .order("season_number", { ascending: true });

      if (!active) return;

      if (error) {
        console.error("Season loading error:", error.message);
        setSeriesError("Unable to load seasons. Please try again later.");
      } else {
        setSeasons((data ?? []) as Season[]);
      }

      setSeasonsLoading(false);
    }

    void loadSeasons();

    return () => {
      active = false;
    };
  }, [selectedMovie]);

  useEffect(() => {
    let active = true;

    async function loadEpisodes() {
      setEpisodes([]);
      setSelectedEpisode(null);
      setSeriesError("");

      if (!selectedSeason) return;

      setEpisodesLoading(true);

      const { data, error } = await supabase
        .from("episodes")
        .select(
          "id, season_id, episode_number, title, description, duration_minutes, still_url, trailer_url, video_url, video_path"
        )
        .eq("season_id", selectedSeason.id)
        .eq("status", "published")
        .order("episode_number", { ascending: true });

      if (!active) return;

      if (error) {
        console.error("Episode loading error:", error.message);
        setSeriesError("Unable to load episodes. Please try again later.");
      } else {
        setEpisodes((data ?? []) as Episode[]);
      }

      setEpisodesLoading(false);
    }

    void loadEpisodes();

    return () => {
      active = false;
    };
  }, [selectedSeason]);

  const filteredMovies = useMemo(() => {
    return movies.filter((movie) => {
      const matchesSearch = movie.title
        .toLowerCase()
        .includes(search.toLowerCase());

      const matchesCategory =
        category === "All" ||
        (movie.genre ?? []).some(
          (genre) => genre.toLowerCase() === category.toLowerCase()
        );

      return matchesSearch && matchesCategory;
    });
  }, [movies, search, category]);

  const filteredTvShows = useMemo(() => {
    return tvShows.filter((show) => {
      const matchesSearch = show.title
        .toLowerCase()
        .includes(search.toLowerCase());

      const matchesCategory =
        category === "All" ||
        (show.genre ?? []).some(
          (genre) => genre.toLowerCase() === category.toLowerCase()
        );

      return matchesSearch && matchesCategory;
    });
  }, [tvShows, search, category]);

  return (
    <main className="min-h-screen bg-[#08090d] text-white">
      {/* NAVIGATION */}
      <header className="sticky top-0 z-50 border-b border-white/10 bg-[#08090d]/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-5">
          <a href="#" className="text-2xl font-black tracking-tight">
            JOSHFLIX<span className="text-[#d6aa55]">TECH</span>
          </a>

          <nav className="hidden items-center gap-8 text-sm text-gray-300 md:flex">
            <a href="#" className="text-[#e7bc70]">Home</a>
            <a href="#movies" className="transition hover:text-[#e7bc70]">Movies</a>
            <a href="#series" className="transition hover:text-[#e7bc70]">TV Shows</a>
            <a href="#categories" className="transition hover:text-[#e7bc70]">Categories</a>
          </nav>

          <div className="flex items-center gap-3">
            <div className="hidden items-center rounded-full border border-white/15 bg-white/5 px-3 py-2 sm:flex">
              <span className="mr-2 text-gray-400">⌕</span>
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search movies & TV shows..."
                className="w-32 bg-transparent text-sm outline-none placeholder:text-gray-500"
              />
            </div>

            <button
              onClick={() => alert("User registration and login coming soon!")}
              className="rounded-full bg-[#d6aa55] px-5 py-2.5 text-sm font-bold text-black transition hover:bg-[#edc77d]"
            >
              Sign In
            </button>
          </div>
        </div>
      </header>

      {/* HERO SECTION */}
      <section className="relative min-h-[590px] overflow-hidden">
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{
            backgroundImage:
              "url('https://image.tmdb.org/t/p/original/8bcoRX3hQRHufLPSDREdvr3YMXx.jpg')",
          }}
        />

        <div className="absolute inset-0 bg-gradient-to-r from-[#08090d] via-[#08090d]/80 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#08090d] via-transparent to-[#08090d]/20" />

        <div className="relative mx-auto flex min-h-[590px] max-w-7xl items-center px-5 py-20">
          <div className="max-w-2xl">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#d6aa55]/40 bg-black/40 px-4 py-2 text-xs font-bold uppercase tracking-[0.2em] text-[#e7bc70]">
              <span className="h-2 w-2 rounded-full bg-[#d6aa55]" />
              Welcome to Joshflixtech
            </div>

            <p className="mb-4 text-sm font-semibold uppercase tracking-[0.35em] text-[#d6aa55]">
              Entertainment without limits
            </p>

            <h1 className="text-5xl font-black leading-[1.05] tracking-tight sm:text-7xl">
              YOUR NEXT
              <br />
              <span className="text-[#d6aa55]">FAVOURITE</span>
              <br />
              STORY STARTS HERE.
            </h1>

            <p className="mt-6 max-w-lg text-base leading-7 text-gray-300">
              Discover movies, explore incredible TV series and enjoy
              entertainment from around the world, all in one place.
            </p>

            <div className="mt-9 flex flex-wrap gap-4">
              <a href="#movies" className="rounded-full bg-[#d6aa55] px-8 py-4 font-bold text-black transition hover:bg-[#edc77d]">
                Explore Movies →
              </a>

              <a href="#series" className="rounded-full border border-white/30 bg-white/5 px-8 py-4 font-semibold transition hover:bg-white/15">
                Discover Series
              </a>
            </div>

            <div className="mt-12 flex gap-8 text-sm">
              <div>
                <p className="text-2xl font-black text-[#d6aa55]">01</p>
                <p className="mt-1 text-gray-400">Movies</p>
              </div>
              <div>
                <p className="text-2xl font-black text-[#d6aa55]">02</p>
                <p className="mt-1 text-gray-400">TV Shows</p>
              </div>
              <div>
                <p className="text-2xl font-black text-[#d6aa55]">03</p>
                <p className="mt-1 text-gray-400">Entertainment</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CONTINUE WATCHING */}
      <ContinueWatching />

      {/* CATEGORIES */}
      <section id="categories" className="mx-auto max-w-7xl px-5 py-10">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-[#d6aa55]">
              Find your next watch
            </p>
            <h2 className="mt-2 text-3xl font-black">Explore Categories</h2>
          </div>

          <div className="flex flex-wrap gap-2">
            {categories.map((item) => (
              <button
                key={item}
                onClick={() => setCategory(item)}
                className={`rounded-full border px-4 py-2 text-sm transition ${
                  category === item
                    ? "border-[#d6aa55] bg-[#d6aa55] text-black"
                    : "border-white/15 bg-white/5 text-gray-300 hover:border-[#d6aa55]"
                }`}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* MOVIE CATALOGUE */}
      <section id="movies" className="mx-auto max-w-7xl px-5 py-8">
        <div className="mb-7 flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-[#d6aa55]">
              Handpicked entertainment
            </p>
            <h2 className="mt-2 text-3xl font-black">Trending Movies</h2>
          </div>
          <span className="text-sm text-gray-500">{filteredMovies.length} titles</span>
        </div>

        {loading && (
          <div className="py-16 text-center text-gray-400">
            Loading movies from Joshflixtech...
          </div>
        )}

        {!loading && error && (
          <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-8 text-center text-red-300">
            {error}
            <button onClick={() => window.location.reload()} className="ml-3 underline">
              Reload
            </button>
          </div>
        )}

        {!loading && !error && filteredMovies.length > 0 && (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-5 lg:grid-cols-5 xl:grid-cols-6">
            {filteredMovies.map((movie) => (
              <button
                key={movie.id}
                onClick={() => setSelectedMovie(movie)}
                className="group w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#d6aa55] focus-visible:ring-offset-4 focus-visible:ring-offset-[#08090d]"
              >
                <div className="relative aspect-[2/3] overflow-hidden rounded-2xl border border-white/10 bg-[#171820] shadow-lg transition-all duration-500 group-hover:-translate-y-1.5 group-hover:border-[#d6aa55]/70 group-hover:shadow-[0_18px_45px_rgba(214,170,85,0.18)]">
                  {movie.poster_url ? (
                    <img
                      src={movie.poster_url}
                      alt={movie.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-110"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center bg-gradient-to-br from-[#302516] via-[#171820] to-[#08090d] p-4 text-center font-bold text-gray-400">
                      {movie.title}
                    </div>
                  )}

                  <div className="absolute inset-0 bg-gradient-to-t from-black via-black/10 to-black/20 opacity-75 transition-opacity duration-500 group-hover:opacity-95" />

                  <div className="absolute left-3 top-3 rounded-full border border-[#d6aa55]/40 bg-black/65 px-2.5 py-1 text-[9px] font-black uppercase tracking-[0.18em] text-[#e7bc70] backdrop-blur-md">
                    Movie
                  </div>

                  {movie.rating !== null && (
                    <span className="absolute right-3 top-3 flex items-center gap-1 rounded-full border border-[#e7bc70]/30 bg-black/75 px-2.5 py-1.5 text-xs font-bold text-[#e7bc70] backdrop-blur-md">
                      <span>★</span>
                      {movie.rating.toFixed(1)}
                    </span>
                  )}

                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="flex h-12 w-12 translate-y-3 items-center justify-center rounded-full border border-white/40 bg-[#d6aa55] text-black opacity-0 shadow-[0_0_30px_rgba(214,170,85,0.35)] transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100">
                      <svg viewBox="0 0 24 24" fill="currentColor" className="ml-1 h-5 w-5">
                        <path d="M8 5v14l11-7z" />
                      </svg>
                    </span>
                  </div>

                  <div className="absolute bottom-0 left-0 right-0 p-3 transition-transform duration-300 group-hover:translate-y-[-3px] sm:p-4">
                    <span className="inline-flex rounded-md bg-[#d6aa55] px-2 py-1 text-[9px] font-black uppercase tracking-wider text-black">
                      View Details
                    </span>
                  </div>

                  <div className="pointer-events-none absolute inset-0 rounded-2xl ring-1 ring-inset ring-white/10 transition-all duration-300 group-hover:ring-[#d6aa55]/40" />
                </div>

                <div className="px-0.5 pt-3">
                  <h3 className="line-clamp-1 text-sm font-bold text-white transition-colors duration-300 group-hover:text-[#e7bc70] sm:text-base">
                    {movie.title}
                  </h3>

                  <p className="mt-1.5 line-clamp-1 text-[11px] text-gray-500 sm:text-xs">
                    {movie.release_year ?? "Year unavailable"} · {(movie.genre ?? []).join(", ") || "Uncategorised"}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}

        {!loading && !error && filteredMovies.length === 0 && (
          <div className="rounded-2xl border border-white/10 bg-white/5 p-10 text-center text-gray-400">
            {movies.length === 0
              ? "No published movies are available yet."
              : "No movies found. Try another search or category."}
          </div>
        )}
      </section>

      {/* TV SHOWS CATALOGUE */}
      <section id="series" className="mx-auto max-w-7xl px-5 py-12">
        <div className="mb-7 flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-[#d6aa55]">
              More to discover
            </p>
            <h2 className="mt-2 text-3xl font-black">Popular TV Shows</h2>
            <p className="mt-2 text-sm text-gray-400">
              Discover unforgettable series from the Joshflixtech catalogue.
            </p>
          </div>
          <span className="text-sm text-gray-500">{filteredTvShows.length} titles</span>
        </div>

        {loading && (
          <div className="py-12 text-center text-gray-400">
            Loading TV shows from Joshflixtech...
          </div>
        )}

        {!loading && error && (
          <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-8 text-center text-red-300">
            {error}
          </div>
        )}

        {!loading && !error && filteredTvShows.length > 0 && (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-5 lg:grid-cols-5 xl:grid-cols-6">
            {filteredTvShows.map((show) => (
              <button
                key={show.id}
                onClick={() => {
                  setSelectedMovie(show);
                  setSelectedSeason(null);
                  setSelectedEpisode(null);
                }}
                className="group w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#d6aa55] focus-visible:ring-offset-4 focus-visible:ring-offset-[#08090d]"
              >
                <div className="relative aspect-[2/3] overflow-hidden rounded-2xl border border-white/10 bg-[#171820] shadow-lg transition-all duration-500 group-hover:-translate-y-1.5 group-hover:border-[#d6aa55]/70 group-hover:shadow-[0_18px_45px_rgba(214,170,85,0.18)]">
                  {show.poster_url ? (
                    <img
                      src={show.poster_url}
                      alt={show.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-110"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center bg-gradient-to-br from-[#302516] via-[#171820] to-[#08090d] p-4 text-center font-bold text-gray-400">
                      {show.title}
                    </div>
                  )}

                  <div className="absolute inset-0 bg-gradient-to-t from-black via-black/10 to-black/20 opacity-75 transition-opacity duration-500 group-hover:opacity-95" />

                  <div className="absolute left-3 top-3 rounded-full border border-[#d6aa55]/40 bg-black/65 px-2.5 py-1 text-[9px] font-black uppercase tracking-[0.18em] text-[#e7bc70] backdrop-blur-md">
                    TV SERIES
                  </div>

                  {show.rating !== null && (
                    <span className="absolute right-3 top-3 flex items-center gap-1 rounded-full border border-[#e7bc70]/30 bg-black/75 px-2.5 py-1.5 text-xs font-bold text-[#e7bc70] backdrop-blur-md">
                      <span>★</span>
                      {show.rating.toFixed(1)}
                    </span>
                  )}

                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="flex h-12 w-12 translate-y-3 items-center justify-center rounded-full border border-white/40 bg-[#d6aa55] text-black opacity-0 shadow-[0_0_30px_rgba(214,170,85,0.35)] transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100">
                      <svg viewBox="0 0 24 24" fill="currentColor" className="ml-1 h-5 w-5">
                        <path d="M8 5v14l11-7z" />
                      </svg>
                    </span>
                  </div>

                  <div className="absolute bottom-0 left-0 right-0 p-3 transition-transform duration-300 group-hover:translate-y-[-3px] sm:p-4">
                    <span className="inline-flex rounded-md bg-[#d6aa55] px-2 py-1 text-[9px] font-black uppercase tracking-wider text-black">
                      View Details
                    </span>
                  </div>

                  <div className="pointer-events-none absolute inset-0 rounded-2xl ring-1 ring-inset ring-white/10 transition-all duration-300 group-hover:ring-[#d6aa55]/40" />
                </div>

                <div className="px-0.5 pt-3">
                  <h3 className="line-clamp-1 text-sm font-bold text-white transition-colors duration-300 group-hover:text-[#e7bc70] sm:text-base">
                    {show.title}
                  </h3>

                  <p className="mt-1.5 line-clamp-1 text-[11px] text-gray-500 sm:text-xs">
                    {show.release_year ?? "Year unavailable"} · {(show.genre ?? []).join(", ") || "Uncategorised"}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}

        {!loading && !error && filteredTvShows.length === 0 && (
          <div className="rounded-2xl border border-white/10 bg-white/5 p-10 text-center text-gray-400">
            {tvShows.length === 0
              ? "No published TV shows are available yet."
              : "No TV shows found. Try another search or category."}
          </div>
        )}
      </section>

      {/* FOOTER */}
      <footer className="border-t border-white/10 bg-[#050609]">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-6 px-5 py-10 sm:flex-row sm:items-center">
          <div>
            <a href="#" className="text-xl font-black">
              JOSHFLIX<span className="text-[#d6aa55]">TECH</span>
            </a>
            <p className="mt-2 text-sm text-gray-500">
              Entertainment. Discovery. Experience.
            </p>
          </div>
          <p className="text-sm text-gray-600">
            © {new Date().getFullYear()} Joshflixtech. All rights reserved.
          </p>
        </div>
      </footer>

      {/* MOVIE AND TV SHOW DETAILS */}
      {selectedMovie && (
        <div
          className="fixed inset-0 z-[100] overflow-y-auto bg-black/90 p-3 backdrop-blur-sm sm:p-6"
          onClick={() => setSelectedMovie(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="movie-details-title"
            className="relative mx-auto my-4 w-full max-w-4xl overflow-hidden rounded-3xl border border-[#d6aa55]/30 bg-[#111219] shadow-2xl sm:my-10"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setSelectedMovie(null)}
              aria-label="Close movie details"
              className="absolute right-4 top-4 z-20 flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/70 text-2xl text-white transition hover:border-[#d6aa55] hover:text-[#e7bc70]"
            >
              ×
            </button>

            <div className="relative min-h-[230px] overflow-hidden sm:min-h-[340px]">
              {selectedMovie.backdrop_url ? (
                <img src={selectedMovie.backdrop_url} alt="" className="absolute inset-0 h-full w-full object-cover" />
              ) : selectedMovie.poster_url ? (
                <img src={selectedMovie.poster_url} alt="" className="absolute inset-0 h-full w-full object-cover opacity-35 blur-sm" />
              ) : (
                <div className="absolute inset-0 bg-gradient-to-br from-[#302516] via-[#171820] to-[#08090d]" />
              )}

              <div className="absolute inset-0 bg-gradient-to-t from-[#111219] via-[#111219]/55 to-black/20" />

              <div className="relative flex min-h-[230px] items-end p-6 sm:min-h-[340px] sm:p-10">
                <div>
                  <p className="mb-3 text-xs font-bold uppercase tracking-[0.3em] text-[#e7bc70]">
                    Joshflixtech · {selectedMovie.content_type === "tv_show" ? "TV show spotlight" : "Movie spotlight"}
                  </p>
                  <h2 id="movie-details-title" className="max-w-3xl text-3xl font-black leading-tight sm:text-5xl">
                    {selectedMovie.title}
                  </h2>
                  <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-gray-200">
                    {selectedMovie.release_year && <span>{selectedMovie.release_year}</span>}
                    {selectedMovie.rating !== null && (
                      <span className="rounded-full border border-[#d6aa55]/40 bg-black/50 px-3 py-1 font-bold text-[#e7bc70]">
                        ★ {selectedMovie.rating.toFixed(1)}
                      </span>
                    )}
                    {(selectedMovie.genre ?? []).map((genre) => (
                      <span key={genre} className="rounded-full border border-white/20 bg-black/40 px-3 py-1">
                        {genre}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid gap-8 p-6 sm:grid-cols-[190px_1fr] sm:p-10">
              <div>
                {selectedMovie.poster_url ? (
                  <img src={selectedMovie.poster_url} alt={`${selectedMovie.title} poster`} className="mx-auto w-40 rounded-xl border border-white/10 object-cover shadow-xl sm:w-full" />
                ) : (
                  <div className="flex aspect-[2/3] items-center justify-center rounded-xl border border-white/10 bg-white/5 p-4 text-center text-gray-500">
                    Poster unavailable
                  </div>
                )}
              </div>

              <div>
                <p className="text-xs font-bold uppercase tracking-[0.3em] text-[#d6aa55]">
                  {selectedMovie.content_type === "tv_show" ? "About this TV show" : "About this movie"}
                </p>
                <p className="mt-4 whitespace-pre-line text-sm leading-7 text-gray-300 sm:text-base">
                  {selectedMovie.description || "A description for this movie has not been added yet. Check back soon for more information."}
                </p>

                <div className="mt-7 grid gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5 sm:grid-cols-2">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-gray-500">Release year</p>
                    <p className="mt-1 font-semibold text-white">{selectedMovie.release_year ?? "Not available"}</p>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wider text-gray-500">Rating</p>
                    <p className="mt-1 font-semibold text-[#e7bc70]">
                      {selectedMovie.rating !== null ? `★ ${selectedMovie.rating.toFixed(1)}` : "Not rated"}
                    </p>
                  </div>
                  <div className="sm:col-span-2">
                    <p className="text-xs uppercase tracking-wider text-gray-500">Genres</p>
                    <p className="mt-1 font-semibold text-white">{(selectedMovie.genre ?? []).join(", ") || "Not available"}</p>
                  </div>
                </div>

                {selectedMovie.content_type === "tv_show" && (
                  <section className="mt-8 border-t border-white/10 pt-7">
                    <div className="mb-4">
                      <p className="text-xs font-bold uppercase tracking-[0.3em] text-[#d6aa55]">Explore the series</p>
                      <h3 className="mt-2 text-2xl font-black">Seasons & Episodes</h3>
                      <p className="mt-2 text-sm text-gray-400">Choose a season to browse its episodes.</p>
                    </div>

                    {seasonsLoading && <p className="py-5 text-sm text-gray-400">Loading seasons...</p>}

                    {seriesError && (
                      <p className="rounded-xl border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-300">
                        {seriesError}
                      </p>
                    )}

                    {!seasonsLoading && !seriesError && seasons.length === 0 && (
                      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-5 text-sm text-gray-400">
                        No published seasons are available for this show yet.
                      </div>
                    )}

                    {seasons.length > 0 && (
                      <div className="flex flex-wrap gap-3">
                        {seasons.map((season) => (
                          <button
                            key={season.id}
                            onClick={() => setSelectedSeason(season)}
                            className={`rounded-xl border px-5 py-3 text-left transition ${
                              selectedSeason?.id === season.id
                                ? "border-[#d6aa55] bg-[#d6aa55] text-black"
                                : "border-white/15 bg-white/5 text-white hover:border-[#d6aa55]"
                            }`}
                          >
                            <span className="block text-sm font-bold">
                              {season.title || `Season ${season.season_number}`}
                            </span>
                            {season.release_year && (
                              <span className={`mt-1 block text-xs ${selectedSeason?.id === season.id ? "text-black/70" : "text-gray-400"}`}>
                                {season.release_year}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    )}

                    {selectedSeason && (
                      <div className="mt-7">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                          <h4 className="text-xl font-bold">
                            {selectedSeason.title || `Season ${selectedSeason.season_number}`}
                          </h4>
                          <button
                            onClick={() => {
                              setSelectedSeason(null);
                              setSelectedEpisode(null);
                            }}
                            className="text-sm text-[#e7bc70] hover:underline"
                          >
                            Clear season
                          </button>
                        </div>

                        {episodesLoading && <p className="py-5 text-sm text-gray-400">Loading episodes...</p>}

                        {!episodesLoading && episodes.length === 0 && !seriesError && (
                          <p className="rounded-xl border border-white/10 bg-white/[0.03] p-5 text-sm text-gray-400">
                            No published episodes are available in this season yet.
                          </p>
                        )}

                        <div className="space-y-3">
                          {episodes.map((episode) => (
                            <button
                              key={episode.id}
                              onClick={() => setSelectedEpisode(episode)}
                              className={`flex w-full items-center gap-4 rounded-xl border p-3 text-left transition ${
                                selectedEpisode?.id === episode.id
                                  ? "border-[#d6aa55] bg-[#d6aa55]/10"
                                  : "border-white/10 bg-white/[0.03] hover:border-[#d6aa55]/60"
                              }`}
                            >
                              {episode.still_url ? (
                                <img src={episode.still_url} alt="" className="h-16 w-24 rounded-lg object-cover" />
                              ) : (
                                <div className="flex h-16 w-24 shrink-0 items-center justify-center rounded-lg bg-white/10 text-xl text-[#d6aa55]">
                                  ▶
                                </div>
                              )}

                              <span className="min-w-0 flex-1">
                                <span className="block text-xs font-bold uppercase tracking-wider text-[#d6aa55]">
                                  Episode {episode.episode_number}
                                </span>
                                <span className="mt-1 block font-semibold text-white">{episode.title}</span>
                                {episode.duration_minutes && (
                                  <span className="mt-1 block text-xs text-gray-500">
                                    {episode.duration_minutes} minutes
                                  </span>
                                )}
                              </span>
                              <span className="text-lg text-gray-500">›</span>
                            </button>
                          ))}
                        </div>

                        {selectedEpisode && (
                          <div className="mt-5 rounded-2xl border border-[#d6aa55]/30 bg-[#d6aa55]/5 p-5">
                            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#d6aa55]">
                              Episode details
                            </p>
                            <h5 className="mt-2 text-xl font-black">{selectedEpisode.title}</h5>
                            <p className="mt-2 text-sm leading-6 text-gray-300">
                              {selectedEpisode.description || "Episode description coming soon."}
                            </p>

                            <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-gray-400">
                              <span>Episode {selectedEpisode.episode_number}</span>
                              {selectedEpisode.duration_minutes && (
                                <span>· {selectedEpisode.duration_minutes} minutes</span>
                              )}
                            </div>

                            <div className="mt-5 flex flex-wrap gap-3">
                              {selectedEpisode.video_url || selectedEpisode.video_path ? (
                                <a
                                  href={`/watch/${selectedEpisode.id}`}
                                  className="inline-flex rounded-full bg-[#d6aa55] px-6 py-3 text-sm font-bold text-black transition hover:bg-[#edc77d]"
                                >
                                  ▶ Watch Full Episode
                                </a>
                              ) : (
                                <span className="rounded-full border border-white/15 px-5 py-3 text-sm text-gray-500">
                                  Full episode video coming soon
                                </span>
                              )}

                              {selectedEpisode.trailer_url && (
                                <a
                                  href={selectedEpisode.trailer_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex rounded-full border border-[#d6aa55]/50 px-5 py-3 text-sm font-bold text-[#d6aa55] transition hover:bg-[#d6aa55]/10"
                                >
                                  Watch episode trailer ↗
                                </a>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </section>
                )}

                <div className="mt-7 flex flex-wrap gap-3">
                  {selectedMovie.trailer_url ? (
                    <a
                      href={selectedMovie.trailer_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center rounded-full bg-[#d6aa55] px-6 py-3 text-sm font-bold text-black transition hover:bg-[#edc77d]"
                    >
                      Watch trailer ↗
                    </a>
                  ) : (
                    <span className="rounded-full border border-white/15 px-5 py-3 text-sm text-gray-500">
                      Trailer coming soon
                    </span>
                  )}

                  <button
                    onClick={() => setSelectedMovie(null)}
                    className="rounded-full border border-white/20 px-6 py-3 text-sm font-semibold text-white transition hover:border-[#d6aa55] hover:text-[#e7bc70]"
                  >
                    {selectedMovie.content_type === "tv_show" ? "Back to TV shows" : "Back to movies"}
                  </button>
                </div>

                <p className="mt-5 text-xs leading-5 text-gray-500">
                  Streaming and download options will be added when licensed playback content is available.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
