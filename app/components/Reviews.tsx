
"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type ReviewRow = {
  id: string;
  catalogue_id: string;
  user_id: string;
  rating: number;
  review_text: string;
  created_at: string;
  updated_at: string;
};

type ProfileRow = {
  id: string;
  display_name: string | null;
};

type Review = ReviewRow & {
  display_name: string;
};

type ReviewsProps = {
  catalogueId: string;
};

export default function Reviews({ catalogueId }: ReviewsProps) {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [userId, setUserId] = useState<string | null>(null);

  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const ownReview = reviews.find(
    (review) => review.user_id === userId
  );

  const averageRating =
    reviews.length > 0
      ? reviews.reduce((total, review) => total + review.rating, 0) /
        reviews.length
      : 0;

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setError("");

    const { data, error: reviewError } = await supabase
      .from("reviews")
      .select(
        "id, catalogue_id, user_id, rating, review_text, created_at, updated_at"
      )
      .eq("catalogue_id", catalogueId)
      .order("created_at", { ascending: false });

    if (reviewError) {
      console.error("Reviews loading error:", reviewError.message);
      setError("Unable to load reviews. Please try again.");
      setLoading(false);
      return;
    }

    const reviewRows = (data ?? []) as ReviewRow[];

    const userIds = Array.from(
      new Set(reviewRows.map((review) => review.user_id))
    );

    let profileMap = new Map<string, string>();

    if (userIds.length > 0) {
      const { data: profiles, error: profileError } = await supabase
        .from("profiles")
        .select("id, display_name")
        .in("id", userIds);

      if (!profileError && profiles) {
        profileMap = new Map(
          (profiles as ProfileRow[]).map((profile) => [
            profile.id,
            profile.display_name?.trim() || "Joshflixtech Member",
          ])
        );
      }
    }

    const formattedReviews: Review[] = reviewRows.map((review) => ({
      ...review,
      display_name:
        profileMap.get(review.user_id) || "Joshflixtech Member",
    }));

    setReviews(formattedReviews);
    setLoading(false);
  }, [catalogueId]);

  useEffect(() => {
    let active = true;

    async function loadUser() {
      const { data } = await supabase.auth.getUser();

      if (active) {
        setUserId(data.user?.id ?? null);
      }
    }

    void loadUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user?.id ?? null);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  useEffect(() => {
    if (ownReview) {
      setRating(ownReview.rating);
      setReviewText(ownReview.review_text);
    } else {
      setRating(5);
      setReviewText("");
    }
  }, [ownReview?.id, ownReview?.rating, ownReview?.review_text]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setMessage("");

    if (!userId) {
      window.location.href = "/login";
      return;
    }

    const trimmedText = reviewText.trim();

    if (trimmedText.length < 3) {
      setError("Your review must contain at least 3 characters.");
      return;
    }

    if (trimmedText.length > 2000) {
      setError("Your review cannot exceed 2,000 characters.");
      return;
    }

    if (rating < 1 || rating > 5) {
      setError("Please select a rating between 1 and 5 stars.");
      return;
    }

    setSaving(true);

    const { error: saveError } = await supabase
      .from("reviews")
      .upsert(
        {
          catalogue_id: catalogueId,
          user_id: userId,
          rating,
          review_text: trimmedText,
          updated_at: new Date().toISOString(),
        },
        {
          onConflict: "catalogue_id,user_id",
        }
      );

    if (saveError) {
      console.error("Review submission error:", saveError.message);
      setError("Your review could not be saved. Please try again.");
      setSaving(false);
      return;
    }

    setMessage(
      ownReview
        ? "Your review has been updated successfully."
        : "Thank you! Your review has been published."
    );

    await loadReviews();
    setSaving(false);
  }

  async function handleDelete() {
    if (!userId || !ownReview) return;

    const confirmed = window.confirm(
      "Are you sure you want to delete your review?"
    );

    if (!confirmed) return;

    setDeleting(true);
    setError("");
    setMessage("");

    const { error: deleteError } = await supabase
      .from("reviews")
      .delete()
      .eq("id", ownReview.id)
      .eq("user_id", userId);

    if (deleteError) {
      console.error("Review deletion error:", deleteError.message);
      setError("Unable to delete your review. Please try again.");
      setDeleting(false);
      return;
    }

    setRating(5);
    setReviewText("");
    setMessage("Your review has been deleted.");

    await loadReviews();
    setDeleting(false);
  }

  function renderStars(value: number, size = "text-lg") {
    return (
      <span className={`${size} tracking-wide text-[#e7bc70]`}>
        {"★".repeat(value)}
        <span className="text-gray-600">
          {"★".repeat(5 - value)}
        </span>
      </span>
    );
  }

  return (
    <section className="border-t border-white/10 pt-8">
      <div className="mb-7">
        <p className="text-xs font-bold uppercase tracking-[0.3em] text-[#d6aa55]">
          Community feedback
        </p>

        <h3 className="mt-2 text-2xl font-black sm:text-3xl">
          Reviews & Ratings
        </h3>

        <p className="mt-2 text-sm text-gray-400">
          Share your thoughts and see what other viewers think.
        </p>
      </div>

      {/* RATING SUMMARY */}
      <div className="mb-8 flex flex-wrap items-center gap-6 rounded-2xl border border-[#d6aa55]/20 bg-[#d6aa55]/5 p-5">
        <div>
          <p className="text-4xl font-black text-[#e7bc70]">
            {reviews.length > 0 ? averageRating.toFixed(1) : "—"}
          </p>

          <div className="mt-1">
            {renderStars(Math.round(averageRating))}
          </div>

          <p className="mt-2 text-xs text-gray-400">
            Average rating
          </p>
        </div>

        <div className="h-14 w-px bg-white/10" />

        <div>
          <p className="text-3xl font-black text-white">
            {reviews.length}
          </p>

          <p className="mt-2 text-xs text-gray-400">
            {reviews.length === 1 ? "Viewer review" : "Viewer reviews"}
          </p>
        </div>
      </div>

      {/* REVIEW FORM */}
      <div className="mb-9 rounded-2xl border border-white/10 bg-white/[0.03] p-5 sm:p-6">
        <h4 className="text-lg font-bold">
          {ownReview ? "Update Your Review" : "Write a Review"}
        </h4>

        <p className="mt-1 text-sm text-gray-400">
          Rate this title and tell other viewers what you think.
        </p>

        {!userId && (
          <div className="mt-5 rounded-xl border border-[#d6aa55]/20 bg-[#d6aa55]/5 p-4">
            <p className="text-sm text-gray-300">
              Sign in to share your rating and review.
            </p>

            <a
              href="/login"
              className="mt-3 inline-flex rounded-full bg-[#d6aa55] px-5 py-2.5 text-sm font-bold text-black transition hover:bg-[#edc77d]"
            >
              Sign In to Review
            </a>
          </div>
        )}

        {userId && (
          <form onSubmit={handleSubmit} className="mt-5">
            <label className="block text-sm font-semibold text-gray-300">
              Your rating
            </label>

            <div className="mt-3 flex gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  aria-label={`Rate ${star} out of 5 stars`}
                  className={`text-3xl transition hover:scale-110 ${
                    star <= rating
                      ? "text-[#e7bc70]"
                      : "text-gray-600"
                  }`}
                >
                  ★
                </button>
              ))}
            </div>

            <p className="mt-2 text-xs text-gray-500">
              {rating} out of 5 stars
            </p>

            <label
              htmlFor="reviewText"
              className="mt-6 block text-sm font-semibold text-gray-300"
            >
              Your review
            </label>

            <textarea
              id="reviewText"
              value={reviewText}
              onChange={(event) => setReviewText(event.target.value)}
              placeholder="What did you think about this movie or TV show?"
              rows={5}
              maxLength={2000}
              required
              className="mt-3 w-full resize-y rounded-xl border border-white/10 bg-black/30 p-4 text-sm leading-6 text-white outline-none transition placeholder:text-gray-600 focus:border-[#d6aa55]"
            />

            <div className="mt-2 flex justify-between text-xs text-gray-500">
              <span>Minimum 3 characters</span>
              <span>{reviewText.length}/2000</span>
            </div>

            <div className="mt-5 flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={saving}
                className="rounded-full bg-gradient-to-r from-[#d6aa55] to-[#f0d08a] px-7 py-3 text-sm font-black text-black transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : ownReview
                    ? "Update Review"
                    : "Publish Review"}
              </button>

              {ownReview && (
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="rounded-full border border-red-500/30 px-6 py-3 text-sm font-semibold text-red-400 transition hover:bg-red-500/10 disabled:opacity-50"
                >
                  {deleting ? "Deleting..." : "Delete My Review"}
                </button>
              )}
            </div>
          </form>
        )}

        {error && (
          <p className="mt-4 rounded-xl border border-red-500/20 bg-red-500/5 p-3 text-sm text-red-300">
            {error}
          </p>
        )}

        {message && (
          <p className="mt-4 rounded-xl border border-green-500/20 bg-green-500/5 p-3 text-sm text-green-300">
            {message}
          </p>
        )}
      </div>

      {/* COMMUNITY REVIEWS */}
      <div>
        <div className="mb-5 flex items-center justify-between gap-3">
          <h4 className="text-xl font-black">
            Viewer Reviews
          </h4>

          <span className="text-xs text-gray-500">
            {reviews.length} total
          </span>
        </div>

        {loading && (
          <p className="py-8 text-center text-sm text-gray-400">
            Loading viewer reviews...
          </p>
        )}

        {!loading && reviews.length === 0 && !error && (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center">
            <div className="text-4xl text-[#d6aa55]">★</div>

            <h5 className="mt-3 font-bold text-white">
              Be the first to review!
            </h5>

            <p className="mt-2 text-sm text-gray-400">
              No one has reviewed this title yet. Share your opinion with the Joshflixtech community.
            </p>
          </div>
        )}

        {!loading && reviews.length > 0 && (
          <div className="space-y-4">
            {reviews.map((review) => (
              <article
                key={review.id}
                className="rounded-2xl border border-white/10 bg-white/[0.03] p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h5 className="font-bold text-white">
                        {review.display_name}
                      </h5>

                      {review.user_id === userId && (
                        <span className="rounded-full border border-[#d6aa55]/30 bg-[#d6aa55]/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#e7bc70]">
                          Your Review
                        </span>
                      )}
                    </div>

                    <p className="mt-1 text-xs text-gray-500">
                      {new Date(review.created_at).toLocaleDateString(
                        undefined,
                        {
                          year: "numeric",
                          month: "long",
                          day: "numeric",
                        }
                      )}
                    </p>
                  </div>

                  <div>{renderStars(review.rating)}</div>
                </div>

                <p className="mt-4 whitespace-pre-line text-sm leading-7 text-gray-300">
                  {review.review_text}
                </p>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
