
"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type UserDetails = {
  user: {
    id: string;
    email?: string;
    created_at?: string;
    last_sign_in_at?: string;
    email_confirmed_at?: string;
    banned_until?: string | null;
  };
  profile: any;
  roles: any[];
  watchlist: any[];
  watchProgress: any[];
  reviews: any[];
};

function formatDate(value?: string | null) {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Not available";

  return date.toLocaleString();
}

function getProfileName(profile: any, email?: string) {
  return (
    profile?.full_name ||
    profile?.display_name ||
    profile?.username ||
    profile?.name ||
    email?.split("@")[0] ||
    "User"
  );
}

function getPoster(item: any) {
  return (
    item?.catalogue?.poster_url ||
    item?.poster_url ||
    item?.show?.poster_url ||
    ""
  );
}

function getProgress(item: any) {
  const duration = Number(
    item?.duration || item?.total_duration || item?.video_duration || 0
  );

  const watched = Number(
    item?.progress || item?.progress_seconds || item?.watched_seconds || 0
  );

  if (duration > 0) {
    return Math.min(100, Math.max(0, Math.round((watched / duration) * 100)));
  }

  const percentage = Number(item?.progress_percentage);

  return Number.isFinite(percentage)
    ? Math.min(100, Math.max(0, Math.round(percentage)))
    : 0;
}

