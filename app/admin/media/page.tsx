
"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type MediaFile = {
  name: string;
  bucket: string;
  url: string;
  size: number;
  createdAt: string;
};

const IMAGE_BUCKET = "joshflixtech-images";
const VIDEO_BUCKET = "joshflixtech-videos";

export default function MediaLibraryPage() {
  const [checking, setChecking] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [files, setFiles] = useState<MediaFile[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [mediaType, setMediaType] = useState<"image" | "video">("image");
  const [externalUrl, setExternalUrl] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    checkAdmin();
  }, []);

  async function checkAdmin() {
    setChecking(true);
    setError("");

    const { data: sessionData, error: sessionError } =
      await supabase.auth.getSession();

    if (sessionError || !sessionData.session) {
      setIsAdmin(false);
      setChecking(false);
      return;
    }

    const { data: roleData, error: roleError } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", sessionData.session.user.id)
      .maybeSingle();

    if (roleError || roleData?.role !== "admin") {
      setIsAdmin(false);
      setChecking(false);
      return;
    }

    setIsAdmin(true);
    setChecking(false);
    await loadFiles();
  }

  async function loadFiles() {
    setLoadingFiles(true);
    setError("");

    try {
      const buckets = [IMAGE_BUCKET, VIDEO_BUCKET];
      const allFiles: MediaFile[] = [];

      for (const bucket of buckets) {
        const { data, error: listError } = await supabase.storage
          .from(bucket)
          .list("", {
            limit: 100,
            sortBy: { column: "created_at", order: "desc" },
          });

        if (listError) {
          throw new Error(listError.message);
        }

        for (const item of data || []) {
          if (!item.name || item.name.startsWith(".")) continue;

          let fileUrl = "";

          if (bucket === IMAGE_BUCKET) {
            const { data: publicData } = supabase.storage
              .from(bucket)
              .getPublicUrl(item.name);

            fileUrl = publicData.publicUrl;
          } else {
            const { data: signedData, error: signedError } =
              await supabase.storage
                .from(bucket)
                .createSignedUrl(item.name, 3600);

            if (signedError) continue;
            fileUrl = signedData.signedUrl;
          }

          allFiles.push({
            name: item.name,
            bucket,
            url: fileUrl,
            size: Number(item.metadata?.size || 0),
            createdAt: item.created_at || "",
          });
        }
      }

      setFiles(allFiles);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load media files."
      );
    } finally {
      setLoadingFiles(false);
    }
  }

  async function uploadFile() {
    setMessage("");
    setError("");

    if (!selectedFile) {
      setError("Please select a file from your computer first.");
      return;
    }

    if (mediaType === "image" && !selectedFile.type.startsWith("image/")) {
      setError("Please select an image file.");
      return;
    }

    if (mediaType === "video" && !selectedFile.type.startsWith("video/")) {
      setError("Please select a video file.");
      return;
    }

    if (selectedFile.size > 500 * 1024 * 1024) {
      setError("The file is larger than 500 MB. Please choose a smaller file.");
      return;
    }

    setUploading(true);

    const bucket =
      mediaType === "image" ? IMAGE_BUCKET : VIDEO_BUCKET;

    const safeName = selectedFile.name.replace(/[^a-zA-Z0-9._-]/g, "-");
    const filePath = `${Date.now()}-${safeName}`;

    try {
      const { error: uploadError } = await supabase.storage
        .from(bucket)
        .upload(filePath, selectedFile, {
          cacheControl: "3600",
          upsert: false,
          contentType: selectedFile.type,
        });

      if (uploadError) {
        throw new Error(uploadError.message);
      }

      setMessage("File uploaded successfully!");
      setSelectedFile(null);

      const input = document.getElementById(
        "media-file-input"
      ) as HTMLInputElement | null;

      if (input) input.value = "";

      await loadFiles();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "File upload failed."
      );
    } finally {
      setUploading(false);
    }
  }

  async function deleteFile(file: MediaFile) {
    const confirmed = window.confirm(
      `Are you sure you want to delete ${file.name}?`
    );

    if (!confirmed) return;

    setError("");
    setMessage("");

    const { error: deleteError } = await supabase.storage
      .from(file.bucket)
      .remove([file.name]);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    setMessage("File deleted successfully.");
    await loadFiles();
  }

  function addExternalUrl() {
    setError("");
    setMessage("");

    const value = externalUrl.trim();

    if (!value) {
      setError("Please paste an image or video URL.");
      return;
    }

    try {
      const parsed = new URL(value);

      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        throw new Error("Invalid protocol");
      }

      setMessage(
        "URL accepted. Copy it into the relevant poster, thumbnail, trailer or episode video URL field."
      );
    } catch {
      setError("Please enter a valid URL beginning with https:// or http://.");
    }
  }

  async function copyUrl(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setMessage("URL copied to clipboard.");
    } catch {
      setError("Could not copy the URL. Please copy it manually.");
    }
  }

  if (checking) {
    return (
      <main className="min-h-screen bg-[#080b14] p-8 text-white">
        Checking administrator access...
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="min-h-screen bg-[#080b14] p-8 text-white">
        <div className="mx-auto max-w-xl rounded-2xl border border-white/10 bg-white/5 p-8">
          <h1 className="text-2xl font-bold">Admin access required</h1>
          <p className="mt-3 text-gray-400">
            Please sign in with your Joshflixtech administrator account
            to access the Media Library.
          </p>
          <a
            href="/admin"
            className="mt-6 inline-block rounded-lg bg-blue-600 px-5 py-3 font-semibold"
          >
            Return to Admin
          </a>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#080b14] px-4 py-8 text-white sm:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.25em] text-blue-400">
              Joshflixtech Administration
            </p>
            <h1 className="mt-2 text-3xl font-bold sm:text-4xl">
              Professional Media Library
            </h1>
            <p className="mt-2 text-gray-400">
              Upload, preview and manage your images and videos.
            </p>
          </div>

          <a
            href="/admin"
            className="rounded-lg border border-white/15 px-5 py-3 text-sm font-semibold hover:bg-white/10"
          >
            Back to Dashboard
          </a>
        </div>

        {message && (
          <div className="mb-5 rounded-xl border border-green-500/30 bg-green-500/10 p-4 text-green-300">
            {message}
          </div>
        )}

        {error && (
          <div className="mb-5 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-red-300">
            {error}
          </div>
        )}

        <section className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6">
            <h2 className="text-xl font-bold">Upload from your computer</h2>
            <p className="mt-2 text-sm text-gray-400">
              Choose an image or video and upload it to your Supabase
              storage.
            </p>

            <div className="mt-6">
              <label className="mb-2 block text-sm font-semibold">
                Media type
              </label>
              <select
                value={mediaType}
                onChange={(event) => {
                  setMediaType(event.target.value as "image" | "video");
                  setSelectedFile(null);
                }}
                className="w-full rounded-lg border border-white/15 bg-[#111827] px-4 py-3 text-white"
              >
                <option value="image">Image — posters and thumbnails</option>
                <option value="video">Video — movies and episodes</option>
              </select>
            </div>

            <div className="mt-5">
              <label className="mb-2 block text-sm font-semibold">
                Select file
              </label>
              <input
                id="media-file-input"
                type="file"
                accept={mediaType === "image" ? "image/*" : "video/*"}
                onChange={(event) =>
                  setSelectedFile(event.target.files?.[0] || null)
                }
                className="w-full rounded-lg border border-white/15 bg-[#111827] p-3 text-sm text-gray-300 file:mr-4 file:rounded-md file:border-0 file:bg-blue-600 file:px-4 file:py-2 file:font-semibold file:text-white"
              />
              {selectedFile && (
                <p className="mt-3 break-all text-sm text-blue-300">
                  Selected: {selectedFile.name}
                </p>
              )}
            </div>

            <p className="mt-4 text-xs text-gray-500">
              Maximum file size in this page: 500 MB. Your Supabase bucket
              must also allow the selected file size and type.
            </p>

            <button
              onClick={uploadFile}
              disabled={uploading || !selectedFile}
              className="mt-6 w-full rounded-lg bg-blue-600 px-5 py-3 font-bold hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {uploading ? "Uploading..." : "Upload Media"}
            </button>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6">
            <h2 className="text-xl font-bold">Use an external media link</h2>
            <p className="mt-2 text-sm text-gray-400">
              Paste a URL hosted on another website or media service.
            </p>

            <label className="mt-6 mb-2 block text-sm font-semibold">
              Image or video URL
            </label>
            <input
              type="url"
              value={externalUrl}
              onChange={(event) => setExternalUrl(event.target.value)}
              placeholder="https://example.com/video.mp4"
              className="w-full rounded-lg border border-white/15 bg-[#111827] px-4 py-3 text-white outline-none focus:border-blue-500"
            />

            <button
              onClick={addExternalUrl}
              className="mt-4 w-full rounded-lg border border-blue-500 px-5 py-3 font-bold text-blue-300 hover:bg-blue-500/10"
            >
              Validate External URL
            </button>

            {externalUrl.trim() && (
              <button
                onClick={() => copyUrl(externalUrl.trim())}
                className="mt-3 w-full rounded-lg bg-white/10 px-5 py-3 font-semibold hover:bg-white/15"
              >
                Copy External URL
              </button>
            )}

            <p className="mt-5 text-xs leading-6 text-gray-500">
              External links are not uploaded or permanently saved in this
              library. After validating a link, copy it into the relevant
              movie, season or episode URL field in the admin manager.
              Use direct media file links for video playback.
            </p>
          </div>
        </section>

        <section className="mt-10">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold">Stored Media</h2>
              <p className="mt-1 text-sm text-gray-400">
                Files currently saved in your two Joshflixtech buckets.
              </p>
            </div>

            <button
              onClick={loadFiles}
              disabled={loadingFiles}
              className="rounded-lg border border-white/15 px-4 py-2 font-semibold hover:bg-white/10 disabled:opacity-50"
            >
              {loadingFiles ? "Refreshing..." : "Refresh Library"}
            </button>
          </div>

          {loadingFiles ? (
            <p className="py-10 text-center text-gray-400">
              Loading your media...
            </p>
          ) : files.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 p-12 text-center">
              <h3 className="text-lg font-semibold">Your library is empty</h3>
              <p className="mt-2 text-sm text-gray-400">
                Upload your first poster, thumbnail or video to get started.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {files.map((file) => {
                const isImage = file.bucket === IMAGE_BUCKET;

                return (
                  <article
                    key={`${file.bucket}/${file.name}`}
                    className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04]"
                  >
                    <div className="flex h-48 items-center justify-center overflow-hidden bg-black">
                      {isImage ? (
                        <img
                          src={file.url}
                          alt={file.name}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <video
                          src={file.url}
                          controls
                          preload="metadata"
                          className="h-full w-full object-contain"
                        />
                      )}
                    </div>

                    <div className="p-4">
                      <span className="rounded-full bg-blue-500/15 px-3 py-1 text-xs font-semibold text-blue-300">
                        {isImage ? "IMAGE" : "PRIVATE VIDEO"}
                      </span>

                      <p className="mt-3 break-all text-sm font-semibold">
                        {file.name}
                      </p>

                      <p className="mt-1 text-xs text-gray-500">
                        {(file.size / (1024 * 1024)).toFixed(2)} MB
                      </p>

                      <div className="mt-4 grid grid-cols-2 gap-2">
                        <button
                          onClick={() => copyUrl(file.url)}
                          className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold hover:bg-blue-500"
                        >
                          Copy URL
                        </button>

                        <button
                          onClick={() => deleteFile(file)}
                          className="rounded-lg border border-red-500/40 px-3 py-2 text-sm font-semibold text-red-300 hover:bg-red-500/10"
                        >
                          Delete
                        </button>
                      </div>

                      {file.bucket === VIDEO_BUCKET && (
                        <p className="mt-3 text-xs text-amber-300">
                          This is a temporary signed URL that expires after
                          one hour. Do not save it as your permanent video URL.
                        </p>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <footer className="mt-12 border-t border-white/10 py-6 text-center text-xs text-gray-500">
          Joshflixtech Media Library
        </footer>
      </div>
    </main>
  );
}
