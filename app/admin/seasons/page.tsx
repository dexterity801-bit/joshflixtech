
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
  description: string | null;
  release_year: number | null;
  poster_url: string | null;
  status: string;
};

type ImageFile = {
  name: string;
  path: string;
  url: string;
};

const emptyForm = {
  season_number: "1",
  title: "",
  description: "",
  release_year: "",
  poster_url: "",
  status: "published",
};

export default function ManageSeasonsPage() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const [shows, setShows] = useState<Show[]>([]);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [selectedShow, setSelectedShow] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);

  const [imagePickerOpen, setImagePickerOpen] = useState(false);
  const [images, setImages] = useState<ImageFile[]>([]);
  const [imagesLoading, setImagesLoading] = useState(false);
  const [imageError, setImageError] = useState("");

  // Record administrator actions without interrupting the main operation.
  async function recordAdminActivity(
    action: string,
    description: string,
    targetId: string
  ) {
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;

      if (!token) return;

      const response = await fetch("/api/admin/activity-logs", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action,
          target_type: "season",
          target_id: targetId,
          description,
        }),
      });

      if (!response.ok) {
        console.error("Could not record season activity:", await response.text());
      }
    } catch (error) {
      console.error("Season activity logging error:", error);
    }
  }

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
      return;
    }

    const { data, error } = await supabase
      .from("seasons")
      .select("*")
      .eq("tv_show_id", showId)
      .order("season_number");

    if (error) {
      setMessage("Could not load seasons: " + error.message);
      return;
    }

    setSeasons((data || []) as Season[]);
  }, []);

  // Load all images from the public image bucket, including subfolders.
  const loadImages = useCallback(async () => {
    setImagesLoading(true);
    setImageError("");
    setImages([]);

    const bucket = supabase.storage.from("joshflixtech-images");
    const foundImages: ImageFile[] = [];

    async function scanFolder(folderPath: string): Promise<void> {
      let offset = 0;
      const limit = 100;

      while (true) {
        const { data, error } = await bucket.list(folderPath, {
          limit,
          offset,
          sortBy: { column: "name", order: "asc" },
        });

        if (error) {
          throw new Error(error.message);
        }

        if (!data || data.length === 0) break;

        for (const item of data) {
          const fullPath = folderPath
            ? `${folderPath}/${item.name}`
            : item.name;

          if (!item.id) {
            await scanFolder(fullPath);
            continue;
          }

          const extension = item.name.split(".").pop()?.toLowerCase() || "";
          const imageExtensions = [
            "jpg",
            "jpeg",
            "png",
            "webp",
            "gif",
            "avif",
          ];

          const mimeType = item.metadata?.mimetype || "";

          if (
            !imageExtensions.includes(extension) &&
            !mimeType.startsWith("image/")
          ) {
            continue;
          }

          const { data: publicData } = bucket.getPublicUrl(fullPath);

          foundImages.push({
            name: item.name,
            path: fullPath,
            url: publicData.publicUrl,
          });
        }

        if (data.length < limit) break;
        offset += limit;
      }
    }

    try {
      await scanFolder("");
      setImages(foundImages);
    } catch (error) {
      setImageError(
        error instanceof Error
          ? error.message
          : "Could not load images from Media Library."
      );
    } finally {
      setImagesLoading(false);
    }
  }, []);

  function openImagePicker() {
    setImagePickerOpen(true);
    loadImages();
  }

  function chooseImage(image: ImageFile) {
    setForm((current) => ({
      ...current,
      poster_url: image.url,
    }));

    setImagePickerOpen(false);
    setMessage("Season poster selected successfully.");
  }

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
          setMessage("You do not have permission to manage seasons.");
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
      loadSeasons(selectedShow);
    }
  }, [authorized, selectedShow, loadSeasons]);

  function updateField(field: keyof typeof emptyForm, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function resetForm() {
    setForm(emptyForm);
    setEditingId(null);
  }

  function editSeason(season: Season) {
    setEditingId(season.id);

    setForm({
      season_number: String(season.season_number),
      title: season.title || "",
      description: season.description || "",
      release_year: season.release_year
        ? String(season.release_year)
        : "",
      poster_url: season.poster_url || "",
      status: season.status || "published",
    });

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveSeason(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedShow) {
      setMessage("Please select a TV show first.");
      return;
    }

    if (!form.title.trim()) {
      setMessage("Please enter a season title.");
      return;
    }

    const seasonNumber = Number(form.season_number);

    if (!Number.isInteger(seasonNumber) || seasonNumber < 1) {
      setMessage("Season number must be a whole number greater than zero.");
      return;
    }

    setSaving(true);
    setMessage("");

    const seasonData = {
      tv_show_id: selectedShow,
      season_number: seasonNumber,
      title: form.title.trim(),
      description: form.description.trim() || null,
      release_year: Number(form.release_year) || null,
      poster_url: form.poster_url.trim() || null,
      status: form.status,
    };

    const showTitle =
      shows.find((show) => show.id === selectedShow)?.title || "Unknown TV show";

    const wasEditing = Boolean(editingId);
    let savedSeasonId = editingId;

    if (editingId) {
      const { error } = await supabase
        .from("seasons")
        .update(seasonData)
        .eq("id", editingId);

      if (error) {
        setMessage("Error saving season: " + error.message);
        setSaving(false);
        return;
      }
    } else {
      const { data, error } = await supabase
        .from("seasons")
        .insert(seasonData)
        .select("id")
        .single();

      if (error) {
        setMessage("Error saving season: " + error.message);
        setSaving(false);
        return;
      }

      savedSeasonId = data.id;
    }

    if (savedSeasonId) {
      await recordAdminActivity(
        wasEditing ? "update_season" : "create_season",
        `${wasEditing ? "Updated" : "Created"} season ${seasonNumber}: ${form.title.trim()} for ${showTitle}`,
        savedSeasonId
      );
    }

    setMessage(
      wasEditing
        ? "Season updated successfully."
        : "Season added successfully."
    );

    resetForm();
    await loadSeasons(selectedShow);
    setSaving(false);
  }

  async function deleteSeason(id: string) {
    const confirmed = window.confirm(
      "Delete this season? Make sure you understand that episodes belonging to it may also be affected by your database rules."
    );

    if (!confirmed) return;

    const { count, error: countError } = await supabase
      .from("episodes")
      .select("id", { count: "exact", head: true })
      .eq("season_id", id);

    if (countError) {
      setMessage("Could not check this season's episodes: " + countError.message);
      return;
    }

    if ((count || 0) > 0) {
      setMessage(
        `This season contains ${count} episode(s). Delete or move those episodes before deleting the season.`
      );
      return;
    }

    const seasonToDelete = seasons.find((season) => season.id === id);
    const showTitle =
      shows.find((show) => show.id === seasonToDelete?.tv_show_id)?.title ||
      "Unknown TV show";

    const { error } = await supabase
      .from("seasons")
      .delete()
      .eq("id", id);

    if (error) {
      setMessage("Could not delete season: " + error.message);
      return;
    }

    if (seasonToDelete) {
      await recordAdminActivity(
        "delete_season",
        `Deleted season ${seasonToDelete.season_number}: ${seasonToDelete.title} from ${showTitle}`,
        id
      );
    }

    if (editingId === id) resetForm();

    setMessage("Season deleted successfully.");
    await loadSeasons(selectedShow);
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-[#080b12] text-white flex items-center justify-center">
        <p className="text-gray-300">Loading season manager...</p>
      </main>
    );
  }

  if (!authorized) {
    return (
      <main className="min-h-screen bg-[#080b12] text-white flex items-center justify-center p-6">
        <div className="max-w-md text-center">
          <h1 className="text-2xl font-bold">Access restricted</h1>
          <p className="mt-3 text-gray-400">
            You must sign in with an administrator account to manage seasons.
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
            <h1 className="mt-2 text-3xl font-bold">Season Manager</h1>
            <p className="mt-2 text-gray-400">
              Create, edit and manage seasons for your TV shows.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              href="/admin/episodes"
              className="rounded-lg border border-[#e7bc70]/40 px-5 py-3 text-sm text-[#e7bc70] hover:bg-[#e7bc70]/10"
            >
              Manage Episodes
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
              ← Back to Admin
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
            {editingId ? "Edit Season" : "Add New Season"}
          </h2>

          <div className="mb-6">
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

          {shows.length === 0 && (
            <p className="mb-5 text-sm text-amber-300">
              No TV shows found. Add a TV show to your catalogue first.
            </p>
          )}

          <form onSubmit={saveSeason} className="space-y-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm text-gray-300">
                  Season Number
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={form.season_number}
                  onChange={(event) =>
                    updateField("season_number", event.target.value)
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#080b12] p-3"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-300">
                  Season Title
                </label>
                <input
                  required
                  value={form.title}
                  onChange={(event) => updateField("title", event.target.value)}
                  placeholder="Example: Season 1"
                  className="w-full rounded-lg border border-white/10 bg-[#080b12] p-3"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-300">
                  Release Year
                </label>
                <input
                  type="number"
                  min="1900"
                  max="2100"
                  value={form.release_year}
                  onChange={(event) =>
                    updateField("release_year", event.target.value)
                  }
                  placeholder="Example: 2026"
                  className="w-full rounded-lg border border-white/10 bg-[#080b12] p-3"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-300">
                  Publishing Status
                </label>
                <select
                  value={form.status}
                  onChange={(event) => updateField("status", event.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-[#080b12] p-3"
                >
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm text-gray-300">
                Season Description
              </label>
              <textarea
                rows={3}
                value={form.description}
                onChange={(event) =>
                  updateField("description", event.target.value)
                }
                placeholder="Describe this season..."
                className="w-full rounded-lg border border-white/10 bg-[#080b12] p-3"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm text-gray-300">
                Season Poster URL
              </label>

              <input
                type="url"
                value={form.poster_url}
                onChange={(event) =>
                  updateField("poster_url", event.target.value)
                }
                placeholder="https://example.com/season-poster.jpg"
                className="w-full rounded-lg border border-white/10 bg-[#080b12] p-3"
              />

              <button
                type="button"
                onClick={openImagePicker}
                className="mt-3 rounded-lg border border-[#e7bc70]/50 px-5 py-3 text-sm font-semibold text-[#e7bc70] transition hover:bg-[#e7bc70]/10"
              >
                Choose Poster from Media Library
              </button>

              {form.poster_url && (
                <div className="mt-4">
                  <p className="mb-2 text-xs text-gray-400">Poster preview</p>
                  <img
                    src={form.poster_url}
                    alt="Season poster preview"
                    className="h-48 w-32 rounded-lg border border-white/10 object-cover"
                  />
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="submit"
                disabled={saving || !selectedShow}
                className="rounded-lg bg-[#e7bc70] px-6 py-3 font-bold text-[#080b12] transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : editingId
                    ? "Update Season"
                    : "Add Season"}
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
            <h2 className="text-xl font-bold">Seasons</h2>
            <span className="text-sm text-gray-400">
              {seasons.length} season(s)
            </span>
          </div>

          {!selectedShow ? (
            <p className="text-gray-400">Select a TV show to view its seasons.</p>
          ) : seasons.length === 0 ? (
            <p className="text-gray-400">
              No seasons have been added to this show yet.
            </p>
          ) : (
            <div className="space-y-3">
              {seasons.map((season) => (
                <article
                  key={season.id}
                  className="flex flex-col justify-between gap-4 rounded-xl border border-white/10 bg-[#080b12] p-4 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#e7bc70]">
                      Season {season.season_number} · {season.status || "published"}
                    </p>
                    <h3 className="mt-1 font-semibold">{season.title}</h3>

                    {season.poster_url && (
                      <img
                        src={season.poster_url}
                        alt={season.title}
                        className="mt-3 h-24 w-16 rounded-md object-cover"
                      />
                    )}

                    {season.release_year && (
                      <p className="mt-1 text-sm text-gray-400">
                        Release year: {season.release_year}
                      </p>
                    )}

                    {season.description && (
                      <p className="mt-1 text-sm text-gray-400">
                        {season.description}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => editSeason(season)}
                      className="rounded-lg border border-white/20 px-4 py-2 text-sm hover:bg-white/10"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteSeason(season.id)}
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

        <footer className="mt-8 text-center text-xs text-gray-500">
          Joshflixtech Season Management
        </footer>
      </div>

      {imagePickerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="max-h-[90vh] w-full max-w-5xl overflow-hidden rounded-2xl border border-white/10 bg-[#111722] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 p-5">
              <div>
                <h2 className="text-xl font-bold">Choose Season Poster</h2>
                <p className="mt-1 text-sm text-gray-400">
                  Select an image from your Joshflixtech Media Library.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setImagePickerOpen(false)}
                className="rounded-lg border border-white/20 px-4 py-2 text-sm hover:bg-white/10"
              >
                Close
              </button>
            </div>

            <div className="max-h-[70vh] overflow-y-auto p-5">
              {imagesLoading && (
                <p className="py-10 text-center text-gray-300">
                  Loading images from Media Library...
                </p>
              )}

              {imageError && (
                <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
                  {imageError}
                </div>
              )}

              {!imagesLoading && !imageError && images.length === 0 && (
                <p className="py-10 text-center text-gray-400">
                  No images found. Upload images in Admin → Media Library first.
                </p>
              )}

              {!imagesLoading && images.length > 0 && (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                  {images.map((image) => (
                    <button
                      type="button"
                      key={image.path}
                      onClick={() => chooseImage(image)}
                      className="group overflow-hidden rounded-xl border border-white/10 bg-[#080b12] text-left transition hover:border-[#e7bc70]"
                    >
                      <img
                        src={image.url}
                        alt={image.name}
                        className="h-44 w-full object-cover transition group-hover:scale-105"
                      />
                      <span className="block truncate p-3 text-xs text-gray-300">
                        {image.name}
                      </span>
                      <span className="block px-3 pb-3 text-xs font-semibold text-[#e7bc70]">
                        Select image
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-between border-t border-white/10 p-4">
              <button
                type="button"
                onClick={loadImages}
                disabled={imagesLoading}
                className="rounded-lg border border-white/20 px-4 py-2 text-sm hover:bg-white/10 disabled:opacity-50"
              >
                Refresh Images
              </button>

              <button
                type="button"
                onClick={() => setImagePickerOpen(false)}
                className="rounded-lg bg-[#e7bc70] px-5 py-2 text-sm font-bold text-[#080b12]"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
