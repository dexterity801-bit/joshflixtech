
"use client";

import { useEffect, useMemo, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import ContinueWatching from "./components/ContinueWatching";
import WatchlistButton from "./components/WatchlistButton";
import Reviews from "./components/Reviews";
import { useViewingProfile } from "./components/ViewingProfileProvider";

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
  video_url: string | null;
  country: string | null;
  is_featured: boolean;
};

function getYouTubeEmbedUrl(value: string): string | null {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:") return null;

    const host = url.hostname.toLowerCase();
    let videoId = "";

    if (
      ["youtube.com", "www.youtube.com", "m.youtube.com",
       "youtube-nocookie.com", "www.youtube-nocookie.com"].includes(host)
    ) {
      if (url.pathname === "/watch") {
        videoId = url.searchParams.get("v") || "";
      } else if (url.pathname.startsWith("/embed/")) {
        videoId = url.pathname.split("/")[2] || "";
      }
    } else if (host === "youtu.be") {
      videoId = url.pathname.replace(/^\/+/, "").split("/")[0] || "";
    }

    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return null;

    return `https://www.youtube-nocookie.com/embed/${videoId}`;
  } catch {
    return null;
  }
}

function isDirectVideoUrl(value: string): boolean {
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" && /\.(mp4|webm|ogg)$/i.test(url.pathname);
  } catch {
    return false;
  }
}

function isSafeMovieUrl(value: string): boolean {
  try {
    return new URL(value.trim()).protocol === "https:";
  } catch {
    return false;
  }
}
const categories = [
  "All",
  "Action",
  "Adventure",
  "Sci-Fi",
  "Drama",
  "Crime",
  "Fantasy",
  "Thriller",
  "Horror",
  "Comedy",
  "Mystery",
];

function getCountryFlag(code: string | null) {
  if (!code) return null;

  const countryCode = code.trim().toUpperCase();

  if (!/^[A-Z]{2}$/.test(countryCode)) return null;

  return countryCode.replace(/[A-Z]/g, (letter) =>
    String.fromCodePoint(127397 + letter.charCodeAt(0))
  );
}

