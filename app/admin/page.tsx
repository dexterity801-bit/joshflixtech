
"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { User } from "@supabase/supabase-js";

type CatalogueItem = {
  id: string;
  title: string;
  content_type: "movie" | "tv_show";
  release_year: number | null;
  country: string | null;
  status: "draft" | "published";
  is_featured: boolean;
  is_premium: boolean;
  created_at: string;
};

type ViewState = "checking" | "signed-out" | "not-admin" | "dashboard";

type ContentForm = {
  title: string;
  slug: string;
  description: string;
  release_year: string;
  country: string;
  rating: string;
  genre: string;
  poster_url: string;
  backdrop_url: string;
  trailer_url: string;
  video_url: string;
  video_path: string;
  download_url: string;
  status: "draft" | "published";
  is_premium: "true" | "false";
};

const countryOptions = [
  { code: "NG", name: "Nigeria", flag: "" },
  { code: "US", name: "United States", flag: "" },
  { code: "GB", name: "United Kingdom", flag: "" },
  { code: "KR", name: "South Korea", flag: "" },
  { code: "IN", name: "India", flag: "" },
  { code: "CA", name: "Canada", flag: "" },
  { code: "GH", name: "Ghana", flag: "" },
  { code: "ZA", name: "South Africa", flag: "" },
  { code: "JP", name: "Japan", flag: "" },
  { code: "CN", name: "China", flag: "" },
  { code: "FR", name: "France", flag: "" },
  { code: "DE", name: "Germany", flag: "" },
  { code: "ES", name: "Spain", flag: "" },
  { code: "IT", name: "Italy", flag: "" },
  { code: "AU", name: "Australia", flag: "" },
  { code: "BR", name: "Brazil", flag: "" },
  { code: "MX", name: "Mexico", flag: "" },
  { code: "TR", name: "Turkey", flag: "" },
  { code: "PH", name: "Philippines", flag: "" },
  { code: "TH", name: "Thailand", flag: "" },
];

function getCountryLabel(code: string | null) {
  if (!code) return "Not specified";
  const country = countryOptions.find((item) => item.code === code);
  return country ? country.name : code;
}

const emptyMovieForm: ContentForm = {
  title: "",
  slug: "",
  description: "",
  release_year: "",
  country: "",
  rating: "",
  genre: "",
  poster_url: "",
  backdrop_url: "",
  trailer_url: "",
  video_url: "",
  video_path: "",
  download_url: "",
  status: "draft",
  is_premium: "false",
};

