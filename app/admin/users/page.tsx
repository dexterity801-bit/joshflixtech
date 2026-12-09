
"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type AdminUser = {
  id: string;
  email: string;
  created_at: string;
  last_sign_in_at: string | null;
  email_confirmed_at: string | null;
  banned_until: string | null;
};

type ApiResult = {
  error?: string;
  account?: string;
  userId?: string;
  detectedRole?: string | null;
  roleLookupError?: string | null;
  users?: AdminUser[];
  total?: number;
  message?: string;
  banned_until?: string | null;
};

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [diagnostics, setDiagnostics] = useState<ApiResult | null>(null);
  const [total, setTotal] = useState(0);
  const [currentUserId, setCurrentUserId] = useState("");
  const [deletingId, setDeletingId] = useState("");
  const [updatingId, setUpdatingId] = useState("");

  useEffect(() => {
    let active = true;

    async function loadUsers() {
      try {
        setLoading(true);
        setError("");
        setDiagnostics(null);

        const { data, error: sessionError } =
          await supabase.auth.getSession();

        if (sessionError || !data.session) {
          throw new Error("Please sign in first.");
        }

        if (active) {
          setCurrentUserId(data.session.user.id);
        }

        const response = await fetch("/api/admin/users", {
          method: "GET",
          headers: {
            Authorization: `Bearer ${data.session.access_token}`,
          },
          cache: "no-store",
        });

        const result: ApiResult = await response.json();

        if (!response.ok) {
          if (active) {
            setError(result.error || "Could not load users.");
            setDiagnostics(result);
          }
          return;
        }

        if (active) {
          setUsers(result.users ?? []);
          setTotal(result.total ?? result.users?.length ?? 0);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Something went wrong."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadUsers();

    return () => {
      active = false;
    };
  }, []);

  const filteredUsers = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) return users;

    return users.filter(
      (user) =>
        (user.email || "").toLowerCase().includes(term) ||
        user.id.toLowerCase().includes(term)
    );
  }, [users, search]);

  function isSuspended(user: AdminUser) {
    return (
      Boolean(user.banned_until) &&
      new Date(user.banned_until as string).getTime() > Date.now()
    );
  }

  async function handleStatusChange(
    user: AdminUser,
    action: "suspend" | "activate"
  ) {
    if (user.id === currentUserId) {
      setError("You cannot change your own administrator account.");
      return;
    }

    const actionText = action === "suspend" ? "suspend" : "reactivate";

    if (
      !window.confirm(
        `Are you sure you want to ${actionText} ${user.email}?`
      )
    ) {
      return;
    }

    try {
      setUpdatingId(user.id);
      setError("");
      setNotice("");

      const { data, error: sessionError } =
        await supabase.auth.getSession();

      if (sessionError || !data.session) {
        throw new Error("Your session has expired. Please sign in again.");
      }

      const response = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data.session.access_token}`,
        },
        body: JSON.stringify({
          userId: user.id,
          action,
        }),
      });

      const result: ApiResult = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not update account status.");
      }

      setUsers((previousUsers) =>
        previousUsers.map((item) =>
          item.id === user.id
            ? {
                ...item,
                banned_until: result.banned_until ?? null,
              }
            : item
        )
      );

      setNotice(
        action === "suspend"
          ? `${user.email} has been suspended.`
          : `${user.email} has been reactivated.`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while updating the account."
      );
    } finally {
      setUpdatingId("");
    }
  }

  async function handleDelete(user: AdminUser) {
    if (user.id === currentUserId) {
      setError("You cannot delete your own administrator account.");
      return;
    }

    if (
      !window.confirm(
        `Are you sure you want to permanently delete ${user.email}?\n\nThis action cannot be undone.`
      )
    ) {
      return;
    }

    try {
      setDeletingId(user.id);
      setError("");
      setNotice("");

      const { data, error: sessionError } =
        await supabase.auth.getSession();

      if (sessionError || !data.session) {
        throw new Error("Your session has expired. Please sign in again.");
      }

      const response = await fetch("/api/admin/users", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data.session.access_token}`,
        },
        body: JSON.stringify({ userId: user.id }),
      });

      const result: ApiResult = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not delete this account.");
      }

      setUsers((previousUsers) =>
        previousUsers.filter((item) => item.id !== user.id)
      );

      setTotal((previousTotal) => Math.max(0, previousTotal - 1));
      setNotice(`${user.email} was deleted successfully.`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while deleting the user."
      );
    } finally {
      setDeletingId("");
    }
  }

  return (
    <main className="min-h-screen bg-[#08090d] px-5 py-10 text-white">
      <div className="mx-auto max-w-7xl">
        <Link
          href="/admin"
          className="text-sm font-semibold text-[#e7bc70] hover:text-white"
        >
          ← Back to Admin Dashboard
        </Link>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-[#d6aa55]">
              Account Control
            </p>

            <h1 className="mt-2 text-3xl font-black sm:text-4xl">
              User Management
            </h1>

            <p className="mt-2 text-sm text-gray-400">
              Manage and view registered Joshflixtech accounts.
            </p>
          </div>

          <div className="rounded-2xl border border-[#d6aa55]/30 bg-[#111219] px-6 py-4">
            <p className="text-sm text-gray-400">Total Registered Users</p>
            <p className="mt-1 text-3xl font-black text-[#e7bc70]">
              {loading ? "..." : total}
            </p>
          </div>
        </div>

        {error && (
          <div className="mt-8 rounded-xl border border-red-500/30 bg-red-500/10 p-5">
            <p className="font-semibold text-red-300">{error}</p>

            {diagnostics && (
              <div className="mt-4 space-y-2 text-sm text-gray-300">
                <p>
                  <strong>Authenticated account:</strong>{" "}
                  {diagnostics.account || "Not provided"}
                </p>
                <p>
                  <strong>Authenticated user ID:</strong>{" "}
                  {diagnostics.userId || "Not provided"}
                </p>
                <p>
                  <strong>Detected role:</strong>{" "}
                  {diagnostics.detectedRole ?? "NULL"}
                </p>
                <p>
                  <strong>Role lookup error:</strong>{" "}
                  {diagnostics.roleLookupError || "None"}
                </p>
              </div>
            )}
          </div>
        )}

        {notice && (
          <div className="mt-8 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-5 text-emerald-300">
            {notice}
          </div>
        )}

        <section className="mt-8 overflow-hidden rounded-2xl border border-white/10 bg-[#111219]">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 px-5 py-5">
            <div>
              <h2 className="text-lg font-bold">Registered Accounts</h2>
              <p className="mt-1 text-xs text-gray-500">
                {loading
                  ? "Loading accounts..."
                  : `Showing ${filteredUsers.length} of ${total} accounts`}
              </p>
            </div>
          </div>

          <div className="border-b border-white/10 p-5">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by email address or user ID..."
              className="w-full rounded-xl border border-white/10 bg-[#08090d] px-5 py-4 text-sm text-white outline-none placeholder:text-gray-600 focus:border-[#d6aa55]"
            />
          </div>

          {loading ? (
            <p className="p-10 text-center text-gray-400">
              Loading registered users...
            </p>
          ) : filteredUsers.length === 0 && !error ? (
            <p className="p-10 text-center text-gray-400">
              {search ? "No users match your search." : "No users found."}
            </p>
          ) : filteredUsers.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1200px] text-left text-sm">
                <thead className="bg-white/[0.03] text-xs uppercase tracking-wider text-gray-500">
                  <tr>
                    <th className="px-5 py-4">Email Address</th>
                    <th className="px-5 py-4">Date Joined</th>
                    <th className="px-5 py-4">Last Sign In</th>
                    <th className="px-5 py-4">Email Status</th>
                    <th className="px-5 py-4">Account Status</th>
                    <th className="px-5 py-4">Actions</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-white/5">
                  {filteredUsers.map((user) => {
                    const isCurrentUser = user.id === currentUserId;
                    const suspended = isSuspended(user);
                    const busy =
                      deletingId === user.id || updatingId === user.id;

                    return (
                      <tr key={user.id} className="hover:bg-white/[0.025]">
                        <td className="px-5 py-4">
                          <p className="font-semibold text-white">
                            {user.email || "No email"}
                          </p>
                          <p className="mt-1 text-xs text-gray-500">
                            ID: {user.id}
                          </p>
                        </td>

                        <td className="px-5 py-4 text-gray-400">
                          {new Date(user.created_at).toLocaleDateString()}
                        </td>

                        <td className="px-5 py-4 text-gray-400">
                          {user.last_sign_in_at
                            ? new Date(user.last_sign_in_at).toLocaleDateString()
                            : "Never"}
                        </td>

                        <td className="px-5 py-4">
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-semibold ${
                              user.email_confirmed_at
                                ? "bg-emerald-500/10 text-emerald-300"
                                : "bg-amber-500/10 text-amber-300"
                            }`}
                          >
                            {user.email_confirmed_at ? "Confirmed" : "Pending"}
                          </span>
                        </td>

                        <td className="px-5 py-4">
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-semibold ${
                              suspended
                                ? "bg-red-500/10 text-red-300"
                                : "bg-emerald-500/10 text-emerald-300"
                            }`}
                          >
                            {suspended ? "Suspended" : "Active"}
                          </span>
                        </td>

                        <td className="px-5 py-4">
                          <div className="flex flex-wrap gap-2">
                            <Link
                              href={`/admin/users/${user.id}`}
                              className="rounded-lg border border-[#d6aa55]/40 bg-[#d6aa55]/10 px-3 py-2 text-xs font-bold text-[#e7bc70] transition hover:bg-[#d6aa55] hover:text-black"
                            >
                              View Details
                            </Link>

                            {!isCurrentUser && (
                              <>
                                <button
                                  onClick={() =>
                                    handleStatusChange(
                                      user,
                                      suspended ? "activate" : "suspend"
                                    )
                                  }
                                  disabled={busy}
                                  className={`rounded-lg px-3 py-2 text-xs font-bold transition disabled:opacity-50 ${
                                    suspended
                                      ? "bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500 hover:text-white"
                                      : "bg-amber-500/10 text-amber-300 hover:bg-amber-500 hover:text-black"
                                  }`}
                                >
                                  {updatingId === user.id
                                    ? "Updating..."
                                    : suspended
                                      ? "Activate"
                                      : "Suspend"}
                                </button>

                                <button
                                  onClick={() => handleDelete(user)}
                                  disabled={busy}
                                  className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-bold text-red-300 transition hover:bg-red-500 hover:text-white disabled:opacity-50"
                                >
                                  {deletingId === user.id
                                    ? "Deleting..."
                                    : "Delete"}
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : null}
        </section>

        <p className="mt-5 text-xs text-gray-500">
          Showing up to the first 100 registered accounts. Administrator
          accounts are protected.
        </p>
      </div>
    </main>
  );
}
