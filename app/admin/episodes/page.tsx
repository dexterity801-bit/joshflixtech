
"use client";

import { useCallback, useEffect, useState, FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type Show = {
  id: string;
  title: string;
  content_type: string;
};

type Season = {
  id: string;
  tv_show_id: string;
  season_number: number;
  title: string;
  status: string;
};

type ImageFile = {
  name: string;
  path: string;
  url: string;
};

type VideoFile = {
  name: string;
  path: string;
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
  status: string;
  is_premium: boolean;
};

const emptyForm = {
  episode_number: "1",
  title: "",
  description: "",
  duration_minutes: "",
  still_url: "",
  trailer_url: "",
  video_url: "",
  status: "published",
  is_premium: "false",
};

export default function ManageEpisodesPage() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const [shows, setShows] = useState<Show[]>([]);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [episodes, setEpisodes] = useState<Episode[]>([]);

  const [selectedShow, setSelectedShow] = useState("");
  const [selectedSeason, setSelectedSeason] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);

  const [imageFiles, setImageFiles] = useState<ImageFile[]>([]);
  const [imagePickerOpen, setImagePickerOpen] = useState(false);
  const [imageLoading, setImageLoading] = useState(false);
  const [imageError, setImageError] = useState("");

  const [videoFiles, setVideoFiles] = useState<VideoFile[]>([]);
  const [videoLoading, setVideoLoading] = useState(false);
  const [videoError, setVideoError] = useState("");
  const [selectedVideoPath, setSelectedVideoPath] = useState("");

  async function recordAdminActivity(
    action: string,
    description: string,
    targetId: string
  ) {
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;

      if (!token) {
        console.error("Activity log skipped: no admin session found.");
        return;
      }

      const response = await fetch("/api/admin/activity-logs", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action,
          target_type: "episode",
          target_id: targetId,
          description,
        }),
      });

      if (!response.ok) {
        const result = await response.json().catch(() => null);
        console.error("Could not record activity:", result);
      }
    } catch (error) {
      console.error("Activity logging error:", error);
    }
  }

  const loadImages = useCallback(async () => {
    setImageLoading(true);
    setImageError("");

    const collected: ImageFile[] = [];

    async function scanFolder(folder: string) {
      const { data, error } = await supabase.storage
        .from("joshflixtech-images")
        .list(folder, {
          limit: 100,
          sortBy: { column: "name", order: "asc" },
        });

      if (error) throw error;

      for (const item of data || []) {
        const path = folder ? `${folder}/${item.name}` : item.name;

        if (item.id === null) {
          await scanFolder(path);
          continue;
        }

        const mimeType = item.metadata?.mimetype || "";
        const isImage =
          mimeType.startsWith("image/") ||
          /\.(jpg|jpeg|png|webp|gif|avif)$/i.test(item.name);

        if (!isImage) continue;

        const { data: publicData } = supabase.storage
          .from("joshflixtech-images")
          .getPublicUrl(path);

        collected.push({
          name: item.name,
          path,
          url: publicData.publicUrl,
        });
      }
    }

    try {
      await scanFolder("");
      setImageFiles(collected);

      if (collected.length === 0) {
        setImageError("No images were found in your image library.");
      }
    } catch (error) {
      setImageError(
        error instanceof Error
          ? error.message
          : "Could not load images from the Media Library."
      );
    } finally {
      setImageLoading(false);
    }
  }, []);

  const loadVideos = useCallback(async () => {
    setVideoLoading(true);
    setVideoError("");

    const collected: VideoFile[] = [];

    async function scanFolder(folder: string) {
      const { data, error } = await supabase.storage
        .from("joshflixtech-videos")
        .list(folder, {
          limit: 100,
          sortBy: { column: "name", order: "asc" },
        });

      if (error) throw error;

      for (const item of data || []) {
        const path = folder ? `${folder}/${item.name}` : item.name;

        if (item.id === null) {
          await scanFolder(path);
          continue;
        }

        const mimeType = item.metadata?.mimetype || "";
        const isVideo =
          mimeType.startsWith("video/") ||
          /\.(mp4|webm|mov|m4v|mkv|ogv)$/i.test(item.name);

        if (isVideo) {
          collected.push({ name: item.name, path });
        }
      }
    }

    try {
      await scanFolder("");
      setVideoFiles(collected);

      if (collected.length === 0) {
        setVideoError(
          "No videos found. Upload a video to the private video library first."
        );
      }
    } catch (error) {
      setVideoError(
        error instanceof Error
          ? error.message
          : "Could not load private videos."
      );
    } finally {
      setVideoLoading(false);
    }
  }, []);

  const loadShows = useCallback(async () => {
    const { data, error } = await supabase
      .from("catalogue")
      .select("id, title, content_type")
      .eq("content_type", "tv_show")
      .order("title");

    if (error) {
      setMessage("Could not load TV shows: " + error.message);
      return;
    }

    const items = (data || []) as Show[];
    setShows(items);

    if (items.length > 0) {
      setSelectedShow((current) => current || items[0].id);
    }
  }, []);

  const loadSeasons = useCallback(async (showId: string) => {
    if (!showId) {
      setSeasons([]);
      setEpisodes([]);
      setSelectedSeason("");
      return;
    }

    const { data, error } = await supabase
      .from("seasons")
      .select("id, tv_show_id, season_number, title, status")
      .eq("tv_show_id", showId)
      .order("season_number");

    if (error) {
      setMessage("Could not load seasons: " + error.message);
      return;
    }

    const items = (data || []) as Season[];
    setSeasons(items);

    setSelectedSeason((current) =>
      items.some((season) => season.id === current)
        ? current
        : items[0]?.id || ""
    );
  }, []);

  const loadEpisodes = useCallback(async (seasonId: string) => {
    if (!seasonId) {
      setEpisodes([]);
      return;
    }

    const { data, error } = await supabase
      .from("episodes")
      .select("*")
      .eq("season_id", seasonId)
      .order("episode_number");

    if (error) {
      setMessage("Could not load episodes: " + error.message);
      return;
    }

    setEpisodes((data || []) as Episode[]);
  }, []);

  useEffect(() => {
    let active = true;

    async function initialize() {
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

      if (sessionError || !sessionData.session) {
        router.replace("/admin");
        return;
      }

      const userId = sessionData.session.user.id;

      const { data: role, error: roleError } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userId)
        .maybeSingle();

      if (roleError || !role || role.role !== "admin") {
        if (active) {
          setMessage("You do not have permission to manage episodes.");
          setLoading(false);
        }
        return;
      }

      if (active) {
        setAuthorized(true);
        await loadShows();
        setLoading(false);
      }
    }

    initialize();

    return () => {
      active = false;
    };
  }, [loadShows, router]);

  useEffect(() => {
    if (authorized) {
      setSeasons([]);
      setEpisodes([]);
      setSelectedSeason("");
      resetForm();
      loadSeasons(selectedShow);
    }
  }, [authorized, selectedShow, loadSeasons]);

  useEffect(() => {
    if (authorized) {
      loadEpisodes(selectedSeason);
    }
  }, [authorized, selectedSeason, loadEpisodes]);

  function updateField(field: keyof typeof emptyForm, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function resetForm() {
    setForm({ ...emptyForm });
    setSelectedVideoPath("");
    setEditingId(null);
  }

  function editEpisode(episode: Episode) {
    setEditingId(episode.id);

    setForm({
      episode_number: String(episode.episode_number),
      title: episode.title || "",
      description: episode.description || "",
      duration_minutes: episode.duration_minutes
        ? String(episode.duration_minutes)
        : "",
      still_url: episode.still_url || "",
      trailer_url: episode.trailer_url || "",
      video_url: episode.video_url || "",
      status: episode.status || "published",
      is_premium: episode.is_premium ? "true" : "false",
    });

    setSelectedVideoPath(episode.video_path || "");

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveEpisode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedShow || !selectedSeason) {
      setMessage("Please select a TV show and season first.");
      return;
    }

    if (!form.title.trim()) {
      setMessage("Please enter an episode title.");
      return;
    }

    const episodeNumber = Number(form.episode_number);

    if (!Number.isInteger(episodeNumber) || episodeNumber < 1) {
      setMessage("Episode number must be a whole number greater than zero.");
      return;
    }

    setSaving(true);
    setMessage("");

    const wasEditing = Boolean(editingId);
    const currentEditingId = editingId;

    const episodeData = {
      season_id: selectedSeason,
      episode_number: episodeNumber,
      title: form.title.trim(),
      description: form.description.trim() || null,
      duration_minutes: Number(form.duration_minutes) || null,
      still_url: form.still_url.trim() || null,
      trailer_url: form.trailer_url.trim() || null,
      video_url: selectedVideoPath ? null : form.video_url.trim() || null,
      video_path: selectedVideoPath || null,
      status: form.status,
      is_premium: form.is_premium === "true",
    };

    let targetId: string;

    if (wasEditing) {
      if (!currentEditingId) {
        setMessage("Could not identify the episode being edited.");
        setSaving(false);
        return;
      }

      const { error } = await supabase
        .from("episodes")
        .update(episodeData)
        .eq("id", currentEditingId);

      if (error) {
        setMessage("Error saving episode: " + error.message);
        setSaving(false);
        return;
      }

      targetId = currentEditingId;
    } else {
      const { data, error } = await supabase
        .from("episodes")
        .insert(episodeData)
        .select("id")
        .single();

      if (error) {
        setMessage("Error saving episode: " + error.message);
        setSaving(false);
        return;
      }

      if (!data?.id) {
        setMessage("Episode was saved, but its ID could not be retrieved.");
        setSaving(false);
        return;
      }

      targetId = data.id;
    }

    const showTitle =
      shows.find((show) => show.id === selectedShow)?.title || "Unknown show";

    const seasonTitle =
      seasons.find((season) => season.id === selectedSeason)?.title ||
      "Unknown season";

    const accessLabel =
      episodeData.is_premium ? "Premium" : "Free";

    const description =
      `${wasEditing ? "Updated" : "Created"} episode ${episodeNumber}: ` +
      `${episodeData.title} in ${showTitle} — ${seasonTitle}. ` +
      `Access: ${accessLabel}.`;

    await recordAdminActivity(
      wasEditing ? "update_episode" : "create_episode",
      description,
      targetId
    );

    setMessage(
      wasEditing
        ? "Episode updated successfully."
        : "Episode added successfully."
    );

    resetForm();
    await loadEpisodes(selectedSeason);
    setSaving(false);
  }

  async function deleteEpisode(id: string) {
    const episode = episodes.find((item) => item.id === id);

    if (!episode) {
      setMessage("Could not find this episode.");
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to delete episode ${episode.episode_number}: ${episode.title}?`
    );

    if (!confirmed) return;

    const { error } = await supabase
      .from("episodes")
      .delete()
      .eq("id", id);

    if (error) {
      setMessage("Could not delete episode: " + error.message);
      return;
    }

    const showTitle =
      shows.find((show) => show.id === selectedShow)?.title || "Unknown show";

    const seasonTitle =
      seasons.find((season) => season.id === selectedSeason)?.title ||
      "Unknown season";

    await recordAdminActivity(
      "delete_episode",
      `Deleted episode ${episode.episode_number}: ${episode.title} from ${showTitle} — ${seasonTitle}`,
      id
    );

    if (editingId === id) {
      resetForm();
    }

    setMessage("Episode deleted successfully.");
    await loadEpisodes(selectedSeason);
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#080b12] text-white">
        <p className="text-gray-300">Loading episode manager...</p>
      </main>
    );
  }

  if (!authorized) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#080b12] p-6 text-white">
        <div className="max-w-md text-center">
          <h1 className="text-2xl font-bold">Access restricted</h1>
          <p className="mt-3 text-gray-400">
            You must sign in with an administrator account to manage episodes.
          </p>

          {message && <p className="mt-4 text-red-400">{message}</p>}

          <Link href="/admin" className="mt-6 inline-block text-[#e7bc70]">
            Return to Admin
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#080b12] px-4 py-8 text-white sm:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.3em] text-[#e7bc70]">
              Joshflixtech
            </p>

            <h1 className="mt-2 text-3xl font-bold">Episode Manager</h1>

            <p className="mt-2 text-gray-400">
              Add, edit and manage full TV show episodes.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              href="/admin/seasons"
              className="rounded-lg border border-[#e7bc70]/40 px-5 py-3 text-sm text-[#e7bc70] hover:bg-[#e7bc70]/10"
            >
              Manage Seasons
            </Link>

            <Link
              href="/admin/activity-logs"
              className="rounded-lg border border-[#e7bc70]/40 px-5 py-3 text-sm text-[#e7bc70] hover:bg-[#e7bc70]/10"
            >
              Activity Logs
            </Link>

            <Link
              href="/admin"
              className="rounded-lg border border-white/20 px-5 py-3 text-sm hover:bg-white/10"
            >
              Back to Admin
            </Link>
          </div>
        </header>

        {message && (
          <div className="mb-6 rounded-xl border border-[#e7bc70]/30 bg-[#e7bc70]/10 p-4 text-sm text-[#f2d69d]">
            {message}
          </div>
        )}

        <section className="mb-8 rounded-2xl border border-white/10 bg-[#111722] p-5 sm:p-7">
          <h2 className="mb-5 text-xl font-bold">
            {editingId ? "Edit Episode" : "Add New Episode"}
          </h2>

          <div className="mb-5">
            <label className="mb-2 block text-sm text-gray-300">
              Select TV Show
            </label>

            <select
              value={selectedShow}
              onChange={(event) => {
                setSelectedShow(event.target.value);
                resetForm();
              }}
              className="w-full rounded-lg border border-white/10 bg-[#080b12] p-3 text-white"
            >
              <option value="">Choose a TV show</option>

              {shows.map((show) => (
                <option key={show.id} value={show.id}>
                  {show.title}
                </option>
              ))}
            </select>
          </div>

          <div className="mb-6">
            <label className="mb-2 block text-sm text-gray-300">
              Select Season
            </label>

            <select
              value={selectedSeason}
              onChange={(event) => {
                setSelectedSeason(event.target.value);
                resetForm();
              }}
              disabled={!selectedShow || seasons.length === 0}
              className="w-full rounded-lg border border-white/10 bg-[#080b12] p-3 text-white disabled:opacity-50"
            >
              <option value="">Choose a season</option>

              {seasons.map((season) => (
                <option key={season.id} value={season.id}>
                  {season.title} (Season {season.season_number})
                </option>
              ))}
            </select>

            {selectedShow && seasons.length === 0 && (
              <p className="mt-2 text-sm text-amber-300">
                No seasons found. Add a season first.
              </p>
            )}
          </div>

          <form onSubmit={saveEpisode} className="space-y-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm text-gray-300">
                  Episode Number
                </label>

                <input
                  type="number"
                  min="1"
                  required
                  value={form.episode_number}
                  onChange={(event) =>
                    updateField("episode_number", event.target.value)
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#080b12] p-3"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-300">
                  Episode Title
                </label>

                <input
                  required
                  value={form.title}
                  onChange={(event) =>
                    updateField("title", event.target.value)
                  }
                  placeholder="Example: The Beginning"
                  className="w-full rounded-lg border border-white/10 bg-[#080b12] p-3"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-300">
                  Duration (minutes)
                </label>

                <input
                  type="number"
                  min="1"
                  value={form.duration_minutes}
                  onChange={(event) =>
                    updateField("duration_minutes", event.target.value)
                  }
                  placeholder="Example: 45"
                  className="w-full rounded-lg border border-white/10 bg-[#080b12] p-3"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-300">
                  Publishing Status
                </label>

                <select
                  value={form.status}
                  onChange={(event) =>
                    updateField("status", event.target.value)
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#080b12] p-3"
                >
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-300">
                  Content Access
                </label>

                <select
                  value={form.is_premium}
                  onChange={(event) =>
                    updateField("is_premium", event.target.value)
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#080b12] p-3"
                >
                  <option value="false">
                    Free — Available to everyone
                  </option>

                  <option value="true">
                    Premium — Requires paid subscription
                  </option>
                </select>

                <p className="mt-2 text-xs text-gray-400">
                  Premium episodes require an active paid subscription.
                </p>
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm text-gray-300">
                Episode Description
              </label>

              <textarea
                rows={4}
                value={form.description}
                onChange={(event) =>
                  updateField("description", event.target.value)
                }
                placeholder="Describe this episode..."
                className="w-full rounded-lg border border-white/10 bg-[#080b12] p-3"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm text-gray-300">
                Episode Thumbnail / Still Image
              </label>

              <input
                type="url"
                value={form.still_url}
                onChange={(event) =>
                  updateField("still_url", event.target.value)
                }
                placeholder="https://example.com/episode-poster.jpg"
                className="w-full rounded-lg border border-white/10 bg-[#080b12] p-3"
              />

              <button
                type="button"
                onClick={async () => {
                  setImagePickerOpen(true);
                  await loadImages();
                }}
                className="mt-3 rounded-lg border border-[#e7bc70]/50 px-4 py-2 text-sm font-semibold text-[#e7bc70] transition hover:bg-[#e7bc70]/10"
              >
                Choose Thumbnail from Media Library
              </button>

              {form.still_url && (
                <div className="mt-4">
                  <p className="mb-2 text-xs text-gray-400">
                    Thumbnail preview
                  </p>

                  <img
                    src={form.still_url}
                    alt="Episode thumbnail preview"
                    className="h-36 w-56 rounded-lg border border-white/10 object-cover"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="mb-2 block text-sm text-gray-300">
                Trailer URL (optional)
              </label>

              <input
                type="url"
                value={form.trailer_url}
                onChange={(event) =>
                  updateField("trailer_url", event.target.value)
                }
                placeholder="https://example.com/trailer.mp4"
                className="w-full rounded-lg border border-white/10 bg-[#080b12] p-3"
              />
            </div>

            <div className="rounded-xl border border-[#e7bc70]/40 bg-[#e7bc70]/5 p-4">
              <h3 className="mb-3 font-semibold text-[#e7bc70]">
                Private Full Episode Video
              </h3>

              <p className="mb-3 text-sm text-gray-400">
                Choose a video uploaded to your private Joshflixtech video library.
              </p>

              <button
                type="button"
                onClick={loadVideos}
                disabled={videoLoading}
                className="rounded-lg border border-[#e7bc70]/50 px-4 py-2 text-sm text-[#e7bc70] disabled:opacity-50"
              >
                {videoLoading
                  ? "Loading videos..."
                  : "Load Videos from Media Library"}
              </button>

              {videoError && (
                <p className="mt-3 text-sm text-amber-300">{videoError}</p>
              )}

              {videoFiles.length > 0 && (
                <select
                  value={selectedVideoPath}
                  onChange={(event) => {
                    setSelectedVideoPath(event.target.value);

                    if (event.target.value) {
                      updateField("video_url", "");
                    }
                  }}
                  className="mt-4 w-full rounded-lg border border-white/10 bg-[#080b12] p-3 text-white"
                >
                  <option value="">Choose a private video</option>

                  {videoFiles.map((file) => (
                    <option key={file.path} value={file.path}>
                      {file.name}
                    </option>
                  ))}
                </select>
              )}

              {selectedVideoPath && (
                <p className="mt-3 break-all text-xs text-green-400">
                  Selected private video: {selectedVideoPath}
                </p>
              )}

              <div className="my-5 border-t border-white/10" />

              <label className="mb-2 block text-sm text-gray-300">
                Or use an external video URL
              </label>

              <input
                type="url"
                value={form.video_url}
                onChange={(event) => {
                  updateField("video_url", event.target.value);

                  if (event.target.value) {
                    setSelectedVideoPath("");
                  }
                }}
                placeholder="https://example.com/full-episode.mp4"
                className="w-full rounded-lg border border-white/10 bg-[#080b12] p-3 text-white"
              />

              <p className="mt-2 text-xs text-gray-400">
                Private videos stay in your private storage bucket. External
                direct video URLs are also supported.
              </p>
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="submit"
                disabled={saving || !selectedShow || !selectedSeason}
                className="rounded-lg bg-[#e7bc70] px-6 py-3 font-bold text-[#080b12] transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : editingId
                    ? "Update Episode"
                    : "Add Episode"}
              </button>

              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-lg border border-white/20 px-6 py-3 hover:bg-white/10"
                >
                  Cancel Edit
                </button>
              )}
            </div>
          </form>
        </section>

        <section className="rounded-2xl border border-white/10 bg-[#111722] p-5 sm:p-7">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold">Episodes</h2>

            <span className="text-sm text-gray-400">
              {episodes.length} episode(s)
            </span>
          </div>

          {!selectedSeason ? (
            <p className="text-gray-400">
              Select a TV show and season to view episodes.
            </p>
          ) : episodes.length === 0 ? (
            <p className="text-gray-400">
              No episodes have been added to this season yet.
            </p>
          ) : (
            <div className="space-y-3">
              {episodes.map((episode) => (
                <article
                  key={episode.id}
                  className="flex flex-col justify-between gap-4 rounded-xl border border-white/10 bg-[#080b12] p-4 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#e7bc70]">
                      Episode {episode.episode_number} · {episode.status}
                    </p>

                    <h3 className="mt-1 font-semibold">{episode.title}</h3>

                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {episode.is_premium ? (
                        <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-xs font-semibold text-amber-300">
                          PREMIUM
                        </span>
                      ) : (
                        <span className="rounded-full border border-green-400/30 bg-green-400/10 px-3 py-1 text-xs font-semibold text-green-300">
                          FREE
                        </span>
                      )}
                    </div>

                    {episode.duration_minutes && (
                      <p className="mt-2 text-sm text-gray-400">
                        Duration: {episode.duration_minutes} minutes
                      </p>
                    )}

                    {episode.video_path || episode.video_url ? (
                      <p className="mt-1 text-xs text-green-400">
                        {episode.video_path
                          ? "Private video attached"
                          : "External video attached"}
                      </p>
                    ) : (
                      <p className="mt-1 text-xs text-amber-300">
                        Full episode video not added
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => editEpisode(episode)}
                      className="rounded-lg border border-white/20 px-4 py-2 text-sm hover:bg-white/10"
                    >
                      Edit
                    </button>

                    <button
                      type="button"
                      onClick={() => deleteEpisode(episode.id)}
                      className="rounded-lg border border-red-500/30 px-4 py-2 text-sm text-red-400 hover:bg-red-500/10"
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {imagePickerOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
            onClick={() => setImagePickerOpen(false)}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-label="Choose episode thumbnail"
              className="max-h-[85vh] w-full max-w-5xl overflow-y-auto rounded-2xl border border-white/10 bg-[#111722] p-5 shadow-2xl sm:p-7"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold">
                    Choose from Media Library
                  </h2>

                  <p className="mt-1 text-sm text-gray-400">
                    Select an image to use as this episode's thumbnail.
                  </p>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={loadImages}
                    disabled={imageLoading}
                    className="rounded-lg border border-white/20 px-4 py-2 text-sm hover:bg-white/10 disabled:opacity-50"
                  >
                    Refresh
                  </button>

                  <button
                    type="button"
                    onClick={() => setImagePickerOpen(false)}
                    className="rounded-lg border border-white/20 px-4 py-2 text-sm hover:bg-white/10"
                  >
                    Close
                  </button>
                </div>
              </div>

              {imageLoading ? (
                <p className="py-10 text-center text-gray-400">
                  Loading images...
                </p>
              ) : imageError ? (
                <div className="rounded-lg border border-amber-400/20 bg-amber-400/10 p-4 text-sm text-amber-200">
                  {imageError}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                  {imageFiles.map((file) => (
                    <button
                      key={file.path}
                      type="button"
                      onClick={() => {
                        updateField("still_url", file.url);
                        setImagePickerOpen(false);
                      }}
                      className="group overflow-hidden rounded-xl border border-white/10 bg-[#080b12] text-left transition hover:border-[#e7bc70]"
                    >
                      <img
                        src={file.url}
                        alt={file.name}
                        className="h-32 w-full object-cover transition group-hover:scale-[1.02]"
                      />

                      <span className="block truncate px-3 py-2 text-xs text-gray-300">
                        {file.name}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        <footer className="mt-8 text-center text-xs text-gray-500">
          Joshflixtech Episode Management
        </footer>
      </div>
    </main>
  );
}
