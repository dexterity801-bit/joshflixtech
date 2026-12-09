
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type ActiveUser = {
  id: string;
  email: string;
  activityCount: number;
  watchCount: number;
  reviewCount: number;
};

type AnalyticsData = {
  totalUsers: number;
  activeUsers: number;
  suspendedUsers: number;
  newUsersLast7Days: number;
  newUsersLast30Days: number;
  watchlistEntries: number;
  viewingRecords: number;
  totalReviews: number;
  mostActiveUsers: ActiveUser[];
};

const emptyAnalytics: AnalyticsData = {
  totalUsers: 0,
  activeUsers: 0,
  suspendedUsers: 0,
  newUsersLast7Days: 0,
  newUsersLast30Days: 0,
  watchlistEntries: 0,
  viewingRecords: 0,
  totalReviews: 0,
  mostActiveUsers: [],
};

export default function AdminAnalyticsPage() {
  const [analytics, setAnalytics] = useState<AnalyticsData>(emptyAnalytics);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session) {
        throw new Error("Your session has expired. Please log in again.");
      }

      const response = await fetch("/api/admin/analytics", {
        method: "GET",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to load analytics.");
      }

      setAnalytics(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const statCards = [
    {
      label: "Total Registered Users",
      value: analytics.totalUsers,
      detail: "All registered accounts",
      icon: "👥",
    },
    {
      label: "Active Accounts",
      value: analytics.activeUsers,
      detail: "Accounts not suspended",
      icon: "🟢",
    },
    {
      label: "Suspended Accounts",
      value: analytics.suspendedUsers,
      detail: "Currently suspended",
      icon: "🚫",
    },
    {
      label: "New Users · 7 Days",
      value: analytics.newUsersLast7Days,
      detail: "Registrations in the last 7 days",
      icon: "📈",
    },
    {
      label: "New Users · 30 Days",
      value: analytics.newUsersLast30Days,
      detail: "Registrations in the last 30 days",
      icon: "📅",
    },
    {
      label: "Watchlist Entries",
      value: analytics.watchlistEntries,
      detail: "Movies and shows saved",
      icon: "🔖",
    },
    {
      label: "Viewing Records",
      value: analytics.viewingRecords,
      detail: "Saved viewing progress records",
      icon: "▶️",
    },
    {
      label: "Total Reviews",
      value: analytics.totalReviews,
      detail: "Reviews submitted by users",
      icon: "⭐",
    },
  ];

  return (
    <main className="min-h-screen bg-[#080808] px-4 py-8 text-white sm:px-6 lg:px-10">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              href="/admin"
              className="mb-3 inline-block text-sm text-gray-400 transition hover:text-[#d6ad55]"
            >
              ← Back to Admin Dashboard
            </Link>

            <h1 className="text-3xl font-bold text-[#d6ad55] sm:text-4xl">
              User Analytics
            </h1>

            <p className="mt-2 text-sm text-gray-400">
              Monitor registrations, account status and platform activity.
            </p>
          </div>

          <button
            onClick={loadAnalytics}
            disabled={loading}
            className="rounded-lg border border-[#d6ad55] px-5 py-3 text-sm font-semibold text-[#d6ad55] transition hover:bg-[#d6ad55] hover:text-black disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "Refreshing..." : "↻ Refresh Analytics"}
          </button>
        </div>

        {error && (
          <div className="mb-6 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
            {error}
            <button
              onClick={loadAnalytics}
              className="ml-3 font-semibold underline"
            >
              Try again
            </button>
          </div>
        )}

        <section className="mb-10">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-semibold">Platform Overview</h2>
            <span className="text-xs text-gray-500">
              {loading ? "Updating..." : "Latest available figures"}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {statCards.map((card) => (
              <div
                key={card.label}
                className="rounded-2xl border border-white/10 bg-[#151515] p-5 transition hover:border-[#d6ad55]/50"
              >
                <div className="mb-4 flex items-center justify-between">
                  <span className="text-sm text-gray-400">
                    {card.label}
                  </span>
                  <span className="text-2xl">{card.icon}</span>
                </div>

                <div className="text-3xl font-bold text-[#d6ad55]">
                  {loading ? "—" : card.value.toLocaleString()}
                </div>

                <p className="mt-2 text-xs text-gray-500">
                  {card.detail}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-white/10 bg-[#151515] p-5 sm:p-7">
          <div className="mb-6">
            <h2 className="text-xl font-semibold text-[#d6ad55]">
              Most Active Users
            </h2>
            <p className="mt-1 text-sm text-gray-400">
              Ranked by recorded viewing activity and submitted reviews.
            </p>
          </div>

          {loading ? (
            <p className="py-8 text-center text-gray-400">
              Loading user activity...
            </p>
          ) : analytics.mostActiveUsers.length === 0 ? (
            <p className="py-8 text-center text-gray-400">
              No user activity has been recorded yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-gray-400">
                    <th className="px-4 py-4">Rank</th>
                    <th className="px-4 py-4">User Email</th>
                    <th className="px-4 py-4">Viewing Records</th>
                    <th className="px-4 py-4">Reviews</th>
                    <th className="px-4 py-4">Total Activity</th>
                  </tr>
                </thead>

                <tbody>
                  {analytics.mostActiveUsers.map((user, index) => (
                    <tr
                      key={user.id}
                      className="border-b border-white/5 transition hover:bg-white/[0.03]"
                    >
                      <td className="px-4 py-4 font-bold text-[#d6ad55]">
                        #{index + 1}
                      </td>
                      <td className="px-4 py-4 text-gray-200">
                        {user.email}
                      </td>
                      <td className="px-4 py-4">
                        {user.watchCount.toLocaleString()}
                      </td>
                      <td className="px-4 py-4">
                        {user.reviewCount.toLocaleString()}
                      </td>
                      <td className="px-4 py-4 font-semibold text-[#d6ad55]">
                        {user.activityCount.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/admin/users"
            className="rounded-lg bg-[#d6ad55] px-5 py-3 text-sm font-semibold text-black transition hover:bg-[#efc96f]"
          >
            Manage Users →
          </Link>

          <Link
            href="/admin"
            className="rounded-lg border border-white/20 px-5 py-3 text-sm font-semibold text-white transition hover:border-[#d6ad55] hover:text-[#d6ad55]"
          >
            Admin Dashboard
          </Link>
        </div>

        <p className="mt-8 text-xs text-gray-600">
          Active accounts means accounts that are not currently suspended.
          It does not indicate that a user is online.
        </p>
      </div>
    </main>
  );
}
