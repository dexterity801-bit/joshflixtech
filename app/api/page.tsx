
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type AdminUser = {
  id: string;
  email: string;
  created_at: string;
  last_sign_in_at: string | null;
  email_confirmed_at: string | null;
};

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [total, setTotal] = useState(0);

  useEffect(() => {
    let active = true;

    async function loadUsers() {
      setLoading(true);
      setError("");

      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

      if (sessionError || !sessionData.session) {
        if (active) {
          setError("Please sign in with your administrator account.");
          setLoading(false);
        }
        return;
      }

      const response = await fetch("/api/admin/users", {
        method: "GET",
        headers: {
          Authorization: `Bearer ${sessionData.session.access_token}`,
        },
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        if (active) {
          setError(result.error || "Could not load users.");
          setLoading(false);
        }
        return;
      }

      if (active) {
        setUsers(result.users ?? []);
        setTotal(result.total ?? result.users?.length ?? 0);
        setLoading(false);
      }
    }

    void loadUsers();

    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="min-h-screen bg-[#08090d] px-5 py-10 text-white">
      <div className="mx-auto max-w-6xl">
        <Link
          href="/admin"
          className="text-sm font-semibold text-[#e7bc70] hover:text-white"
        >
          ← Back to Admin Dashboard
        </Link>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-[#d6aa55]">
              Account control
            </p>

            <h1 className="mt-2 text-3xl font-black sm:text-4xl">
              User Management
            </h1>

            <p className="mt-2 text-sm text-gray-400">
              View registered Joshflixtech accounts.
            </p>
          </div>

          <div className="rounded-2xl border border-[#d6aa55]/30 bg-[#111219] px-6 py-4">
            <p className="text-sm text-gray-400">Total registered users</p>
            <p className="mt-1 text-3xl font-black text-[#e7bc70]">
              {loading ? "..." : total}
            </p>
          </div>
        </div>

        {error && (
          <div className="mt-8 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
            {error}
          </div>
        )}

        <section className="mt-8 overflow-hidden rounded-2xl border border-white/10 bg-[#111219]">
          <div className="border-b border-white/10 px-5 py-5">
            <h2 className="text-lg font-bold">Registered accounts</h2>
          </div>

          {loading ? (
            <p className="p-10 text-center text-gray-400">
              Loading registered users...
            </p>
          ) : users.length === 0 && !error ? (
            <p className="p-10 text-center text-gray-400">
              No registered users found.
            </p>
          ) : users.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead className="bg-white/[0.03] text-xs uppercase tracking-wider text-gray-500">
                  <tr>
                    <th className="px-5 py-4">Email address</th>
                    <th className="px-5 py-4">Date joined</th>
                    <th className="px-5 py-4">Last sign in</th>
                    <th className="px-5 py-4">Email status</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-white/5">
                  {users.map((user) => (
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
                          {user.email_confirmed_at
                            ? "Confirmed"
                            : "Pending"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </section>

        <p className="mt-5 text-xs text-gray-500">
          This page displays up to the first 100 registered accounts.
        </p>
      </div>
    </main>
  );
}