export default function Home() {
  const {
    profiles,
    activeProfile,
    loading: viewingProfilesLoading,
    selectProfile,
  } = useViewingProfile();

  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [movies, setMovies] = useState<Movie[]>([]);
  const [tvShows, setTvShows] = useState<Movie[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [mobileSearch, setMobileSearch] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);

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

  const [accountUser, setAccountUser] = useState<User | null>(null);
const [profileName, setProfileName] = useState("");
const [accountLoading, setAccountLoading] = useState(true);

const [downloadLoading, setDownloadLoading] = useState(false);
const [downloadError, setDownloadError] = useState("");
  // CHECK LOGIN SESSION
  useEffect(() => {
    let active = true;

    async function checkLogin() {
      const { data, error } = await supabase.auth.getUser();

      if (!active) return;

      if (error || !data.user) {
        setAccountUser(null);
        setAccountLoading(false);
        return;
      }

      setAccountUser(data.user);
      setAccountLoading(false);
    }

    void checkLogin();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setAccountUser(session?.user ?? null);
      setAccountLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  // LOAD ACCOUNT PROFILE NAME
  useEffect(() => {
    let active = true;

    async function loadAccountProfile() {
      if (!accountUser) {
        setProfileName("");
        return;
      }

      setProfileName("");

      const { data, error } = await supabase
        .from("profiles")
        .select("display_name")
        .eq("id", accountUser.id)
        .maybeSingle();

      if (!active) return;

      if (error) {
        console.error("Profile name loading error:", error.message);
      }

      const savedName = data?.display_name?.trim();

      const metadataName =
        typeof accountUser.user_metadata?.display_name === "string"
          ? accountUser.user_metadata.display_name.trim()
          : "";

      const emailName = accountUser.email?.split("@")[0] || "";

      setProfileName(
        savedName || metadataName || emailName || "Joshflixtech User"
      );
    }

    void loadAccountProfile();

    return () => {
      active = false;
    };
  }, [accountUser]);

  // LOAD PUBLISHED CATALOGUE
  useEffect(() => {
    let active = true;

    async function loadCatalogue() {
      setLoading(true);
      setError("");

      const { data, error } = await supabase
        .from("catalogue")
        .select(
          "id, title, slug, description, content_type, genre, release_year, rating, poster_url, backdrop_url, trailer_url, video_url, country, is_featured"
        )
        .eq("status", "published")
        .order("created_at", { ascending: false });

      if (!active) return;

      if (error) {
        console.error("Supabase error:", error.message);
        setError(
          "Unable to load entertainment catalogue. Please try again later."
        );
      } else {
        const catalogue = (data ?? []) as Movie[];

        setMovies(
          catalogue.filter((item) => item.content_type === "movie")
        );

        setTvShows(
          catalogue.filter((item) => item.content_type === "tv_show")
        );
      }

      setLoading(false);
    }

    void loadCatalogue();

    return () => {
      active = false;
    };
  }, []);

  // LOAD TV SHOW SEASONS
  useEffect(() => {
    let active = true;

    async function loadSeasons() {
      setSeasons([]);
      setSelectedSeason(null);
      setEpisodes([]);
      setSelectedEpisode(null);
      setSeriesError("");
      setSeasonsLoading(false);

      if (!selectedMovie || selectedMovie.content_type !== "tv_show") {
        return;
      }

      setSeasonsLoading(true);

      const { data, error } = await supabase
        .from("seasons")
        .select(
          "id, tv_show_id, season_number, title, description, release_year"
        )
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

  // LOAD EPISODES
  useEffect(() => {
    let active = true;

    async function loadEpisodes() {
      setEpisodes([]);
      setSelectedEpisode(null);
      setSeriesError("");
      setEpisodesLoading(false);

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

  // FILTER MOVIES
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

  // FILTER TV SHOWS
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

  // ADMIN-CHOSEN FEATURED TITLE
  const featuredContent =
    movies.find((item) => item.is_featured) ??
    tvShows.find((item) => item.is_featured) ??
    movies[0] ??
    tvShows[0] ??
    null;

  const heroImage =
    featuredContent?.backdrop_url ||
    featuredContent?.poster_url ||
    "https://image.tmdb.org/t/p/original/8bcoRX3hQRHufLPSDREdvr3YMXx.jpg";

  function openTitle(item: Movie) {
    setSelectedMovie(item);
    setSelectedSeason(null);
    setSelectedEpisode(null);
    setSeriesError("");
  }
  async function handleMovieDownload() {
    if (!selectedMovie || selectedMovie.content_type !== "movie") {
      return;
    }

    if (accountLoading || downloadLoading) return;

    if (!accountUser) {
      window.location.assign("/login");
      return;
    }

    setDownloadLoading(true);
    setDownloadError("");

    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session?.access_token) {
        setDownloadError("Your session has expired. Please sign in again.");
        return;
      }

      const response = await fetch("/api/media/download", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ movieId: selectedMovie.id }),
      });

      const result = await response.json();

      if (!response.ok) {
        setDownloadError(
          result?.error || "You are not authorised to download this movie."
        );
        return;
      }

      const downloadUrl = result?.downloadUrl;

      if (
        typeof downloadUrl !== "string" ||
        !isSafeMovieUrl(downloadUrl)
      ) {
        setDownloadError("The movie download link is invalid.");
        return;
      }

      window.location.assign(downloadUrl);
    } catch (error) {
      console.error("Movie download request failed:", error);
      setDownloadError("Unable to prepare the download. Please try again.");
        } finally {
      setDownloadLoading(false);
    }
  }

  function closeTitle() {
    setSelectedMovie(null);
    setSelectedSeason(null);
    setSelectedEpisode(null);
    setSeriesError("");
  }

  // CLOSE MOVIE DETAILS WHEN ESCAPE IS PRESSED
  useEffect(() => {
    if (!selectedMovie) return;

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        closeTitle();
      }
    }

    window.addEventListener("keydown", handleEscape);

    return () => {
      window.removeEventListener("keydown", handleEscape);
    };
  }, [selectedMovie]);

  // PREMIUM REUSABLE MOVIE AND TV SHOW CARD
  function MovieCard({ item, index }: { item: Movie; index: number }) {
    const countryFlag = getCountryFlag(item.country);

    return (
      <article
        className="josh-card group w-full min-w-0"
        style={{ animationDelay: `${index * 45}ms` }}
      >
        <button
          type="button"
          onClick={() => openTitle(item)}
          aria-label={`Explore ${item.title}`}
          className="block w-full rounded-[22px] text-left outline-none focus-visible:ring-2 focus-visible:ring-[#d6b77d] focus-visible:ring-offset-4 focus-visible:ring-offset-[#090a0d]"
        >
          <div className="relative aspect-[2/3] overflow-hidden rounded-[20px] border border-white/[0.09] bg-[#15161b] shadow-[0_12px_35px_rgba(0,0,0,0.28)] transition-all duration-500 ease-out group-hover:-translate-y-2 group-hover:border-[#d7b77a]/60 group-hover:shadow-[0_25px_55px_rgba(0,0,0,0.55)]">
            <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#302719] via-[#191a20] to-[#090a0d] p-5 text-center">
              <div>
                <span className="mb-3 block text-3xl text-[#d6b77d]">
                  ✓
                </span>
                <span className="text-sm font-semibold text-[#e4c58e]">
                  {item.title}
                </span>
                <span className="mt-2 block text-[9px] uppercase tracking-[0.2em] text-gray-500">
                  Poster unavailable
                </span>
              </div>
            </div>

            {item.poster_url && (
              <img
                src={item.poster_url}
                alt={`${item.title} poster`}
                loading="lazy"
                onError={(event) => {
                  event.currentTarget.style.display = "none";
                }}
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.09]"
              />
            )}

            <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/90 opacity-90" />

            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />

            <div className="pointer-events-none absolute inset-0 rounded-[20px] ring-1 ring-inset ring-white/[0.08] transition group-hover:ring-[#e4c58e]/30" />

            <span className="absolute left-3 top-3 rounded-full border border-white/15 bg-black/65 px-2.5 py-1.5 text-[8px] font-bold uppercase tracking-[0.16em] text-white/90 backdrop-blur-md">
              {item.content_type === "tv_show" ? "TV SERIES" : "MOVIE"}
            </span>

            {item.rating !== null && (
              <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full border border-[#e3c58d]/35 bg-black/75 px-2.5 py-1.5 text-[10px] font-bold text-[#f0d6a5] shadow-lg backdrop-blur-md">
                <span className="text-[#e4c58e]">★</span>
                {item.rating.toFixed(1)}
              </span>
            )}

            {countryFlag && (
              <span
                title="Country of origin"
                aria-label={`Country of origin: ${item.country}`}
                className="absolute bottom-3 left-3 flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-black/70 text-lg shadow-lg backdrop-blur-md"
              >
                {countryFlag}
              </span>
            )}

            <span className="absolute bottom-3 right-3 flex h-10 w-10 items-center justify-center rounded-full border border-[#f0d6a5]/70 bg-gradient-to-br from-[#ead2a5] to-[#b9945c] text-sm text-[#17130d] shadow-[0_5px_20px_rgba(0,0,0,0.35)] transition-all duration-300 group-hover:scale-110 group-hover:shadow-[0_5px_25px_rgba(214,183,125,0.35)]">
              ▶
            </span>

            <div className="absolute inset-x-3 bottom-[62px] hidden translate-y-2 text-center opacity-0 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100 sm:block">
              <span className="text-[9px] font-bold uppercase tracking-[0.22em] text-[#f0d6a5]">
                Explore title
              </span>
            </div>
          </div>

          <h3 className="mt-3 truncate text-[13px] font-semibold tracking-wide text-white transition-colors duration-300 group-hover:text-[#e4c58e] sm:text-sm">
            {item.title}
          </h3>

          <p className="mt-1 truncate text-[10px] tracking-wide text-[#85858c] sm:text-[11px]">
            {item.release_year ?? "Year unavailable"}
            <span className="mx-1.5 text-[#a98b58]">·</span>
            {(item.genre ?? []).slice(0, 2).join(" / ") || "Uncategorised"}
          </p>
        </button>

        <div className="mt-2.5">
          <WatchlistButton itemId={item.id} />
        </div>
      </article>
    );
  }

  function SectionHeading({
    eyebrow,
    title,
    description,
    count,
  }: {
    eyebrow: string;
    title: string;
    description: string;
    count?: number;
  }) {
    return (
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#c6a36a]">
            {eyebrow}
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            {title}
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-[#85858c]">
            {description}
          </p>
        </div>

        {count !== undefined && (
          <span className="rounded-full border border-white/[0.09] bg-white/[0.03] px-3 py-1.5 text-[11px] text-[#a4a4aa]">
            {count} titles
          </span>
        )}
      </div>
    );
  }

  return (
    <main className="min-h-screen overflow-hidden bg-[#090a0d] text-white selection:bg-[#c6a36a] selection:text-black">
      <style jsx global>{`
        html {
          scroll-behavior: smooth;
          background: #090a0d;
        }

        body {
          background: #090a0d;
        }

        * {
          scrollbar-width: thin;
          scrollbar-color: #65543a #111216;
        }

        ::-webkit-scrollbar {
          width: 7px;
          height: 7px;
        }

        ::-webkit-scrollbar-track {
          background: #111216;
        }

        ::-webkit-scrollbar-thumb {
          background: #65543a;
          border-radius: 20px;
        }

        @keyframes joshFadeUp {
          from {
            opacity: 0;
            transform: translateY(18px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        .josh-fade-up {
          animation: joshFadeUp 0.7s ease both;
        }

        .josh-card {
          animation: joshFadeUp 0.5s ease both;
        }

        .josh-glass {
          background: rgba(13, 14, 18, 0.78);
          backdrop-filter: blur(22px);
          -webkit-backdrop-filter: blur(22px);
        }
      `}</style>

      {/* NAVIGATION */}
      <header className="sticky top-0 z-50 border-b border-white/[0.07] bg-[#090a0d]/90 backdrop-blur-2xl">
        <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-4 px-5 py-4 sm:px-8 lg:px-12">
          <a
            href="#"
            aria-label="JoshFlixTech Home"
            className="group flex shrink-0 items-center transition-transform duration-300 hover:scale-[1.03]"
          >
            <img
              src="/joshflixtech-jft-logo.gif"
              alt="JoshFlixTech"
              className="h-11 w-auto max-w-[190px] object-contain sm:h-12"
            />
          </a>

<nav className="hidden items-center gap-7 text-[12px] font-medium tracking-wide text-[#b8b8bd] xl:flex">
  <a href="#" className="text-[#e4c58e]">Home</a>
  <a href="#movies" className="transition hover:text-[#e4c58e]">Movies</a>
  <a href="#series" className="transition hover:text-[#e4c58e]">Series</a>
  <a href="#categories" className="transition hover:text-[#e4c58e]">Discover</a>
  <a href="#continue-watching" className="transition hover:text-[#e4c58e]">Continue Watching</a>
  <a href="/subscribe" className="transition hover:text-[#e4c58e]">Plans</a>
</nav>
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => {
                setMobileSearch(!mobileSearch);
                setMobileMenu(false);
              }}
              aria-label="Toggle search"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/[0.1] bg-white/[0.035] text-lg text-[#dedee1] transition hover:border-[#c6a36a]/60 hover:text-[#e4c58e]"
            >
              ⌕
            </button>

            {accountLoading ? (
              <span className="hidden rounded-full border border-white/10 px-4 py-2 text-xs text-gray-400 sm:block">
                Checking...
              </span>
            ) : accountUser ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen(!profileMenuOpen)}
                  aria-expanded={profileMenuOpen}
                  aria-haspopup="menu"
                  className="flex items-center gap-2 rounded-full border border-[#c6a36a]/30 bg-[#c6a36a]/[0.08] py-1.5 pl-1.5 pr-3 transition hover:border-[#c6a36a]/60 hover:bg-[#c6a36a]/[0.15]"
                >
                  {activeProfile?.avatar_url ? (
                    <img
                      src={activeProfile.avatar_url}
                      alt={activeProfile.display_name}
                      className="h-8 w-8 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#e4c58e] to-[#a17d47] text-xs font-black text-[#17130d]">
                      {(activeProfile?.display_name || "J")
                        .charAt(0)
                        .toUpperCase()}
                    </span>
                  )}

                  <span className="hidden max-w-[110px] truncate text-xs font-semibold text-[#e4c58e] sm:block">
                    {viewingProfilesLoading
                      ? "Loading..."
                      : activeProfile?.display_name || "My Profile"}
                  </span>

                  <span className="text-[10px] text-[#c6a36a]">▼</span>
                </button>

                {profileMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-full z-[100] mt-3 w-72 overflow-hidden rounded-2xl border border-[#c6a36a]/20 bg-[#111217] shadow-2xl shadow-black/60"
                  >
                    <div className="border-b border-white/[0.07] px-4 py-3">
                      <p className="text-[9px] font-bold uppercase tracking-[0.25em] text-[#c6a36a]">
                        Your viewing profiles
                      </p>
                      <p className="mt-1 text-xs text-gray-500">
                        Switch between your profiles
                      </p>
                    </div>

                    <div className="max-h-64 overflow-y-auto p-2">
                      {profiles.map((profile) => (
                        <button
                          key={profile.id}
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            selectProfile(profile.id);
                            setProfileMenuOpen(false);
                          }}
                          className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition ${
                            activeProfile?.id === profile.id
                              ? "bg-[#c6a36a]/[0.12]"
                              : "hover:bg-white/[0.05]"
                          }`}
                        >
                          {profile.avatar_url ? (
                            <img
                              src={profile.avatar_url}
                              alt={profile.display_name}
                              className="h-10 w-10 rounded-full object-cover"
                            />
                          ) : (
                            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-[#e4c58e] to-[#a17d47] text-sm font-black text-[#17130d]">
                              {profile.display_name.charAt(0).toUpperCase()}
                            </span>
                          )}

                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-white">
                              {profile.display_name}
                            </span>
                            <span className="text-[10px] text-gray-500">
                              {profile.is_kids ? "Kids profile" : "Viewing profile"}
                            </span>
                          </span>

                          {activeProfile?.id === profile.id && (
                            <span className="text-sm text-[#d6b77d]">Ã¢Å“â€œ</span>
                          )}
                        </button>
                      ))}
                    </div>

                    <div className="border-t border-white/[0.07] p-2">
                      <a
                        href="/profiles"
                        onClick={() => setProfileMenuOpen(false)}
                        className="block rounded-lg px-3 py-3 text-xs font-semibold text-[#e4c58e] transition hover:bg-white/[0.05]"
                      >
                        View all profiles →
                      </a>

                      <a
                        href="/profiles/manage"
                        onClick={() => setProfileMenuOpen(false)}
                        className="block rounded-lg px-3 py-3 text-xs text-gray-300 transition hover:bg-white/[0.05] hover:text-white"
                      >
                        Manage profiles
                      </a>

                      <a
                        href="/profile"
                        onClick={() => setProfileMenuOpen(false)}
                        className="block rounded-lg px-3 py-3 text-xs text-gray-300 transition hover:bg-white/[0.05] hover:text-white"
                      >
                        Account settings
                      </a>

                      <a
                        href="/watchlist"
                        onClick={() => setProfileMenuOpen(false)}
                        className="block rounded-lg px-3 py-3 text-xs text-gray-300 transition hover:bg-white/[0.05] hover:text-white"
                      >
                        My watchlist
                      </a>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <a
                href="/login"
                className="rounded-full bg-gradient-to-r from-[#d9bd89] to-[#b9945c] px-5 py-2.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#17130d] shadow-lg shadow-[#c6a36a]/10 transition hover:-translate-y-0.5 hover:brightness-110"
              >
                Sign In
              </a>
            )}

            <button
              type="button"
              onClick={() => setMobileMenu(!mobileMenu)}
              aria-label="Toggle navigation"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/[0.1] text-lg text-white xl:hidden"
            >
              {mobileMenu ? "×" : "☰"}
            </button>
          </div>
        </div>

        {mobileSearch && (
          <div className="mx-auto max-w-[1500px] px-5 pb-4 sm:px-8 lg:px-12">
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg text-[#c6a36a]">
                ⌕
              </span>
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search movies and series..."
                autoFocus
                className="w-full rounded-full border border-[#c6a36a]/30 bg-[#17181d] py-3 pl-11 pr-5 text-sm text-white outline-none transition placeholder:text-[#77777e] focus:border-[#c6a36a]"
              />
            </div>
          </div>
        )}

        {/* MOBILE NAVIGATION */}
        {mobileMenu && (
          <div className="border-t border-white/[0.07] bg-[#101116] px-5 py-4 xl:hidden">
            <nav className="mx-auto flex max-w-[1500px] flex-col gap-1 sm:px-3">
              {[
                ["Home", "#"],
                ["Movies", "#movies"],
                ["TV Shows", "#series"],
                ["Discover", "#categories"],
                ["Continue Watching", "#continue-watching"],
                ["My Watchlist", "/watchlist"],
["Switch Profile", "/profiles"],
["Manage Profiles", "/profiles/manage"],
["Account Settings", "/profile"],
["Subscription Plans", "/subscribe"],
              ].map(([label, href]) => (
                <a
                  key={label}
                  href={href}
                  onClick={() => setMobileMenu(false)}
                  className="rounded-lg px-3 py-3 text-sm text-[#c5c5ca] transition hover:bg-white/[0.05] hover:text-[#e4c58e]"
                >
                  {label}
                </a>
              ))}
            </nav>
          </div>
        )}

        <div className="mx-auto hidden max-w-[1500px] px-8 pb-3 lg:block xl:hidden">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search movies and TV shows..."
            className="w-full rounded-full border border-white/10 bg-white/[0.035] px-5 py-2.5 text-xs text-white outline-none transition placeholder:text-[#77777e] focus:border-[#c6a36a]/60"
          />
        </div>
      </header>

      {/* PREMIUM CINEMATIC FEATURED HERO */}
      <section className="relative isolate flex min-h-[680px] items-center overflow-hidden bg-[#08090d] sm:min-h-[740px]">
        <div
          className="absolute inset-0 scale-[1.04] bg-cover bg-center transition-transform duration-[20000ms] ease-out hover:scale-100"
          style={{ backgroundImage: `url("${heroImage}")` }}
        />

        <div className="absolute inset-0 bg-gradient-to-r from-[#08090d] via-[#08090d]/85 to-[#08090d]/25" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#08090d] via-transparent to-[#08090d]/35" />
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[#08090d]/80" />

        <div className="pointer-events-none absolute -left-40 top-1/4 h-96 w-96 rounded-full bg-[#c6a36a]/10 blur-[130px]" />
        <div className="pointer-events-none absolute right-0 top-1/3 h-80 w-80 rounded-full bg-[#c6a36a]/10 blur-[120px]" />

        <div className="relative z-10 mx-auto w-full max-w-[1500px] px-5 pb-20 pt-32 sm:px-10 lg:px-16 lg:pb-28">
          <div className="max-w-3xl">
            <div className="josh-fade-up mb-7 inline-flex items-center gap-2 rounded-full border border-[#d6b77d]/30 bg-black/35 px-4 py-2 backdrop-blur-xl">
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#d6b77d]" />
              <span className="text-[10px] font-bold uppercase tracking-[0.28em] text-[#e4c58e] sm:text-xs">
                Your private cinema destination
              </span>
            </div>

            <div className="josh-fade-up mb-4 flex items-center gap-3">
              <span className="h-px w-10 bg-[#d6b77d]" />
              <span className="text-xs font-semibold uppercase tracking-[0.3em] text-[#d6b77d]">
                Featured collection
              </span>
            </div>

            <h1 className="josh-fade-up max-w-3xl text-5xl font-black leading-[0.98] tracking-[-0.045em] text-white sm:text-6xl md:text-7xl lg:text-[88px]">
              {featuredContent?.title || "Discover Your Next Favourite"}
            </h1>

            <div className="my-7 flex items-center gap-2">
              <span className="h-[3px] w-16 rounded-full bg-[#d6b77d]" />
              <span className="h-[3px] w-3 rounded-full bg-[#d6b77d]/50" />
              <span className="h-[3px] w-1 rounded-full bg-[#d6b77d]/25" />
            </div>

            <p className="josh-fade-up max-w-2xl text-sm leading-7 text-white/75 sm:text-base sm:leading-8 md:text-lg">
              {featuredContent?.description ||
                "Explore an exceptional collection of movies and television series. Your next unforgettable entertainment experience starts here."}
            </p>

            {featuredContent && (
              <div className="josh-fade-up mt-7 flex flex-wrap items-center gap-x-5 gap-y-3 text-xs font-medium text-white/70 sm:text-sm">
                {featuredContent.release_year && (
                  <span>{featuredContent.release_year}</span>
                )}

                {featuredContent.content_type && (
                  <span className="rounded-md border border-white/20 bg-white/10 px-3 py-1.5 uppercase tracking-wider">
                    {featuredContent.content_type === "tv_show" ? "TV Series" : "Movie"}
                  </span>
                )}

                {featuredContent.rating && (
                  <span className="flex items-center gap-1.5 text-[#e4c58e]">
                    <span>★</span>
                    {featuredContent.rating}
                  </span>
                )}

                {featuredContent.country && (
                  <span className="flex items-center gap-2">
                    {getCountryFlag(featuredContent.country)}
                    {featuredContent.country}
                  </span>
                )}

                {featuredContent.genre && featuredContent.genre.length > 0 && (
                  <span>
                    {featuredContent.genre.slice(0, 2).join(" • ")}
                  </span>
                )}
              </div>
            )}

            <div className="josh-fade-up mt-9 flex flex-col gap-4 sm:flex-row">
              <button
                type="button"
                onClick={() => featuredContent && openTitle(featuredContent)}
                disabled={!featuredContent}
                className="group inline-flex min-h-[54px] items-center justify-center gap-3 rounded-xl bg-gradient-to-r from-[#c6a36a] to-[#e4c58e] px-7 py-4 text-sm font-extrabold text-[#111] shadow-[0_10px_35px_rgba(198,163,106,0.2)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_15px_45px_rgba(198,163,106,0.35)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Explore featured title
                <span className="text-lg transition-transform duration-300 group-hover:translate-x-1">
                  →
                </span>
              </button>

              <a
                href="#movies"
                className="inline-flex min-h-[54px] items-center justify-center gap-3 rounded-xl border border-white/25 bg-white/[0.06] px-7 py-4 text-sm font-bold text-white backdrop-blur-xl transition-all duration-300 hover:-translate-y-1 hover:border-[#d6b77d]/70 hover:bg-white/10"
              >
                Browse collection
                <span className="text-[#d6b77d]">—</span>
              </a>
            </div>

            <div className="josh-fade-up mt-12 flex flex-wrap gap-8 border-t border-white/15 pt-7 sm:gap-12">
              <div>
                <p className="text-2xl font-black text-white sm:text-3xl">
                  {movies.length.toLocaleString()}
                </p>
                <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-white/45">
                  Movies
                </p>
              </div>

              <div>
                <p className="text-2xl font-black text-white sm:text-3xl">
                  {tvShows.length.toLocaleString()}
                </p>
                <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-white/45">
                  TV Series
                </p>
              </div>

              <div>
                <p className="text-2xl font-black text-[#d6b77d] sm:text-3xl">
                  {(movies.length + tvShows.length).toLocaleString()}
                </p>
                <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-white/45">
                  Total titles
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-24 bg-gradient-to-t from-[#08090d] to-transparent" />
      </section>

      {/* CONTINUE WATCHING */}
      <section
        id="continue-watching"
        className="scroll-mt-24 border-b border-white/[0.04] bg-[#0c0d11] py-8 sm:py-10"
      >
        <div className="mx-auto max-w-[1500px] px-5 sm:px-8 lg:px-12">
          <ContinueWatching />
        </div>
      </section>

      {/* DISCOVER AND CATEGORIES */}
      <section
        id="categories"
        className="mx-auto max-w-[1500px] scroll-mt-24 px-5 pb-5 pt-14 sm:px-8 sm:pt-16 lg:px-12"
      >
        <div className="mb-7">
          <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#c6a36a]">
            Curated for your mood
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Discover your next watch
          </h2>
          <p className="mt-2 text-sm text-[#85858c]">
            Explore the catalogue by genre and find a story worth your time.
          </p>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-3">
          {categories.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setCategory(item)}
              className={`shrink-0 rounded-full border px-5 py-2.5 text-[11px] font-semibold tracking-wide transition-all duration-300 ${
                category === item
                  ? "border-[#c6a36a] bg-[#c6a36a] text-[#15120c] shadow-[0_5px_20px_rgba(198,163,106,0.12)]"
                  : "border-white/[0.1] bg-white/[0.025] text-[#b8b8bd] hover:border-[#c6a36a]/50 hover:text-[#e4c58e]"
              }`}
            >
              {item}
            </button>
          ))}
        </div>
      </section>

      {/* MOVIES */}
      <section
        id="movies"
        className="mx-auto max-w-[1500px] scroll-mt-24 px-5 py-12 sm:px-8 lg:px-12"
      >
        <SectionHeading
          eyebrow="The movie collection"
          title="Movies worth your time"
          description="Explore stories, performances and cinematic worlds selected for your next movie night."
          count={filteredMovies.length}
        />

        {loading && (
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="animate-pulse">
                <div className="aspect-[2/3] rounded-[20px] bg-white/[0.06]" />
                <div className="mt-3 h-3 w-3/4 rounded bg-white/[0.07]" />
                <div className="mt-2 h-2 w-1/2 rounded bg-white/[0.05]" />
              </div>
            ))}
          </div>
        )}

        {!loading && error && (
          <div className="rounded-2xl border border-red-500/20 bg-red-500/[0.06] p-8 text-center text-sm text-red-300">
            {error}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="ml-3 underline underline-offset-4"
            >
              Reload
            </button>
          </div>
        )}

        {!loading && !error && filteredMovies.length > 0 && (
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-5 sm:gap-y-10 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {filteredMovies.map((movie, index) => (
              <MovieCard key={movie.id} item={movie} index={index} />
            ))}
          </div>
        )}

        {!loading && !error && filteredMovies.length === 0 && (
          <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] px-6 py-14 text-center">
            <span className="text-3xl text-[#c6a36a]">⌕</span>
            <p className="mt-4 text-sm font-semibold text-white">
              {movies.length === 0
                ? "No published movies are available yet."
                : "No movies match your search."}
            </p>
            <p className="mt-2 text-xs text-[#85858c]">
              Try another title or choose a different category.
            </p>
          </div>
        )}
      </section>

      {/* TV SHOWS */}
      <section
        id="series"
        className="mx-auto max-w-[1500px] scroll-mt-24 border-t border-white/[0.05] px-5 py-14 sm:px-8 lg:px-12"
      >
        <SectionHeading
          eyebrow="The series collection"
          title="Stories that keep unfolding"
          description="Find your next series and explore its seasons and episodes."
          count={filteredTvShows.length}
        />

        {loading && (
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="animate-pulse">
                <div className="aspect-[2/3] rounded-[20px] bg-white/[0.06]" />
                <div className="mt-3 h-3 w-3/4 rounded bg-white/[0.07]" />
                <div className="mt-2 h-2 w-1/2 rounded bg-white/[0.05]" />
              </div>
            ))}
          </div>
        )}

        {!loading && !error && filteredTvShows.length > 0 && (
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-5 sm:gap-y-10 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {filteredTvShows.map((show, index) => (
              <MovieCard key={show.id} item={show} index={index} />
            ))}
          </div>
        )}

        {!loading && !error && filteredTvShows.length === 0 && (
          <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] px-6 py-14 text-center">
            <span className="text-3xl text-[#c6a36a]">✓</span>
            <p className="mt-4 text-sm font-semibold text-white">
              {tvShows.length === 0
                ? "No published TV shows are available yet."
                : "No TV shows match your search."}
            </p>
            <p className="mt-2 text-xs text-[#85858c]">
              Try another title or choose a different category.
            </p>
          </div>
        )}

        {!loading && error && (
          <div className="rounded-2xl border border-red-500/20 bg-red-500/[0.06] p-8 text-center text-sm text-red-300">
            {error}
          </div>
        )}
      </section>

      {/* FOOTER */}
      <footer className="border-t border-[#c6a36a]/15 bg-[#07080a]">
        <div className="mx-auto max-w-[1500px] px-5 py-12 sm:px-8 lg:px-12">
          <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr]">
            <div>
              <a
                href="#"
                aria-label="JoshFlixTech Home"
                className="inline-flex items-center transition-transform duration-300 hover:scale-[1.03]"
              >
                <img
                  src="/joshflixtech-jft-logo.gif"
                  alt="JoshFlixTech"
                  className="h-12 w-auto max-w-[210px] object-contain"
                />
              </a>

              <p className="mt-5 max-w-sm text-sm leading-7 text-[#85858c]">
                A destination for remarkable movies, unforgettable series and
                stories that deserve to be experienced.
              </p>
              <p className="mt-5 text-[9px] font-semibold uppercase tracking-[0.3em] text-[#c6a36a]">
                The art of entertainment
              </p>
            </div>

            <div>
              <h3 className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#e4c58e]">
                Explore
              </h3>
<div className="mt-5 flex flex-col gap-3 text-sm text-[#85858c]">
  <a href="#movies" className="transition hover:text-[#e4c58e]">Movies</a>
  <a href="#series" className="transition hover:text-[#e4c58e]">TV Shows</a>
  <a href="#categories" className="transition hover:text-[#e4c58e]">Discover</a>
  <a href="#continue-watching" className="transition hover:text-[#e4c58e]">Continue Watching</a>
</div>
            </div>

            <div>
              <h3 className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#e4c58e]">
                Your account
              </h3>
              <div className="mt-5 flex flex-col gap-3 text-sm text-[#85858c]">
                <a href="/profiles" className="transition hover:text-[#e4c58e]">Switch Profile</a>
                <a href="/profiles/manage" className="transition hover:text-[#e4c58e]">Manage Profiles</a>
                <a href="/profile" className="transition hover:text-[#e4c58e]">Account Settings</a>
                <a href="/watchlist" className="transition hover:text-[#e4c58e]">My Watchlist</a>
                <a href="/login" className="transition hover:text-[#e4c58e]">Sign In</a>
              </div>
            </div>
          </div>

          <div className="mt-12 flex flex-col justify-between gap-4 border-t border-white/[0.07] pt-6 text-[10px] text-[#696970] sm:flex-row sm:items-center">
            <p>© 2026 Joshflixtech. All rights reserved.</p>
            <p className="uppercase tracking-[0.2em]">
              Entertainment. Discovery. Experience.
            </p>
          </div>
        </div>
      </footer>

      {/* PREMIUM MOVIE AND TV SHOW DETAILS */}
      {selectedMovie && (
        <div
          className="fixed inset-0 z-[100] overflow-y-auto bg-black/85 p-3 backdrop-blur-md sm:p-6"
          onClick={closeTitle}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="movie-details-title"
            className="relative mx-auto my-4 w-full max-w-5xl overflow-hidden rounded-[26px] border border-[#c6a36a]/25 bg-[#111217] shadow-[0_30px_100px_rgba(0,0,0,0.7)] sm:my-10"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={closeTitle}
              aria-label="Close details"
              className="absolute right-4 top-4 z-30 flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/65 text-2xl text-white backdrop-blur transition hover:border-[#c6a36a] hover:text-[#e4c58e]"
            >
              ×
            </button>

            {/* DETAIL HERO */}
            <div className="relative min-h-[260px] overflow-hidden sm:min-h-[390px]">
              {selectedMovie.backdrop_url ? (
                <img
                  src={selectedMovie.backdrop_url}
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover"
                />
              ) : selectedMovie.poster_url ? (
                <img
                  src={selectedMovie.poster_url}
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover opacity-35 blur-sm"
                />
              ) : (
                <div className="absolute inset-0 bg-gradient-to-br from-[#302516] via-[#171820] to-[#08090d]" />
              )}

              <div className="absolute inset-0 bg-gradient-to-t from-[#111217] via-[#111217]/50 to-black/20" />
              <div className="absolute inset-0 bg-gradient-to-r from-black/55 to-transparent" />

              <div className="relative flex min-h-[260px] items-end p-6 sm:min-h-[390px] sm:p-10">
                <div className="max-w-3xl">
                  <p className="mb-3 text-[9px] font-bold uppercase tracking-[0.3em] text-[#e4c58e]">
                    Joshflixtech /{" "}
                    {selectedMovie.content_type === "tv_show"
                      ? "Series spotlight"
                      : "Movie spotlight"}
                  </p>

                  <h2
                    id="movie-details-title"
                    className="text-3xl font-semibold leading-tight tracking-tight text-white sm:text-5xl"
                  >
                    {selectedMovie.title}
                  </h2>

                  <div className="mt-5 flex flex-wrap items-center gap-3 text-xs text-[#dedde0]">
                    {selectedMovie.release_year && (
                      <span>{selectedMovie.release_year}</span>
                    )}

                    {getCountryFlag(selectedMovie.country) && (
                      <span className="text-lg">
                        {getCountryFlag(selectedMovie.country)}
                      </span>
                    )}

                    {selectedMovie.rating !== null && (
                      <span className="rounded-full border border-[#c6a36a]/40 bg-black/40 px-3 py-1.5 font-semibold text-[#e4c58e]">
                        ★ {selectedMovie.rating.toFixed(1)}
                      </span>
                    )}

                    {(selectedMovie.genre ?? []).map((genre) => (
                      <span
                        key={genre}
                        className="rounded-full border border-white/20 bg-black/30 px-3 py-1.5"
                      >
                        {genre}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* DETAIL CONTENT */}
            <div className="grid gap-8 p-6 sm:grid-cols-[190px_1fr] sm:p-10">
              <div>
                {selectedMovie.poster_url ? (
                  <img
                    src={selectedMovie.poster_url}
                    alt={`${selectedMovie.title} poster`}
                    className="mx-auto w-40 rounded-2xl border border-white/10 object-cover shadow-2xl sm:w-full"
                  />
                ) : (
                  <div className="flex aspect-[2/3] items-center justify-center rounded-2xl border border-white/10 bg-white/5 p-4 text-center text-sm text-gray-500">
                    Poster unavailable
                  </div>
                )}

                <div className="mt-4">
                  <WatchlistButton itemId={selectedMovie.id} />
                </div>
              </div>

              <div>
                <p className="text-[9px] font-bold uppercase tracking-[0.3em] text-[#c6a36a]">
                  {selectedMovie.content_type === "tv_show"
                    ? "About this series"
                    : "About this movie"}
                </p>

                <p className="mt-4 whitespace-pre-line text-sm leading-7 text-[#c6c6cb]">
                  {selectedMovie.description ||
                    "A description for this title has not been added yet. Check back soon for more information."}
                </p>

                <div className="mt-7 grid gap-4 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 sm:grid-cols-2">
                  <div>
                    <p className="text-[9px] uppercase tracking-[0.2em] text-[#77777f]">
                      Release year
                    </p>
                    <p className="mt-2 text-sm font-semibold text-white">
                      {selectedMovie.release_year ?? "Not available"}
                    </p>
                  </div>

                  <div>
                    <p className="text-[9px] uppercase tracking-[0.2em] text-[#77777f]">
                      Rating
                    </p>
                    <p className="mt-2 text-sm font-semibold text-[#e4c58e]">
                      {selectedMovie.rating !== null
                        ? `★ ${selectedMovie.rating.toFixed(1)}`
                        : "Not rated"}
                    </p>
                  </div>

                  <div>
                    <p className="text-[9px] uppercase tracking-[0.2em] text-[#77777f]">
                      Country of origin
                    </p>
                    <p className="mt-2 text-xl">
                      {getCountryFlag(selectedMovie.country) || "—"}
                    </p>
                  </div>

                  <div className="sm:col-span-2">
                    <p className="text-[9px] uppercase tracking-[0.2em] text-[#77777f]">
                      Genres
                    </p>
                    <p className="mt-2 text-sm font-semibold text-white">
                      {(selectedMovie.genre ?? []).join(", ") || "Not available"}
                    </p>
                  </div>
                </div>

                {/* TV SEASONS AND EPISODES */}
                {selectedMovie.content_type === "tv_show" && (
                  <section className="mt-8 border-t border-white/[0.08] pt-7">
                    <div className="mb-5">
                      <p className="text-[9px] font-bold uppercase tracking-[0.3em] text-[#c6a36a]">
                        Explore the series
                      </p>
                      <h3 className="mt-2 text-2xl font-semibold text-white">
                        Seasons & Episodes
                      </h3>
                      <p className="mt-2 text-xs text-[#85858c]">
                        Choose a season to browse its episodes.
                      </p>
                    </div>

                    {seasonsLoading && (
                      <p className="py-5 text-sm text-gray-400">
                        Loading seasons...
                      </p>
                    )}

                    {seriesError && (
                      <p className="rounded-xl border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-300">
                        {seriesError}
                      </p>
                    )}

                    {!seasonsLoading && !seriesError && seasons.length === 0 && (
                      <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-5 text-sm text-[#85858c]">
                        No published seasons are available for this show yet.
                      </div>
                    )}

                    {seasons.length > 0 && (
                      <div className="flex flex-wrap gap-3">
                        {seasons.map((season) => (
                          <button
                            key={season.id}
                            type="button"
                            onClick={() => setSelectedSeason(season)}
                            className={`rounded-xl border px-5 py-3 text-left transition ${
                              selectedSeason?.id === season.id
                                ? "border-[#c6a36a] bg-[#c6a36a] text-[#17130d]"
                                : "border-white/[0.12] bg-white/[0.035] text-white hover:border-[#c6a36a]/60"
                            }`}
                          >
                            <span className="block text-sm font-semibold">
                              {season.title || `Season ${season.season_number}`}
                            </span>

                            {season.release_year && (
                              <span
                                className={`mt-1 block text-[10px] ${
                                  selectedSeason?.id === season.id
                                    ? "text-black/65"
                                    : "text-[#85858c]"
                                }`}
                              >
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
                          <h4 className="text-lg font-semibold text-white">
                            {selectedSeason.title ||
                              `Season ${selectedSeason.season_number}`}
                          </h4>

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedSeason(null);
                              setSelectedEpisode(null);
                            }}
                            className="text-xs font-semibold text-[#e4c58e] hover:underline"
                          >
                            Clear season
                          </button>
                        </div>

                        {episodesLoading && (
                          <p className="py-5 text-sm text-gray-400">
                            Loading episodes...
                          </p>
                        )}

                        {!episodesLoading &&
                          episodes.length === 0 &&
                          !seriesError && (
                            <p className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-5 text-sm text-[#85858c]">
                              No published episodes are available in this
                              season yet.
                            </p>
                          )}

                        <div className="space-y-3">
                          {episodes.map((episode) => (
                            <button
                              key={episode.id}
                              type="button"
                              onClick={() => setSelectedEpisode(episode)}
                              className={`flex w-full items-center gap-4 rounded-xl border p-3 text-left transition ${
                                selectedEpisode?.id === episode.id
                                  ? "border-[#c6a36a]/70 bg-[#c6a36a]/[0.08]"
                                  : "border-white/[0.08] bg-white/[0.025] hover:border-[#c6a36a]/50"
                              }`}
                            >
                              {episode.still_url ? (
                                <img
                                  src={episode.still_url}
                                  alt=""
                                  className="h-16 w-24 shrink-0 rounded-lg object-cover"
                                />
                              ) : (
                                <div className="flex h-16 w-24 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-lg text-[#c6a36a]">
                                  ▶
                                </div>
                              )}

                              <span className="min-w-0 flex-1">
                                <span className="block text-[9px] font-bold uppercase tracking-[0.2em] text-[#c6a36a]">
                                  Episode {episode.episode_number}
                                </span>

                                <span className="mt-1 block truncate text-sm font-semibold text-white">
                                  {episode.title}
                                </span>

                                {episode.duration_minutes && (
                                  <span className="mt-1 block text-[10px] text-[#85858c]">
                                    {episode.duration_minutes} minutes
                                  </span>
                                )}
                              </span>

                              <span className="text-xl text-[#77777f]">›</span>
                            </button>
                          ))}
                        </div>

                        {selectedEpisode && (
                          <div className="mt-5 rounded-2xl border border-[#c6a36a]/25 bg-[#c6a36a]/[0.045] p-5">
                            <p className="text-[9px] font-bold uppercase tracking-[0.25em] text-[#c6a36a]">
                              Episode details
                            </p>

                            <h5 className="mt-2 text-xl font-semibold text-white">
                              {selectedEpisode.title}
                            </h5>

                            <p className="mt-2 text-sm leading-6 text-[#c6c6cb]">
                              {selectedEpisode.description ||
                                "Episode description coming soon."}
                            </p>

                            <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-[#85858c]">
                              <span>Episode {selectedEpisode.episode_number}</span>
                              {selectedEpisode.duration_minutes && (
                                <span>
                                  · {selectedEpisode.duration_minutes} minutes
                                </span>
                              )}
                            </div>

                            <div className="mt-5 flex flex-wrap gap-3">
                              {selectedEpisode.video_url ||
                              selectedEpisode.video_path ? (
                                <a
                                  href={`/watch/${selectedEpisode.id}`}
                                  className="inline-flex rounded-full bg-gradient-to-r from-[#e1c590] to-[#b9945c] px-6 py-3 text-xs font-bold uppercase tracking-wide text-[#17130d] transition hover:brightness-110"
                                >
                                  ▶ Watch full episode
                                </a>
                              ) : (
                                <span className="rounded-full border border-white/15 px-5 py-3 text-xs text-[#85858c]">
                                  Full episode video coming soon
                                </span>
                              )}

                              {selectedEpisode.trailer_url && (
                                <a
                                  href={selectedEpisode.trailer_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex rounded-full border border-[#c6a36a]/50 px-5 py-3 text-xs font-semibold text-[#e4c58e] transition hover:bg-[#c6a36a]/10"
                                >
                                  Watch episode trailer —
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
{selectedMovie.content_type === "movie" && (
  <button
    type="button"
    onClick={() => void handleMovieDownload()}
    disabled={accountLoading || downloadLoading}
    className="inline-flex items-center justify-center rounded-full border border-[#c6a36a]/60 bg-[#c6a36a]/10 px-6 py-3 text-xs font-bold uppercase tracking-wide text-[#e4c58e] transition hover:bg-[#c6a36a]/20 disabled:cursor-not-allowed disabled:opacity-50"
  >
    {accountLoading
      ? "Checking account..."
      : downloadLoading
        ? "Preparing download..."
        : accountUser
          ? "Download Movie"
          : "Sign in to Download"}
  </button>
)}

{downloadError && selectedMovie.content_type === "movie" && (
  <p className="w-full text-xs text-amber-300" role="status">
    {downloadError}
  </p>
)}
                  {selectedMovie.trailer_url ? (
                    <a
                      href={selectedMovie.trailer_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center rounded-full bg-gradient-to-r from-[#e1c590] to-[#b9945c] px-6 py-3 text-xs font-bold uppercase tracking-wide text-[#17130d] transition hover:brightness-110"
                    >
                      Watch trailer —
                    </a>
                  ) : (
                    <span className="rounded-full border border-white/15 px-5 py-3 text-xs text-[#85858c]">
                      Trailer coming soon
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={closeTitle}
                    className="rounded-full border border-white/20 px-6 py-3 text-xs font-semibold text-white transition hover:border-[#c6a36a] hover:text-[#e4c58e]"
                  >
                    Close details
                  </button>
                </div>

                <p className="mt-5 text-[10px] leading-5 text-[#77777f]">
                  Streaming and download options will be available where
                  licensed playback content is provided.
                </p>
              </div>
            </div>

            {/* REVIEWS */}
            <div className="border-t border-white/[0.07] px-6 py-8 sm:px-10">
              <Reviews catalogueId={selectedMovie.id} />
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

