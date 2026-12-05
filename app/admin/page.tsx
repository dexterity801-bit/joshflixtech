
"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { User } from "@supabase/supabase-js";

type CatalogueItem = {
  id: string;
  title: string;
  content_type: "movie" | "tv_show";
  release_year: number | null;
  status: "draft" | "published";
  created_at: string;
};

type ViewState = "checking" | "signed-out" | "not-admin" | "dashboard";

const emptyMovieForm = {
  title: "",
  slug: "",
  description: "",
  release_year: "",
  rating: "",
  genre: "",
  poster_url: "",
  backdrop_url: "",
  trailer_url: "",
  status: "draft" as "draft" | "published",
};

function makeSlug(value: string) {
  return value
    .toLowerCase()
    .trim()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export default function AdminPage() {
  const [view, setView] = useState<ViewState>("checking");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"error" | "success">("error");
  const [busy, setBusy] = useState(false);
  const [items, setItems] = useState<CatalogueItem[]>([]);
  const [itemsLoading, setItemsLoading] = useState(false);
  const [adminEmail, setAdminEmail] = useState("");
  const [showMovieForm, setShowMovieForm] = useState(false);
  const [editingMovieId, setEditingMovieId] = useState<string | null>(null);
  const [movieForm, setMovieForm] = useState(emptyMovieForm);

  const loadCatalogue = useCallback(async () => {
    setItemsLoading(true);

    const { data, error } = await supabase
      .from("catalogue")
      .select("id, title, content_type, release_year, status, created_at")
      .order("created_at", { ascending: false });

    if (error) {
      setMessage(`Could not load catalogue: ${error.message}`);
      setMessageType("error");
      setItems([]);
    } else {
      setItems((data ?? []) as CatalogueItem[]);
    }

    setItemsLoading(false);
  }, []);

  const verifyUser = useCallback(async (user: User | null) => {
    if (!user) {
      setAdminEmail("");
      setView("signed-out");
      return;
    }

    const { data, error } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .maybeSingle();

    if (error || data?.role !== "admin") {
      setAdminEmail("");
      setView("not-admin");
      return;
    }

    setAdminEmail(user.email ?? "Administrator");
    setView("dashboard");
    await loadCatalogue();
  }, [loadCatalogue]);

  useEffect(() => {
    let active = true;

    const initialise = async () => {
      const { data } = await supabase.auth.getSession();
      if (active) await verifyUser(data.session?.user ?? null);
    };

    void initialise();

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (active) void verifyUser(session?.user ?? null);
      }
    );

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [verifyUser]);

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) {
      setMessage(error.message);
      setMessageType("error");
      setBusy(false);
      return;
    }

    await verifyUser(data.user);
    setPassword("");
    setBusy(false);
  };

  const handleLogout = async () => {
    setBusy(true);

    const { error } = await supabase.auth.signOut();

    if (error) {
      setMessage(error.message);
      setMessageType("error");
    }

    setBusy(false);
  };

  const handleMovieTitleChange = (value: string) => {
    setMovieForm((current) => ({
      ...current,
      title: value,
      slug: makeSlug(value),
    }));
  };

  const handleCreateMovie = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");

    const title = movieForm.title.trim();
    const slug = makeSlug(movieForm.slug);

    const releaseYear = movieForm.release_year.trim()
      ? Number(movieForm.release_year)
      : null;

    const rating = movieForm.rating.trim()
      ? Number(movieForm.rating)
      : null;

    if (!title || !slug) {
      setMessage("Please enter a movie title and a valid URL slug.");
      setMessageType("error");
      setBusy(false);
      return;
    }

    if (
      releaseYear !== null &&
      (!Number.isInteger(releaseYear) ||
        releaseYear < 1888 ||
        releaseYear > 2100)
    ) {
      setMessage("Enter a valid release year between 1888 and 2100.");
      setMessageType("error");
      setBusy(false);
      return;
    }

    if (
      rating !== null &&
      (!Number.isFinite(rating) || rating < 0 || rating > 10)
    ) {
      setMessage("Rating must be a number between 0 and 10.");
      setMessageType("error");
      setBusy(false);
      return;
    }

    const genres = movieForm.genre
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    const movieData = {
      title,
      slug,
      description: movieForm.description.trim() || null,
      content_type: "movie" as const,
      genre: genres,
      release_year: releaseYear,
      rating,
      poster_url: movieForm.poster_url.trim() || null,
      backdrop_url: movieForm.backdrop_url.trim() || null,
      trailer_url: movieForm.trailer_url.trim() || null,
      status: movieForm.status,
    };

    const result = editingMovieId
      ? await supabase
          .from("catalogue")
          .update(movieData)
          .eq("id", editingMovieId)
      : await supabase.from("catalogue").insert(movieData);

    const { error } = result;

    if (error) {
      setMessage(
        error.code === "23505"
          ? "That URL slug is already in use. Change the slug and try again."
          : `Could not add movie: ${error.message}`
      );
      setMessageType("error");
      setBusy(false);
      return;
    }

    const wasEditing = Boolean(editingMovieId);

    setMovieForm(emptyMovieForm);
    setEditingMovieId(null);
    setShowMovieForm(false);

    setMessage(
      wasEditing
        ? `${title} was updated successfully.`
        : `${title} was added to your catalogue successfully.`
    );

    setMessageType("success");
    await loadCatalogue();
    setBusy(false);
  };

  const handleEditMovie = async (id: string) => {
    setBusy(true);
    setMessage("");

    const { data, error } = await supabase
      .from("catalogue")
      .select(
        "id, title, slug, description, genre, release_year, rating, poster_url, backdrop_url, trailer_url, status, content_type"
      )
      .eq("id", id)
      .eq("content_type", "movie")
      .single();

    if (error || !data) {
      setMessage(
        `Could not load movie for editing: ${
          error?.message ?? "Record not found."
        }`
      );
      setMessageType("error");
      setBusy(false);
      return;
    }

    setMovieForm({
      title: data.title ?? "",
      slug: data.slug ?? "",
      description: data.description ?? "",
      release_year:
        data.release_year == null ? "" : String(data.release_year),
      rating: data.rating == null ? "" : String(data.rating),
      genre: Array.isArray(data.genre) ? data.genre.join(", ") : "",
      poster_url: data.poster_url ?? "",
      backdrop_url: data.backdrop_url ?? "",
      trailer_url: data.trailer_url ?? "",
      status: data.status === "published" ? "published" : "draft",
    });

    setEditingMovieId(id);
    setShowMovieForm(true);
    setBusy(false);

    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDeleteMovie = async (item: CatalogueItem) => {
    const confirmed = window.confirm(
      `Delete "${item.title}" permanently? This cannot be undone.`
    );

    if (!confirmed) return;

    setBusy(true);
    setMessage("");

    const { error } = await supabase
      .from("catalogue")
      .delete()
      .eq("id", item.id)
      .eq("content_type", "movie");

    if (error) {
      setMessage(`Could not delete movie: ${error.message}`);
      setMessageType("error");
    } else {
      setMessage(`${item.title} was deleted from your catalogue.`);
      setMessageType("success");

      if (editingMovieId === item.id) {
        setEditingMovieId(null);
        setShowMovieForm(false);
        setMovieForm(emptyMovieForm);
      }

      await loadCatalogue();
    }

    setBusy(false);
  };

  const publishedCount = items.filter(
    (item) => item.status === "published"
  ).length;

  const movieCount = items.filter(
    (item) => item.content_type === "movie"
  ).length;

  const showCount = items.filter(
    (item) => item.content_type === "tv_show"
  ).length;

  const inputClass =
    "w-full rounded-xl border border-white/15 bg-black/30 px-4 py-3 text-sm text-white outline-none transition placeholder:text-gray-600 focus:border-[#d6aa55]";

  const labelClass =
    "mb-2 block text-sm font-semibold text-gray-300";

  return (
    <main className="min-h-screen bg-[#08090d] text-white">
      <header className="border-b border-white/10 bg-[#08090d]/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5">
          <a href="/" className="text-xl font-black tracking-tight">
            JOSHFLIX<span className="text-[#d6aa55]">TECH</span>
            <span className="ml-3 text-xs font-semibold uppercase tracking-[0.2em] text-gray-500">
              Admin
            </span>
          </a>

          {view === "dashboard" && (
            <button
              onClick={handleLogout}
              disabled={busy}
              className="rounded-full border border-white/20 px-4 py-2 text-sm font-semibold transition hover:border-[#d6aa55] hover:text-[#e7bc70] disabled:opacity-50"
            >
              {busy ? "Please wait..." : "Sign out"}
            </button>
          )}
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-10 sm:py-14">
        {view === "checking" && (
          <div className="py-24 text-center text-gray-400">
            Checking administrator access...
          </div>
        )}

        {view === "signed-out" && (
          <div className="mx-auto max-w-md rounded-3xl border border-[#d6aa55]/25 bg-[#111219] p-7 shadow-2xl sm:p-9">
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-[#d6aa55]">
              Private area
            </p>

            <h1 className="mt-3 text-3xl font-black">
              Administrator sign in
            </h1>

            <p className="mt-3 text-sm leading-6 text-gray-400">
              Sign in with the administrator account you created in Supabase.
            </p>

            <form onSubmit={handleLogin} className="mt-8 space-y-5">
              <div>
                <label htmlFor="admin-email" className={labelClass}>
                  Email address
                </label>

                <input
                  id="admin-email"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className={inputClass}
                  placeholder="admin@example.com"
                />
              </div>

              <div>
                <label htmlFor="admin-password" className={labelClass}>
                  Password
                </label>

                <input
                  id="admin-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className={inputClass}
                  placeholder="Your password"
                />
              </div>

              {message && (
                <p
                  role="alert"
                  className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300"
                >
                  {message}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-full bg-[#d6aa55] px-6 py-3.5 font-bold text-black transition hover:bg-[#edc77d] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? "Signing in..." : "Sign in to dashboard"}
              </button>
            </form>

            <a
              href="/"
              className="mt-6 inline-block text-sm text-gray-500 transition hover:text-[#e7bc70]"
            >
              ← Return to Joshflixtech
            </a>
          </div>
        )}

        {view === "not-admin" && (
          <div className="mx-auto max-w-xl rounded-3xl border border-red-500/20 bg-[#111219] p-8 text-center">
            <h1 className="text-2xl font-black">
              Administrator access required
            </h1>

            <p className="mt-3 text-sm leading-6 text-gray-400">
              This signed-in account does not have the administrator role.
              Sign out and use the authorised account, or ask the project
              owner to verify its role in Supabase.
            </p>

            {message && (
              <p className="mt-4 text-sm text-red-300">{message}</p>
            )}

            <button
              onClick={handleLogout}
              disabled={busy}
              className="mt-6 rounded-full bg-[#d6aa55] px-6 py-3 font-bold text-black"
            >
              Sign out
            </button>
          </div>
        )}

        {view === "dashboard" && (
          <>
            <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.3em] text-[#d6aa55]">
                  Control centre
                </p>

                <h1 className="mt-2 text-3xl font-black sm:text-4xl">
                  Admin Dashboard
                </h1>

                <p className="mt-2 text-sm text-gray-400">
                  Signed in as {adminEmail}
                </p>
              </div>

              <a
                href="/"
                className="text-sm font-semibold text-[#e7bc70] transition hover:text-white"
              >
                View public website ↗
              </a>
            </div>

            {message && (
              <p
                role="status"
                className={`mt-6 rounded-xl border p-4 text-sm ${
                  messageType === "success"
                    ? "border-emerald-500/20 bg-emerald-500/5 text-emerald-300"
                    : "border-red-500/20 bg-red-500/5 text-red-300"
                }`}
              >
                {message}
              </p>
            )}

            <section className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: "Total catalogue", value: items.length },
                { label: "Movies", value: movieCount },
                { label: "TV shows", value: showCount },
                { label: "Published titles", value: publishedCount },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl border border-white/10 bg-[#111219] p-5"
                >
                  <p className="text-sm text-gray-400">{stat.label}</p>
                  <p className="mt-2 text-3xl font-black text-[#e7bc70]">
                    {stat.value}
                  </p>
                </div>
              ))}
            </section>

            <section className="mt-10 rounded-2xl border border-[#d6aa55]/30 bg-[#111219] p-6 sm:p-8">
              <p className="text-xs font-bold uppercase tracking-[0.25em] text-[#d6aa55]">
                Series control centre
              </p>

              <h2 className="mt-2 text-2xl font-black">
                TV Series Management
              </h2>

              <p className="mt-2 max-w-xl text-sm leading-6 text-gray-400">
                Manage your TV shows, seasons, episodes, trailers and full
                episode video links.
              </p>

              <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <a
                  href="/admin/seasons"
                  className="group rounded-xl border border-[#d6aa55]/40 bg-black/20 p-5 transition hover:border-[#d6aa55] hover:bg-[#d6aa55]/10"
                >
                  <p className="text-lg font-bold text-[#e7bc70]">
                    Season Manager →
                  </p>

                  <p className="mt-2 text-sm text-gray-400">
                    Create, edit and organise seasons for your TV shows.
                  </p>
                </a>

                <a
                  href="/admin/episodes"
                  className="group rounded-xl border border-[#d6aa55]/40 bg-black/20 p-5 transition hover:border-[#d6aa55] hover:bg-[#d6aa55]/10"
                >
                  <p className="text-lg font-bold text-[#e7bc70]">
                    Episode Manager →
                  </p>

                  <p className="mt-2 text-sm text-gray-400">
                    Add and manage episode details, trailers and full video links.
                  </p>
                </a>

                <a
                  href="/admin/media"
                  className="group rounded-xl border border-[#d6aa55]/40 bg-black/20 p-5 transition hover:border-[#d6aa55] hover:bg-[#d6aa55]/10"
                >
                  <p className="text-lg font-bold text-[#e7bc70]">
                    Media Library →
                  </p>

                  <p className="mt-2 text-sm text-gray-400">
                    Upload, preview and manage movie posters, thumbnails and videos.
                  </p>
                </a>
              </div>

              <div className="mt-5 rounded-xl border border-white/10 bg-black/20 p-4">
                <p className="text-2xl font-black text-[#e7bc70]">
                  {showCount}
                </p>
                <p className="mt-1 text-sm text-gray-400">
                  TV shows in catalogue
                </p>
              </div>
            </section>

            <section className="mt-8 rounded-2xl border border-white/10 bg-[#111219] p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold">Movie management</h2>
                  <p className="mt-1 text-sm text-gray-500">
                    Add a movie to your Joshflixtech catalogue.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowMovieForm((current) => !current);
                    setMessage("");
                  }}
                  className="rounded-full bg-[#d6aa55] px-5 py-2.5 text-sm font-bold text-black transition hover:bg-[#edc77d]"
                >
                  {showMovieForm ? "Close form" : "+ Add New Movie"}
                </button>
              </div>

              {showMovieForm && (
                <form
                  onSubmit={handleCreateMovie}
                  className="mt-7 space-y-5 border-t border-white/10 pt-6"
                >
                  <h3 className="text-lg font-bold">
                    {editingMovieId ? "Edit Movie Details" : "Add Movie Details"}
                  </h3>

                  <div className="grid gap-5 sm:grid-cols-2">
                    <div>
                      <label htmlFor="movie-title" className={labelClass}>
                        Movie title *
                      </label>

                      <input
                        id="movie-title"
                        required
                        maxLength={180}
                        value={movieForm.title}
                        onChange={(event) =>
                          handleMovieTitleChange(event.target.value)
                        }
                        className={inputClass}
                        placeholder="e.g. The Matrix"
                      />
                    </div>

                    <div>
                      <label htmlFor="movie-slug" className={labelClass}>
                        URL slug *
                      </label>

                      <input
                        id="movie-slug"
                        required
                        maxLength={180}
                        value={movieForm.slug}
                        onChange={(event) =>
                          setMovieForm((current) => ({
                            ...current,
                            slug: event.target.value,
                          }))
                        }
                        className={inputClass}
                        placeholder="the-matrix"
                      />

                      <p className="mt-1 text-xs text-gray-500">
                        Generated from the title; you can edit it.
                      </p>
                    </div>

                    <div>
                      <label htmlFor="movie-year" className={labelClass}>
                        Release year
                      </label>

                      <input
                        id="movie-year"
                        type="number"
                        min="1888"
                        max="2100"
                        value={movieForm.release_year}
                        onChange={(event) =>
                          setMovieForm((current) => ({
                            ...current,
                            release_year: event.target.value,
                          }))
                        }
                        className={inputClass}
                        placeholder="2024"
                      />
                    </div>

                    <div>
                      <label htmlFor="movie-rating" className={labelClass}>
                        Rating (0–10)
                      </label>

                      <input
                        id="movie-rating"
                        type="number"
                        min="0"
                        max="10"
                        step="0.1"
                        value={movieForm.rating}
                        onChange={(event) =>
                          setMovieForm((current) => ({
                            ...current,
                            rating: event.target.value,
                          }))
                        }
                        className={inputClass}
                        placeholder="8.5"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label htmlFor="movie-description" className={labelClass}>
                        Description
                      </label>

                      <textarea
                        id="movie-description"
                        rows={4}
                        maxLength={5000}
                        value={movieForm.description}
                        onChange={(event) =>
                          setMovieForm((current) => ({
                            ...current,
                            description: event.target.value,
                          }))
                        }
                        className={inputClass}
                        placeholder="Write a short movie description..."
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label htmlFor="movie-genres" className={labelClass}>
                        Genres
                      </label>

                      <input
                        id="movie-genres"
                        value={movieForm.genre}
                        onChange={(event) =>
                          setMovieForm((current) => ({
                            ...current,
                            genre: event.target.value,
                          }))
                        }
                        className={inputClass}
                        placeholder="Action, Sci-Fi, Drama"
                      />

                      <p className="mt-1 text-xs text-gray-500">
                        Separate each genre with a comma.
                      </p>
                    </div>

                    <div className="sm:col-span-2">
                      <label htmlFor="movie-poster" className={labelClass}>
                        Poster image URL
                      </label>

                      <input
                        id="movie-poster"
                        type="url"
                        value={movieForm.poster_url}
                        onChange={(event) =>
                          setMovieForm((current) => ({
                            ...current,
                            poster_url: event.target.value,
                          }))
                        }
                        className={inputClass}
                        placeholder="https://example.com/poster.jpg"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label htmlFor="movie-backdrop" className={labelClass}>
                        Backdrop image URL
                      </label>

                      <input
                        id="movie-backdrop"
                        type="url"
                        value={movieForm.backdrop_url}
                        onChange={(event) =>
                          setMovieForm((current) => ({
                            ...current,
                            backdrop_url: event.target.value,
                          }))
                        }
                        className={inputClass}
                        placeholder="https://example.com/backdrop.jpg"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label htmlFor="movie-trailer" className={labelClass}>
                        Trailer URL
                      </label>

                      <input
                        id="movie-trailer"
                        type="url"
                        value={movieForm.trailer_url}
                        onChange={(event) =>
                          setMovieForm((current) => ({
                            ...current,
                            trailer_url: event.target.value,
                          }))
                        }
                        className={inputClass}
                        placeholder="https://..."
                      />
                    </div>

                    <div>
                      <label htmlFor="movie-status" className={labelClass}>
                        Publication status
                      </label>

                      <select
                        id="movie-status"
                        value={movieForm.status}
                        onChange={(event) =>
                          setMovieForm((current) => ({
                            ...current,
                            status: event.target.value as "draft" | "published",
                          }))
                        }
                        className={inputClass}
                      >
                        <option value="draft">Draft</option>
                        <option value="published">Published</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 border-t border-white/10 pt-5">
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-full bg-[#d6aa55] px-7 py-3 font-bold text-black transition hover:bg-[#edc77d] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {busy
                        ? "Saving movie..."
                        : editingMovieId
                          ? "Update Movie"
                          : "Save Movie"}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMovieForm(emptyMovieForm);
                        setEditingMovieId(null);
                        setShowMovieForm(false);
                      }}
                      disabled={busy}
                      className="rounded-full border border-white/20 px-6 py-3 text-sm font-semibold text-white transition hover:border-[#d6aa55] disabled:opacity-50"
                    >
                      Cancel
                    </button>

                    <p className="text-xs text-gray-500">
                      Fields marked * are required. Only add content and
                      images you have permission to use.
                    </p>
                  </div>
                </form>
              )}
            </section>

            <section className="mt-8 overflow-hidden rounded-2xl border border-white/10 bg-[#111219]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-5 sm:px-6">
                <div>
                  <h2 className="text-xl font-bold">Content catalogue</h2>
                  <p className="mt-1 text-sm text-gray-500">
                    Your current movies and TV shows
                  </p>
                </div>

                <button
                  onClick={() => void loadCatalogue()}
                  disabled={itemsLoading}
                  className="rounded-full border border-white/20 px-4 py-2 text-sm font-semibold transition hover:border-[#d6aa55] hover:text-[#e7bc70] disabled:opacity-50"
                >
                  {itemsLoading ? "Refreshing..." : "Refresh"}
                </button>
              </div>

              {itemsLoading ? (
                <p className="p-8 text-center text-gray-400">
                  Loading catalogue...
                </p>
              ) : items.length === 0 ? (
                <p className="p-8 text-center text-gray-400">
                  No catalogue records found.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[620px] text-left text-sm">
                    <thead className="bg-white/[0.03] text-xs uppercase tracking-wider text-gray-500">
                      <tr>
                        <th className="px-5 py-4 font-semibold sm:px-6">Title</th>
                        <th className="px-5 py-4 font-semibold">Type</th>
                        <th className="px-5 py-4 font-semibold">Year</th>
                        <th className="px-5 py-4 font-semibold">Status</th>
                        <th className="px-5 py-4 font-semibold">Actions</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-white/5">
                      {items.map((item) => (
                        <tr
                          key={item.id}
                          className="transition hover:bg-white/[0.025]"
                        >
                          <td className="px-5 py-4 font-semibold sm:px-6">
                            {item.title}
                          </td>

                          <td className="px-5 py-4 text-gray-400">
                            {item.content_type === "tv_show"
                              ? "TV show"
                              : "Movie"}
                          </td>

                          <td className="px-5 py-4 text-gray-400">
                            {item.release_year ?? "—"}
                          </td>

                          <td className="px-5 py-4">
                            <span
                              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                                item.status === "published"
                                  ? "bg-emerald-500/10 text-emerald-300"
                                  : "bg-amber-500/10 text-amber-300"
                              }`}
                            >
                              {item.status}
                            </span>
                          </td>

                          <td className="px-5 py-4">
                            {item.content_type === "movie" ? (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => void handleEditMovie(item.id)}
                                  disabled={busy}
                                  className="rounded-full border border-[#d6aa55]/50 px-3 py-1.5 text-xs font-semibold text-[#e7bc70] transition hover:bg-[#d6aa55]/10 disabled:opacity-50"
                                >
                                  Edit
                                </button>

                                <button
                                  type="button"
                                  onClick={() => void handleDeleteMovie(item)}
                                  disabled={busy}
                                  className="rounded-full border border-red-500/40 px-3 py-1.5 text-xs font-semibold text-red-300 transition hover:bg-red-500/10 disabled:opacity-50"
                                >
                                  Delete
                                </button>
                              </div>
                            ) : (
                              <div className="flex flex-wrap gap-2">
                                <a
                                  href="/admin/seasons"
                                  className="inline-flex rounded-full border border-[#d6aa55]/50 px-3 py-1.5 text-xs font-semibold text-[#e7bc70] transition hover:bg-[#d6aa55]/10"
                                >
                                  Seasons →
                                </a>

                                <a
                                  href="/admin/episodes"
                                  className="inline-flex rounded-full border border-[#d6aa55]/50 px-3 py-1.5 text-xs font-semibold text-[#e7bc70] transition hover:bg-[#d6aa55]/10"
                                >
                                  Episodes →
                                </a>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