const emptyTvShowForm: ContentForm = {
  ...emptyMovieForm,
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
  const [movieForm, setMovieForm] = useState<ContentForm>(emptyMovieForm);
 const [movieVideoFile, setMovieVideoFile] = useState<File | null>(null);
const [movieVideoPath, setMovieVideoPath] = useState("");
const [movieUploadStatus, setMovieUploadStatus] = useState("");
  const [showTvShowForm, setShowTvShowForm] = useState(false);
  const [editingTvShowId, setEditingTvShowId] = useState<string | null>(null);
  const [tvShowForm, setTvShowForm] = useState<ContentForm>(emptyTvShowForm);

  const [featuredId, setFeaturedId] = useState("");
  const [featuredLoading, setFeaturedLoading] = useState(false);
  const [featuredSaving, setFeaturedSaving] = useState(false);

  const loadCatalogue = useCallback(async () => {
    setItemsLoading(true);
    setFeaturedLoading(true);

    const { data, error } = await supabase
      .from("catalogue")
      .select(
        "id, title, content_type, release_year, country, status, is_featured, is_premium, created_at"
      )
      .order("created_at", { ascending: false });

    if (error) {
      setMessage(`Could not load catalogue: ${error.message}`);
      setMessageType("error");
      setItems([]);
      setFeaturedId("");
    } else {
      const catalogue = (data ?? []) as CatalogueItem[];
      setItems(catalogue);

      const currentFeatured = catalogue.find(
        (item) => item.is_featured && item.status === "published"
      );

      setFeaturedId(currentFeatured?.id ?? "");
    }

    setItemsLoading(false);
    setFeaturedLoading(false);
  }, []);

  const verifyUser = useCallback(
    async (user: User | null) => {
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
    },
    [loadCatalogue]
  );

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

  const handleTvShowTitleChange = (value: string) => {
    setTvShowForm((current) => ({
      ...current,
      title: value,
      slug: makeSlug(value),
    }));
  };

  const recordAdminActivity = async (
    action: string,
    description: string,
    targetId: string,
    targetType: "movie" | "tv_show" = "movie"
  ) => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        console.error("Activity log skipped: no active admin session.");
        return;
      }

      const response = await fetch("/api/admin/activity-logs", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          action,
          target_type: targetType,
          target_id: targetId,
          description,
        }),
      });

      if (!response.ok) {
        console.error(
          "Could not record admin activity:",
          await response.text()
        );
      }
    } catch (error) {
      console.error("ADMIN ACTIVITY ERROR:", error);
    }
  };

  const handleSaveFeatured = async () => {
    if (!featuredId) {
      setMessage("Please select a published movie or TV show first.");
      setMessageType("error");
      return;
    }

    const selectedItem = items.find(
      (item) => item.id === featuredId && item.status === "published"
    );

    if (!selectedItem) {
      setMessage("The selected title is not published. Choose a published title.");
      setMessageType("error");
      return;
    }

    setFeaturedSaving(true);
    setMessage("");

    const { error: clearError } = await supabase
      .from("catalogue")
      .update({ is_featured: false })
      .eq("is_featured", true);

    if (clearError) {
      setMessage(`Could not update featured title: ${clearError.message}`);
      setMessageType("error");
      setFeaturedSaving(false);
      return;
    }

    const { error: saveError } = await supabase
      .from("catalogue")
      .update({ is_featured: true })
      .eq("id", selectedItem.id)
      .eq("status", "published");

    if (saveError) {
      setMessage(
        `The previous featured title was cleared, but the new title could not be saved: ${saveError.message}`
      );
      setMessageType("error");
      await loadCatalogue();
      setFeaturedSaving(false);
      return;
    }

    await recordAdminActivity(
      "set_featured_title",
      `Set homepage featured title: ${selectedItem.title}`,
      selectedItem.id,
      selectedItem.content_type
    );

    await loadCatalogue();

    setMessage(
      `${selectedItem.title} is now the featured title on your homepage.`
    );
    setMessageType("success");
    setFeaturedSaving(false);
  };

  const handleClearFeatured = async () => {
    const currentFeatured = items.find((item) => item.id === featuredId);

    setFeaturedSaving(true);
    setMessage("");

    const { error } = await supabase
      .from("catalogue")
      .update({ is_featured: false })
      .eq("is_featured", true);

    if (error) {
      setMessage(`Could not clear featured title: ${error.message}`);
      setMessageType("error");
      setFeaturedSaving(false);
      return;
    }

    if (currentFeatured) {
      await recordAdminActivity(
        "clear_featured_title",
        `Cleared homepage featured title: ${currentFeatured.title}`,
        currentFeatured.id,
        currentFeatured.content_type
      );
    }

    setFeaturedId("");
    await loadCatalogue();

    setMessage(
      "Featured title cleared. The homepage will now use its default selection."
    );
    setMessageType("success");
    setFeaturedSaving(false);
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

    const allowedVideoFile =
      movieVideoFile &&
      (movieVideoFile.type.startsWith("video/") ||
        /\.(mkv|mp4|webm|mov|avi|m4v)$/i.test(movieVideoFile.name));

    if (movieVideoFile && !allowedVideoFile) {
      setMessage(
        "Please choose a supported video file (MKV, MP4, WEBM, MOV, AVI or M4V)."
      );
      setMessageType("error");
      setBusy(false);
      return;
    }

    if (movieVideoFile && movieVideoFile.size > 500 * 1024 * 1024) {
      setMessage("The movie video must not exceed 500 MB.");
      setMessageType("error");
      setBusy(false);
      return;
    }

    const existingVideoPath =
      movieVideoPath || movieForm.video_path || "";

    if (
      movieForm.is_premium === "true" &&
      movieForm.status === "published" &&
      !movieVideoFile &&
      !existingVideoPath
    ) {
      setMessage(
        "Published Premium movies must have a video uploaded to private storage."
      );
      setMessageType("error");
      setBusy(false);
      return;
    }

    let videoPath = existingVideoPath || null;
    let newlyUploadedVideoPath: string | null = null;


    if (movieVideoFile) {
      const safeName = movieVideoFile.name.replace(
        /[^a-zA-Z0-9._-]/g,
        "-"
      );

      const uploadPath = `movies/${slug}/${Date.now()}-${safeName}`;

      setMovieUploadStatus("Uploading movie to private storage...");

      try {
        const { error: uploadError } = await supabase.storage
          .from("joshflixtech-videos")
          .upload(uploadPath, movieVideoFile, {
            cacheControl: "3600",
            upsert: false,
            contentType:
              movieVideoFile.type ||
              (movieVideoFile.name.toLowerCase().endsWith(".mkv")
                ? "video/x-matroska"
                : "application/octet-stream"),
          });

        if (uploadError) {
          throw new Error(uploadError.message);
        }

        videoPath = uploadPath;
        newlyUploadedVideoPath = uploadPath;

        setMovieUploadStatus(
          "Video uploaded successfully. Saving movie details..."
        );
      } catch (uploadError) {
        const uploadMessage =
          uploadError instanceof Error
            ? uploadError.message
            : "Unknown storage upload error.";

        setMovieUploadStatus("Movie upload failed.");

        setMessage(`Could not upload movie video: ${uploadMessage}`);
        setMessageType("error");
        setBusy(false);
        return;
      }
    }

    const genres = movieForm.genre
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    const movieData = {
      title,
      slug,
      description: movieForm.description.trim() || null,
      country: movieForm.country || null,
      content_type: "movie" as const,
      genre: genres,
      release_year: releaseYear,
      rating,
      poster_url: movieForm.poster_url.trim() || null,
      backdrop_url: movieForm.backdrop_url.trim() || null,
      trailer_url: movieForm.trailer_url.trim() || null,
      video_url: videoPath ? null : movieForm.video_url.trim() || null,
      video_path: videoPath,
      status: movieForm.status,
      is_premium: movieForm.is_premium === "true",
    };

    const wasEditing = Boolean(editingMovieId);
    const previousVideoPath = existingVideoPath;

    const result = editingMovieId
      ? await supabase
          .from("catalogue")
          .update(movieData)
          .eq("id", editingMovieId)
          .select("id")
          .single()
      : await supabase
          .from("catalogue")
          .insert(movieData)
          .select("id")
          .single();

    const { data, error } = result;

    if (error) {
      if (newlyUploadedVideoPath) {
        await supabase.storage
          .from("joshflixtech-videos")
          .remove([newlyUploadedVideoPath]);
      }

      setMessage(
        error.code === "23505"
          ? "That URL slug is already in use. Change the slug and try again."
          : `Could not save movie: ${error.message}`
      );
      setMessageType("error");
      setBusy(false);
      return;
    }

    const targetId = editingMovieId ?? data?.id;

    if (!targetId) {
      if (newlyUploadedVideoPath) {
        await supabase.storage
          .from("joshflixtech-videos")
          .remove([newlyUploadedVideoPath]);
      }

      setMessage("Movie saved, but its ID could not be confirmed.");
      setMessageType("error");
      setBusy(false);
      return;
    }

    if (
      newlyUploadedVideoPath &&
      previousVideoPath &&
      previousVideoPath !== newlyUploadedVideoPath
    ) {
      const { error: oldVideoRemovalError } = await supabase.storage
        .from("joshflixtech-videos")
        .remove([previousVideoPath]);

      if (oldVideoRemovalError) {
        console.warn(
          "The new movie video was saved, but the previous file could not be removed:",
          oldVideoRemovalError.message
        );
      }
    }

    const downloadUrl = movieForm.download_url.trim();

    const downloadResult = downloadUrl
      ? await supabase
          .from("catalogue_downloads")
          .upsert(
            {
              catalogue_id: targetId,
              download_url: downloadUrl,
            },
            { onConflict: "catalogue_id" }
          )
      : await supabase
          .from("catalogue_downloads")
          .delete()
          .eq("catalogue_id", targetId);

    if (downloadResult.error) {
      setMessage(
        `Movie details were saved, but the download link could not be saved: ${downloadResult.error.message}`
      );
      setMessageType("error");
      setBusy(false);
      return;
    }

    await recordAdminActivity(
      wasEditing ? "update_movie" : "create_movie",
      `${wasEditing ? "Updated" : "Added"} ${
        movieForm.is_premium === "true" ? "PREMIUM" : "FREE"
      } movie: ${title}`,
      targetId
    );

    setMovieForm(emptyMovieForm);
    setMovieVideoPath("");
    setMovieVideoFile(null);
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
        "id, title, slug, description, genre, release_year, rating, poster_url, backdrop_url, trailer_url, video_url, video_path, status, content_type, country, is_premium"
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

    const { data: downloadData, error: downloadError } = await supabase
      .from("catalogue_downloads")
      .select("download_url")
      .eq("catalogue_id", id)
      .maybeSingle();

    if (downloadError) {
      setMessage(
        `Movie loaded, but its download link could not be retrieved: ${downloadError.message}`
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
      country: data.country ?? "",
      rating: data.rating == null ? "" : String(data.rating),
      genre: Array.isArray(data.genre) ? data.genre.join(", ") : "",
      poster_url: data.poster_url ?? "",
      backdrop_url: data.backdrop_url ?? "",
      trailer_url: data.trailer_url ?? "",
      video_url: data.video_url ?? "",
      video_path: data.video_path ?? "",
      download_url: downloadData?.download_url ?? "",
      status: data.status === "published" ? "published" : "draft",
      is_premium: data.is_premium ? "true" : "false",
    });
    setMovieVideoPath(data.video_path ?? "");
    setMovieVideoFile(null);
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
      await recordAdminActivity(
        "delete_movie",
        `Deleted movie: ${item.title}`,
        item.id
      );

      setMessage(`${item.title} was deleted from your catalogue.`);
      setMessageType("success");

      if (editingMovieId === item.id) {
        setEditingMovieId(null);
        setShowMovieForm(false);
        setMovieForm(emptyMovieForm);
        setMovieVideoPath("");
        setMovieVideoFile(null);
      }

      await loadCatalogue();
    }

    setBusy(false);
  };

  const handleSaveTvShow = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");

    const title = tvShowForm.title.trim();
    const slug = makeSlug(tvShowForm.slug);

    const releaseYear = tvShowForm.release_year.trim()
      ? Number(tvShowForm.release_year)
      : null;

    const rating = tvShowForm.rating.trim()
      ? Number(tvShowForm.rating)
      : null;

    if (!title || !slug) {
      setMessage("Please enter a TV show title and a valid URL slug.");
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

    const genres = tvShowForm.genre
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    const tvShowData = {
      title,
      slug,
      description: tvShowForm.description.trim() || null,
      country: tvShowForm.country || null,
      content_type: "tv_show" as const,
      genre: genres,
      release_year: releaseYear,
      rating,
      poster_url: tvShowForm.poster_url.trim() || null,
      backdrop_url: tvShowForm.backdrop_url.trim() || null,
      trailer_url: tvShowForm.trailer_url.trim() || null,
      status: tvShowForm.status,
      is_premium: tvShowForm.is_premium === "true",
    };

    const wasEditing = Boolean(editingTvShowId);

    const result = editingTvShowId
      ? await supabase
          .from("catalogue")
          .update(tvShowData)
          .eq("id", editingTvShowId)
          .select("id")
          .single()
      : await supabase
          .from("catalogue")
          .insert(tvShowData)
          .select("id")
          .single();

    const { data, error } = result;

    if (error) {
      setMessage(
        error.code === "23505"
          ? "That URL slug is already in use. Change the slug and try again."
          : `Could not save TV show: ${error.message}`
      );
      setMessageType("error");
      setBusy(false);
      return;
    }

    const targetId = editingTvShowId ?? data?.id;

    if (targetId) {
      await recordAdminActivity(
        wasEditing ? "update_tv_show" : "create_tv_show",
        `${wasEditing ? "Updated" : "Added"} ${
          tvShowForm.is_premium === "true" ? "PREMIUM" : "FREE"
        } TV show: ${title}`,
        targetId,
        "tv_show"
      );
    }

    setTvShowForm(emptyTvShowForm);
    setEditingTvShowId(null);
    setShowTvShowForm(false);

    setMessage(
      wasEditing
        ? `${title} was updated successfully.`
        : `${title} was added to your TV catalogue successfully.`
    );

    setMessageType("success");
    await loadCatalogue();
    setBusy(false);
  };

  const handleEditTvShow = async (id: string) => {
    setBusy(true);
    setMessage("");

    const { data, error } = await supabase
      .from("catalogue")
      .select(
        "id, title, slug, description, genre, release_year, rating, poster_url, backdrop_url, trailer_url, status, content_type, country, is_premium"
      )
      .eq("id", id)
      .eq("content_type", "tv_show")
      .single();

    if (error || !data) {
      setMessage(
        `Could not load TV show for editing: ${
          error?.message ?? "Record not found."
        }`
      );
      setMessageType("error");
      setBusy(false);
      return;
    }

    setTvShowForm({
      title: data.title ?? "",
      slug: data.slug ?? "",
      description: data.description ?? "",
      release_year:
        data.release_year == null ? "" : String(data.release_year),
      country: data.country ?? "",
      rating: data.rating == null ? "" : String(data.rating),
      genre: Array.isArray(data.genre) ? data.genre.join(", ") : "",
      poster_url: data.poster_url ?? "",
      backdrop_url: data.backdrop_url ?? "",
      trailer_url: data.trailer_url ?? "",
      video_url: "",
      video_path: "",
      download_url: "",
      status: data.status === "published" ? "published" : "draft",
      is_premium: data.is_premium ? "true" : "false",
    });

    setEditingTvShowId(id);
    setShowTvShowForm(true);
    setBusy(false);

    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDeleteTvShow = async (item: CatalogueItem) => {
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
      .eq("content_type", "tv_show");

    if (error) {
      setMessage(`Could not delete TV show: ${error.message}`);
      setMessageType("error");
    } else {
      await recordAdminActivity(
        "delete_tv_show",
        `Deleted TV show: ${item.title}`,
        item.id,
        "tv_show"
      );

      setMessage(`${item.title} was deleted from your TV catalogue.`);
      setMessageType("success");

      if (editingTvShowId === item.id) {
        setEditingTvShowId(null);
        setShowTvShowForm(false);
        setTvShowForm(emptyTvShowForm);
      }

      await loadCatalogue();
    }

    setBusy(false);
  };

  const publishedItems = items.filter(
    (item) => item.status === "published"
  );

  const currentFeatured = items.find((item) => item.id === featuredId);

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

  const labelClass = "mb-2 block text-sm font-semibold text-gray-300";

  const accessSelect = (
    value: "true" | "false",
    onChange: (value: "true" | "false") => void,
    id: string
  ) => (
    <div>
      <label htmlFor={id} className={labelClass}>
        Content access
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) =>
          onChange(event.target.value as "true" | "false")
        }
        className={inputClass}
      >
        <option value="false">Free — available to all users</option>
        <option value="true">Premium — requires an active paid subscription</option>
      </select>
      <p className="mt-2 text-xs leading-5 text-gray-500">
        Premium classification is saved with this title. Playback access must
        also be enforced by the protected media-access system.
      </p>
    </div>
  );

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
              Return to Joshflixtech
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

              <div className="flex flex-wrap gap-3">
                <a
                  href="/"
                  className="inline-flex items-center justify-center rounded-xl border border-white/15 px-5 py-3 text-sm font-semibold text-gray-300 transition hover:border-[#d6aa55] hover:text-[#e7bc70]"
                >
                  View public website
                </a>

                <a
                  href="/admin/analytics"
                  className="inline-flex items-center justify-center rounded-xl border border-[#d6ad55]/40 bg-[#d6ad55]/10 px-5 py-3 text-sm font-semibold text-[#d6ad55] transition hover:bg-[#d6ad55] hover:text-black"
                >
                  User Analytics
                </a>

                <a
                  href="/admin/activity-logs"
                  className="inline-flex items-center justify-center rounded-xl border border-[#d6ad55]/40 bg-[#d6ad55]/10 px-5 py-3 text-sm font-semibold text-[#d6ad55] transition hover:bg-[#d6ad55] hover:text-black"
                >
                  Activity Logs
                </a>
              </div>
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

            <section className="mt-8 rounded-2xl border border-[#d6aa55]/40 bg-[#111219] p-6 sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.25em] text-[#d6aa55]">
                    Homepage spotlight
                  </p>

                  <h2 className="mt-2 text-2xl font-black">
                    Featured Content Management
                  </h2>

                  <p className="mt-2 max-w-2xl text-sm leading-6 text-gray-400">
                    Choose the movie or TV show that appears in the main
                    featured section of your Joshflixtech homepage. Only
                    published titles can be selected.
                  </p>
                </div>

                <span className="rounded-full border border-[#d6aa55]/30 bg-[#d6aa55]/10 px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#e7bc70]">
                  Homepage feature
                </span>
              </div>

              <div className="mt-6 rounded-xl border border-white/10 bg-black/20 p-5">
                <p className="text-xs font-bold uppercase tracking-wider text-gray-500">
                  Currently featured
                </p>

                {featuredLoading ? (
                  <p className="mt-3 text-sm text-gray-400">
                    Loading featured title...
                  </p>
                ) : currentFeatured ? (
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <span className="text-lg font-bold text-white">
                      {currentFeatured.title}
                    </span>

                    <span className="rounded-full border border-[#d6aa55]/30 px-3 py-1 text-xs text-[#e7bc70]">
                      {currentFeatured.content_type === "tv_show"
                        ? "TV Show"
                        : "Movie"}
                    </span>

                    <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
                      Published
                    </span>
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-gray-400">
                    No featured title is currently selected. The homepage
                    will use its default selection.
                  </p>
                )}
              </div>

              <div className="mt-6">
                <label htmlFor="featured-content" className={labelClass}>
                  Select a published movie or TV show
                </label>

                <select
                  id="featured-content"
                  value={featuredId}
                  onChange={(event) => setFeaturedId(event.target.value)}
                  disabled={featuredLoading || featuredSaving}
                  className={inputClass}
                >
                  <option value="">Choose a title...</option>

                  {publishedItems.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.content_type === "tv_show" ? "TV Show" : "Movie"}
                      {" - "}
                      {item.title}
                      {item.release_year ? ` (${item.release_year})` : ""}
                    </option>
                  ))}
                </select>

                {publishedItems.length === 0 && !featuredLoading && (
                  <p className="mt-2 text-xs text-amber-300">
                    There are no published titles available. Publish a movie
                    or TV show before selecting featured content.
                  </p>
                )}
              </div>

              <div className="mt-5 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => void handleSaveFeatured()}
                  disabled={
                    featuredSaving ||
                    featuredLoading ||
                    !featuredId ||
                    publishedItems.length === 0
                  }
                  className="rounded-full bg-[#d6aa55] px-7 py-3 text-sm font-bold text-black transition hover:bg-[#edc77d] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {featuredSaving ? "Saving..." : "Save Featured Title"}
                </button>

                <button
                  type="button"
                  onClick={() => void handleClearFeatured()}
                  disabled={
                    featuredSaving ||
                    featuredLoading ||
                    !currentFeatured
                  }
                  className="rounded-full border border-white/20 px-6 py-3 text-sm font-semibold text-gray-300 transition hover:border-red-400 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Clear Featured Title
                </button>
              </div>

              <p className="mt-4 text-xs leading-5 text-gray-500">
                Saving a new selection replaces the previous featured title.
                Your movie and TV-show catalogue records will not be deleted.
              </p>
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
                    Season Manager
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
                    Episode Manager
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
                    Media Library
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
                      <label htmlFor="movie-country" className={labelClass}>
                        Country of origin
                      </label>
                      <select
                        id="movie-country"
                        value={movieForm.country}
                        onChange={(event) =>
                          setMovieForm((current) => ({
                            ...current,
                            country: event.target.value,
                          }))
                        }
                        className={inputClass}
                      >
                        <option value="">Select country</option>
                        {countryOptions.map((country) => (
                          <option key={country.code} value={country.code}>
                            {country.flag} {country.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="movie-rating" className={labelClass}>
                        Rating (0 to 10)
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
                      {accessSelect(
                        movieForm.is_premium,
                        (value) =>
                          setMovieForm((current) => ({
                            ...current,
                            is_premium: value,
                          })),
                        "movie-access"
                      )}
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

                    <div className="sm:col-span-2">
                      <label htmlFor="movie-video" className={labelClass}>
                        Full Movie Video URL
                      </label>
                      <input
                        id="movie-video"
                        type="url"
                        value={movieForm.video_url}
                        onChange={(event) =>
                          setMovieForm((current) => ({
                            ...current,
                            video_url: event.target.value,
                          }))
                        }
                        className={inputClass}
                        placeholder="https://www.youtube.com/watch?v=..."
                      />
                      <p className="mt-2 text-xs leading-5 text-gray-500">
                        Enter an authorised full-movie embed URL or supported
                        direct video URL. This is separate from the trailer.
                        Only use content you own or have permission to distribute.
                      </p>
                    </div>

                    <div className="sm:col-span-2 rounded-xl border border-[#d6aa55]/30 bg-white/[0.03] p-4">
                      <label htmlFor="movie-video-file" className={labelClass}>
                        Upload Full Movie Video (Private Storage)
                      </label>

                      <input
                        id="movie-video-file"
                        type="file"
                        accept="video/*,.mkv,.mp4,.webm,.mov,.avi,.m4v"
onChange={(event) => {
  setMovieVideoFile(event.target.files?.[0] ?? null);
  setMovieUploadStatus("");
}}
                        className="mt-3 block w-full text-sm text-gray-300 file:mr-4 file:rounded-full file:border-0 file:bg-[#d6aa55] file:px-5 file:py-2 file:font-semibold file:text-black hover:file:bg-[#e7bc70]"
                      />


                      {movieUploadStatus && (
                        <div className="mt-4 rounded-lg border border-[#d6aa55]/30 bg-[#d6aa55]/10 px-4 py-3">
                          <p className="text-sm font-medium text-[#e7bc70]">
                            {movieUploadStatus}
                          </p>
                        </div>
                      )}

                      {movieVideoFile && (
                        <p className="mt-3 text-sm text-green-400">
                          Selected: {movieVideoFile.name}
                        </p>
                      )}

                      {!movieVideoFile && movieVideoPath && (
                        <p className="mt-3 text-sm text-green-400">
                          A private movie video is already uploaded.
                        </p>
                      )}

                      <p className="mt-2 text-xs leading-5 text-gray-500">
                        Upload the actual movie file to your private
                        joshflixtech-videos storage bucket. Maximum size: 500 MB.
                        The video will not be publicly accessible.
                      </p>
                    </div>

                    <div className="sm:col-span-2">
                      <label htmlFor="movie-download" className={labelClass}>
                        Download URL
                      </label>
                      <input
                        id="movie-download"
                        type="url"
                        value={movieForm.download_url}
                        onChange={(event) =>
                          setMovieForm((current) => ({
                            ...current,
                            download_url: event.target.value,
                          }))
                        }
                        className={inputClass}
                        placeholder="https://..."
                      />
                      <p className="mt-2 text-xs leading-5 text-gray-500">
                        Add an authorised downloadable file link. Leave blank
                        if downloads are not available for this movie.
                      </p>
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
                        setMovieVideoPath("");
                        setMovieVideoFile(null);
                        setMovieUploadStatus("");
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

            <section className="mt-8 rounded-2xl border border-white/10 bg-[#111219] p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold">TV Shows management</h2>
                  <p className="mt-1 text-sm text-gray-500">
                    Add a TV show to your Joshflixtech catalogue.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowTvShowForm((current) => !current);
                    setMessage("");
                  }}
                  className="rounded-full bg-[#d6aa55] px-5 py-2.5 text-sm font-bold text-black transition hover:bg-[#edc77d]"
                >
                  {showTvShowForm ? "Close form" : "+ Add New TV Show"}
                </button>
              </div>

              {showTvShowForm && (
                <form
                  onSubmit={handleSaveTvShow}
                  className="mt-7 space-y-5 border-t border-white/10 pt-6"
                >
                  <h3 className="text-lg font-bold">
                    {editingTvShowId
                      ? "Edit TV Show Details"
                      : "Add TV Show Details"}
                  </h3>

                  <div className="grid gap-5 sm:grid-cols-2">
                    <div>
                      <label htmlFor="tv-show-title" className={labelClass}>
                        TV show title *
                      </label>
                      <input
                        id="tv-show-title"
                        required
                        maxLength={180}
                        value={tvShowForm.title}
                        onChange={(event) =>
                          handleTvShowTitleChange(event.target.value)
                        }
                        className={inputClass}
                        placeholder="e.g. Stranger Things"
                      />
                    </div>

                    <div>
                      <label htmlFor="tv-show-slug" className={labelClass}>
                        URL slug *
                      </label>
                      <input
                        id="tv-show-slug"
                        required
                        maxLength={180}
                        value={tvShowForm.slug}
                        onChange={(event) =>
                          setTvShowForm((current) => ({
                            ...current,
                            slug: event.target.value,
                          }))
                        }
                        className={inputClass}
                        placeholder="stranger-things"
                      />
                      <p className="mt-1 text-xs text-gray-500">
                        Generated from the title; you can edit it.
                      </p>
                    </div>

                    <div>
                      <label htmlFor="tv-show-year" className={labelClass}>
                        Release year
                      </label>
                      <input
                        id="tv-show-year"
                        type="number"
                        min="1888"
                        max="2100"
                        value={tvShowForm.release_year}
                        onChange={(event) =>
                          setTvShowForm((current) => ({
                            ...current,
                            release_year: event.target.value,
                          }))
                        }
                        className={inputClass}
                        placeholder="2024"
                      />
                    </div>

                    <div>
                      <label htmlFor="tv-show-country" className={labelClass}>
                        Country of origin
                      </label>
                      <select
                        id="tv-show-country"
                        value={tvShowForm.country}
                        onChange={(event) =>
                          setTvShowForm((current) => ({
                            ...current,
                            country: event.target.value,
                          }))
                        }
                        className={inputClass}
                      >
                        <option value="">Select country</option>
                        {countryOptions.map((country) => (
                          <option key={country.code} value={country.code}>
                            {country.flag} {country.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="tv-show-rating" className={labelClass}>
                        Rating (0 to 10)
                      </label>
                      <input
                        id="tv-show-rating"
                        type="number"
                        min="0"
                        max="10"
                        step="0.1"
                        value={tvShowForm.rating}
                        onChange={(event) =>
                          setTvShowForm((current) => ({
                            ...current,
                            rating: event.target.value,
                          }))
                        }
                        className={inputClass}
                        placeholder="8.5"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      {accessSelect(
                        tvShowForm.is_premium,
                        (value) =>
                          setTvShowForm((current) => ({
                            ...current,
                            is_premium: value,
                          })),
                        "tv-show-access"
                      )}
                    </div>

                    <div className="sm:col-span-2">
                      <label htmlFor="tv-show-description" className={labelClass}>
                        Description
                      </label>
                      <textarea
                        id="tv-show-description"
                        rows={4}
                        maxLength={5000}
                        value={tvShowForm.description}
                        onChange={(event) =>
                          setTvShowForm((current) => ({
                            ...current,
                            description: event.target.value,
                          }))
                        }
                        className={inputClass}
                        placeholder="Write a short TV show description..."
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label htmlFor="tv-show-genres" className={labelClass}>
                        Genres
                      </label>
                      <input
                        id="tv-show-genres"
                        value={tvShowForm.genre}
                        onChange={(event) =>
                          setTvShowForm((current) => ({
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
                      <label htmlFor="tv-show-poster" className={labelClass}>
                        Poster image URL
                      </label>
                      <input
                        id="tv-show-poster"
                        type="url"
                        value={tvShowForm.poster_url}
                        onChange={(event) =>
                          setTvShowForm((current) => ({
                            ...current,
                            poster_url: event.target.value,
                          }))
                        }
                        className={inputClass}
                        placeholder="https://example.com/poster.jpg"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label htmlFor="tv-show-backdrop" className={labelClass}>
                        Backdrop image URL
                      </label>
                      <input
                        id="tv-show-backdrop"
                        type="url"
                        value={tvShowForm.backdrop_url}
                        onChange={(event) =>
                          setTvShowForm((current) => ({
                            ...current,
                            backdrop_url: event.target.value,
                          }))
                        }
                        className={inputClass}
                        placeholder="https://example.com/backdrop.jpg"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label htmlFor="tv-show-trailer" className={labelClass}>
                        Trailer URL
                      </label>
                      <input
                        id="tv-show-trailer"
                        type="url"
                        value={tvShowForm.trailer_url}
                        onChange={(event) =>
                          setTvShowForm((current) => ({
                            ...current,
                            trailer_url: event.target.value,
                          }))
                        }
                        className={inputClass}
                        placeholder="https://..."
                      />
                    </div>

                    <div>
                      <label htmlFor="tv-show-status" className={labelClass}>
                        Publication status
                      </label>
                      <select
                        id="tv-show-status"
                        value={tvShowForm.status}
                        onChange={(event) =>
                          setTvShowForm((current) => ({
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
                        ? "Saving TV show..."
                        : editingTvShowId
                          ? "Update TV Show"
                          : "Save TV Show"}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setTvShowForm(emptyTvShowForm);
                        setEditingTvShowId(null);
                        setShowTvShowForm(false);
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
                  <table className="w-full min-w-[780px] text-left text-sm">
                    <thead className="bg-white/[0.03] text-xs uppercase tracking-wider text-gray-500">
                      <tr>
                        <th className="px-5 py-4 font-semibold sm:px-6">Title</th>
                        <th className="px-5 py-4 font-semibold">Type</th>
                        <th className="px-5 py-4 font-semibold">Access</th>
                        <th className="px-5 py-4 font-semibold">Country</th>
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
                            <span>{item.title}</span>
                            {item.is_featured && (
                              <span className="ml-2 rounded-full bg-[#d6aa55]/10 px-2 py-1 text-[10px] font-bold uppercase text-[#e7bc70]">
                                Featured
                              </span>
                            )}
                          </td>

                          <td className="px-5 py-4 text-gray-400">
                            {item.content_type === "tv_show"
                              ? "TV show"
                              : "Movie"}
                          </td>

                          <td className="px-5 py-4">
                            <span
                              className={`rounded-full px-3 py-1 text-xs font-bold ${
                                item.is_premium
                                  ? "border border-[#d6aa55]/30 bg-[#d6aa55]/10 text-[#e7bc70]"
                                  : "bg-emerald-500/10 text-emerald-300"
                              }`}
                            >
                              {item.is_premium ? "PREMIUM" : "FREE"}
                            </span>
                          </td>

                          <td className="px-5 py-4 text-gray-400">
                            {getCountryLabel(item.country)}
                          </td>

                          <td className="px-5 py-4 text-gray-400">
                            {item.release_year ?? "Not set"}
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
                                <button
                                  type="button"
                                  onClick={() => void handleEditTvShow(item.id)}
                                  disabled={busy}
                                  className="rounded-full border border-[#d6aa55]/50 px-3 py-1.5 text-xs font-semibold text-[#e7bc70] transition hover:bg-[#d6aa55]/10 disabled:opacity-50"
                                >
                                  Edit
                                </button>

                                <button
                                  type="button"
                                  onClick={() => void handleDeleteTvShow(item)}
                                  disabled={busy}
                                  className="rounded-full border border-red-500/40 px-3 py-1.5 text-xs font-semibold text-red-300 transition hover:bg-red-500/10 disabled:opacity-50"
                                >
                                  Delete
                                </button>

                                <a
                                  href="/admin/seasons"
                                  className="inline-flex rounded-full border border-[#d6aa55]/50 px-3 py-1.5 text-xs font-semibold text-[#e7bc70] transition hover:bg-[#d6aa55]/10"
                                >
                                  Seasons
                                </a>

                                <a
                                  href="/admin/episodes"
                                  className="inline-flex rounded-full border border-[#d6aa55]/50 px-3 py-1.5 text-xs font-semibold text-[#e7bc70] transition hover:bg-[#d6aa55]/10"
                                >
                                  Episodes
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
