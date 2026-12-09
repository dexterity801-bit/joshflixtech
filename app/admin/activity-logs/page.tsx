
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type ActivityLog = {
  id: string;
  admin_user_id: string | null;
  admin_email: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  description: string;
  created_at: string;
};

export default function AdminActivityLogsPage() {
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");

  const loadLogs = useCallback(async () => {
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

      const response = await fetch("/api/admin/activity-logs?limit=200", {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to load activity logs.");
      }

      setLogs(result.logs || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load activity logs."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const filteredLogs = logs.filter((log) => {
    const searchText = search.toLowerCase();

    const matchesSearch =
      log.admin_email?.toLowerCase().includes(searchText) ||
      log.action.toLowerCase().includes(searchText) ||
      log.description.toLowerCase().includes(searchText) ||
      log.target_type?.toLowerCase().includes(searchText) ||
      log.target_id?.toLowerCase().includes(searchText);

    const matchesFilter =
      filter === "all" || log.action.toLowerCase().includes(filter);

    return matchesSearch && matchesFilter;
  });

  function formatDate(date: string) {
    return new Date(date).toLocaleString();
  }

  function actionColor(action: string) {
    const value = action.toLowerCase();

    if (value.includes("delete") || value.includes("suspend")) {
      return "border-red-500/30 bg-red-500/10 text-red-300";
    }

    if (value.includes("create") || value.includes("add")) {
      return "border-emerald-500/30 bg-emerald-500/10 text-emerald-300";
    }

    if (value.includes("update") || value.includes("edit")) {
      return "border-blue-500/30 bg-blue-500/10 text-blue-300";
    }

    return "border-[#d6ad55]/30 bg-[#d6ad55]/10 text-[#d6ad55]";
  }

  return (
    <main className="min-h-screen bg-[#080808] px-4 py-8 text-white sm:px-6 lg:px-10">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              href="/admin"
              className="mb-3 inline-block text-sm text-gray-400 hover:text-[#d6ad55]"
            >
              ← Back to Admin Dashboard
            </Link>

            <h1 className="text-3xl font-bold text-[#d6ad55] sm:text-4xl">
              Admin Activity Logs
            </h1>

            <p className="mt-2 text-sm text-gray-400">
              Review actions performed by administrators.
            </p>
          </div>

          <button
            onClick={loadLogs}
            disabled={loading}
            className="rounded-lg border border-[#d6ad55] px-5 py-3 text-sm font-semibold text-[#d6ad55] transition hover:bg-[#d6ad55] hover:text-black disabled:opacity-50"
          >
            {loading ? "Refreshing..." : "↻ Refresh Logs"}
          </button>
        </div>

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-[#151515] p-5">
            <p className="text-sm text-gray-400">Loaded Activities</p>
            <p className="mt-2 text-3xl font-bold text-[#d6ad55]">
              {logs.length}
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#151515] p-5">
            <p className="text-sm text-gray-400">Administrators Recorded</p>
            <p className="mt-2 text-3xl font-bold text-[#d6ad55]">
              {new Set(logs.map((log) => log.admin_user_id).filter(Boolean)).size}
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#151515] p-5">
            <p className="text-sm text-gray-400">Matching Activities</p>
            <p className="mt-2 text-3xl font-bold text-[#d6ad55]">
              {filteredLogs.length}
            </p>
          </div>
        </div>

        <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search administrator, action or description..."
            className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-sm text-white outline-none focus:border-[#d6ad55]"
          />

          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            className="rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-sm text-white outline-none focus:border-[#d6ad55]"
          >
            <option value="all">All Activities</option>
            <option value="login">Login</option>
            <option value="create">Create / Add</option>
            <option value="update">Update / Edit</option>
            <option value="delete">Delete</option>
            <option value="suspend">Suspend</option>
            <option value="reactivate">Reactivate</option>
          </select>
        </div>

        {error && (
          <div className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
            {error}
          </div>
        )}

        <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#151515]">
          <div className="border-b border-white/10 p-5">
            <h2 className="font-semibold text-[#d6ad55]">
              Activity History
            </h2>
            <p className="mt-1 text-xs text-gray-500">
              Showing the latest 200 recorded activities.
            </p>
          </div>

          {loading ? (
            <p className="p-10 text-center text-gray-400">
              Loading administrator activities...
            </p>
          ) : filteredLogs.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-gray-300">No activity logs found.</p>
              <p className="mt-2 text-sm text-gray-500">
                Activities will appear here when administrator actions are connected to the logging API.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-gray-400">
                    <th className="px-5 py-4">Administrator</th>
                    <th className="px-5 py-4">Action</th>
                    <th className="px-5 py-4">Description</th>
                    <th className="px-5 py-4">Target</th>
                    <th className="px-5 py-4">Date & Time</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredLogs.map((log) => (
                    <tr
                      key={log.id}
                      className="border-b border-white/5 transition hover:bg-white/[0.03]"
                    >
                      <td className="px-5 py-4 text-gray-300">
                        {log.admin_email || "Unknown administrator"}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${actionColor(log.action)}`}
                        >
                          {log.action}
                        </span>
                      </td>

                      <td className="max-w-sm px-5 py-4 text-gray-300">
                        {log.description}
                      </td>

                      <td className="px-5 py-4 text-gray-400">
                        {log.target_type || "—"}
                        {log.target_id ? ` · ${log.target_id}` : ""}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-gray-400">
                        {formatDate(log.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <div className="mt-8">
          <Link
            href="/admin"
            className="rounded-lg bg-[#d6ad55] px-5 py-3 text-sm font-semibold text-black transition hover:bg-[#efc96f]"
          >
            ← Return to Admin Dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