function UserDetailsContent() {
  const params = useParams<{ userId: string }>();
  const router = useRouter();
  const userId = params.userId;

  const [details, setDetails] = useState<UserDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadUserDetails() {
      try {
        setLoading(true);
        setError("");

        const {
          data: { session },
          error: sessionError,
        } = await supabase.auth.getSession();

        if (sessionError || !session?.access_token) {
          throw new Error("Your session has expired. Please sign in again.");
        }

        const response = await fetch(
          `/api/admin/users/${encodeURIComponent(userId)}`,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${session.access_token}`,
            },
            cache: "no-store",
          }
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result?.error || "Unable to load user details."
          );
        }

        if (active) {
          setDetails(result);
        }
      } catch (err) {
        console.error("USER DETAILS PAGE ERROR:", err);

        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load user details."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    if (userId) {
      loadUserDetails();
    }

    return () => {
      active = false;
    };
  }, [userId]);

  if (loading) {
    return (
      <main className="min-h-screen bg-[#090909] px-5 py-12 text-white">
        <div className="mx-auto max-w-6xl">
          <p className="text-gray-400">Loading user details...</p>
        </div>
      </main>
    );
  }

  if (error || !details) {
    return (
      <main className="min-h-screen bg-[#090909] px-5 py-12 text-white">
        <div className="mx-auto max-w-4xl">
          <Link
            href="/admin/users"
            className="mb-8 inline-block text-sm text-[#d6aa55] hover:underline"
          >
            ← Back to User Management
          </Link>

          <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-6">
            <h1 className="text-xl font-bold text-red-400">
              Unable to load user
            </h1>
            <p className="mt-2 text-sm text-gray-300">
              {error || "Unable to load user details."}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="mt-5 rounded-lg bg-[#d6aa55] px-5 py-2 text-sm font-bold text-black hover:bg-[#edc879]"
            >
              Try Again
            </button>
          </div>
        </div>
      </main>
    );
  }

  const { user, profile, roles, watchlist, watchProgress, reviews } = details;

  const isSuspended =
    !!user.banned_until &&
    new Date(user.banned_until).getTime() > Date.now();

  const name = getProfileName(profile, user.email);

  const avatar =
    profile?.avatar_url ||
    profile?.profile_image ||
    profile?.image_url ||
    "";

  return (
    <main className="min-h-screen bg-[#090909] px-4 py-8 text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              href="/admin/users"
              className="text-sm text-[#d6aa55] hover:underline"
            >
              ← Back to User Management
            </Link>

            <h1 className="mt-4 text-3xl font-black">
              User Details
            </h1>

            <p className="mt-1 text-sm text-gray-500">
              Account information and platform activity
            </p>
          </div>

          <button
            onClick={() => router.refresh()}
            className="rounded-lg border border-white/10 px-4 py-2 text-sm text-gray-300 hover:bg-white/10"
          >
            Refresh Page
          </button>
        </div>

        {/* USER PROFILE */}
        <section className="rounded-2xl border border-white/10 bg-[#141414] p-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#d6aa55] bg-[#242424]">
              {avatar ? (
                <img
                  src={avatar}
                  alt={name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="text-3xl font-bold text-[#d6aa55]">
                  {name.charAt(0).toUpperCase()}
                </span>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <h2 className="text-2xl font-bold">{name}</h2>

              <p className="mt-1 break-all text-sm text-gray-400">
                {user.email || "No email available"}
              </p>

              <p className="mt-2 break-all text-xs text-gray-600">
                User ID: {user.id}
              </p>

              <div className="mt-4 flex flex-wrap gap-2">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    isSuspended
                      ? "bg-red-500/15 text-red-400"
                      : "bg-green-500/15 text-green-400"
                  }`}
                >
                  {isSuspended ? "Suspended" : "Active"}
                </span>

                {roles?.map((role, index) => (
                  <span
                    key={`${role.role}-${index}`}
                    className="rounded-full border border-[#d6aa55]/30 bg-[#d6aa55]/10 px-3 py-1 text-xs font-bold text-[#d6aa55]"
                  >
                    {role.role}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ACCOUNT INFORMATION */}
        <section className="mt-6">
          <h2 className="mb-4 text-xl font-bold">
            Account Information
          </h2>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                label: "Registration Date",
                value: formatDate(user.created_at),
              },
              {
                label: "Last Sign In",
                value: formatDate(user.last_sign_in_at),
              },
              {
                label: "Email Confirmation",
                value: formatDate(user.email_confirmed_at),
              },
              {
                label: "Account Status",
                value: isSuspended ? "Suspended" : "Active",
              },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-white/10 bg-[#141414] p-5"
              >
                <p className="text-xs uppercase tracking-wider text-gray-500">
                  {item.label}
                </p>
                <p className="mt-3 text-sm font-semibold text-gray-200">
                  {item.value}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* ACTIVITY COUNTS */}
        <section className="mt-8">
          <h2 className="mb-4 text-xl font-bold">
            Platform Activity
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {[
              {
                label: "Watchlist Items",
                value: watchlist?.length || 0,
              },
              {
                label: "Viewing Records",
                value: watchProgress?.length || 0,
              },
              {
                label: "Reviews",
                value: reviews?.length || 0,
              },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-white/10 bg-[#141414] p-6"
              >
                <p className="text-sm text-gray-400">{item.label}</p>
                <p className="mt-3 text-3xl font-black text-[#d6aa55]">
                  {item.value}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* WATCHLIST */}
        <section className="mt-10">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-xl font-bold">My Watchlist</h2>
            <span className="text-sm text-gray-500">
              {watchlist?.length || 0} items
            </span>
          </div>

          {!watchlist?.length ? (
            <div className="rounded-xl border border-white/10 bg-[#141414] p-8 text-center text-sm text-gray-500">
              This user has no watchlist items yet.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              {watchlist.map((item, index) => {
                const catalogue = item.catalogue;

                return (
                  <div
                    key={item.id || index}
                    className="overflow-hidden rounded-xl border border-white/10 bg-[#141414]"
                  >
                    {getPoster(item) ? (
                      <img
                        src={getPoster(item)}
                        alt={catalogue?.title || "Watchlist item"}
                        className="aspect-[2/3] w-full object-cover"
                      />
                    ) : (
                      <div className="flex aspect-[2/3] items-center justify-center bg-[#222] text-xs text-gray-500">
                        No Poster
                      </div>
                    )}

                    <div className="p-3">
                      <h3 className="line-clamp-2 text-sm font-bold">
                        {catalogue?.title || item.title || "Unknown Title"}
                      </h3>

                      <p className="mt-1 text-xs text-gray-500">
                        {catalogue?.content_type || "Media"}
                      </p>

                      {catalogue?.release_year && (
                        <p className="mt-1 text-xs text-gray-500">
                          {catalogue.release_year}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* VIEWING HISTORY */}
        <section className="mt-10">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-xl font-bold">Viewing History</h2>
            <span className="text-sm text-gray-500">
              {watchProgress?.length || 0} records
            </span>
          </div>

          {!watchProgress?.length ? (
            <div className="rounded-xl border border-white/10 bg-[#141414] p-8 text-center text-sm text-gray-500">
              No viewing history available for this user.
            </div>
          ) : (
            <div className="space-y-3">
              {watchProgress.map((item, index) => {
                const title =
                  item.show?.title ||
                  item.catalogue?.title ||
                  item.title ||
                  "Unknown Title";

                const episodeTitle = item.episode?.title;
                const percentage = getProgress(item);

                return (
                  <div
                    key={item.id || index}
                    className="flex flex-col gap-4 rounded-xl border border-white/10 bg-[#141414] p-4 sm:flex-row sm:items-center"
                  >
                    {getPoster(item) ? (
                      <img
                        src={getPoster(item)}
                        alt={title}
                        className="h-24 w-16 rounded-lg object-cover"
                      />
                    ) : (
                      <div className="flex h-24 w-16 shrink-0 items-center justify-center rounded-lg bg-[#252525] text-xs text-gray-600">
                        No Image
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <h3 className="font-bold">{title}</h3>

                      {episodeTitle && (
                        <p className="mt-1 text-sm text-gray-400">
                          Season {item.season?.season_number ?? "?"}
                          {" · "}
                          Episode {item.episode?.episode_number ?? "?"}
                          {" · "}
                          {episodeTitle}
                        </p>
                      )}

                      <p className="mt-2 text-xs text-gray-500">
                        Last updated:{" "}
                        {formatDate(item.updated_at || item.created_at)}
                      </p>

                      <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-[#d6aa55]"
                          style={{ width: `${percentage}%` }}
                        />
                      </div>

                      <p className="mt-1 text-xs text-gray-500">
                        {percentage}% watched
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* REVIEWS */}
        <section className="mt-10 pb-12">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-xl font-bold">User Reviews</h2>
            <span className="text-sm text-gray-500">
              {reviews?.length || 0} reviews
            </span>
          </div>

          {!reviews?.length ? (
            <div className="rounded-xl border border-white/10 bg-[#141414] p-8 text-center text-sm text-gray-500">
              This user has not written any reviews yet.
            </div>
          ) : (
            <div className="space-y-4">
              {reviews.map((review, index) => (
                <article
                  key={review.id || index}
                  className="rounded-xl border border-white/10 bg-[#141414] p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="font-bold">
                      {review.catalogue?.title ||
                        review.title ||
                        "Review"}
                    </h3>

                    {review.rating != null && (
                      <span className="rounded-lg bg-[#d6aa55]/10 px-3 py-1 text-sm font-bold text-[#d6aa55]">
                        ★ {review.rating}
                      </span>
                    )}
                  </div>

                  <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-gray-300">
                    {review.content ||
                      review.review ||
                      review.comment ||
                      "No written review."}
                  </p>

                  <p className="mt-4 text-xs text-gray-600">
                    Posted: {formatDate(review.created_at)}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

export default function UserDetailsPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#090909] p-8 text-white">
          Loading user details...
        </main>
      }
    >
      <UserDetailsContent />
    </Suspense>
  );
}
