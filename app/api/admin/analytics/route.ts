
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

type ActivityUser = {
  id: string;
  email: string;
  activityCount: number;
  watchCount: number;
  reviewCount: number;
};

export async function GET(request: NextRequest) {
  try {
    // Authenticate the requesting user.
    const authorization = request.headers.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const token = authorization.substring(7);

    const userClient = createClient(supabaseUrl, publishableKey);

    const {
      data: { user: requester },
      error: authError,
    } = await userClient.auth.getUser(token);

    if (authError || !requester) {
      return NextResponse.json(
        { error: "Invalid or expired session." },
        { status: 401 }
      );
    }

    // Create the privileged client only on the server.
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    // Verify administrator permissions.
    const { data: adminRole, error: roleError } = await adminClient
      .from("user_roles")
      .select("role")
      .eq("user_id", requester.id)
      .eq("role", "admin")
      .maybeSingle();

    if (roleError) throw roleError;

    if (!adminRole) {
      return NextResponse.json(
        { error: "Administrator access required." },
        { status: 403 }
      );
    }

    // Load all registered authentication users.
    const allUsers: Array<{
      id: string;
      email?: string;
      created_at: string;
      banned_until?: string | null;
    }> = [];

    let page = 1;
    const perPage = 1000;

    while (true) {
      const { data, error } = await adminClient.auth.admin.listUsers({
        page,
        perPage,
      });

      if (error) throw error;

      allUsers.push(...data.users);

      if (data.users.length < perPage) break;

      page++;
    }

    // Calculate user statistics.
    const now = Date.now();
    const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;
    const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;

    const totalUsers = allUsers.length;

    const suspendedUsers = allUsers.filter((user) => {
      if (!user.banned_until) return false;

      return new Date(user.banned_until).getTime() > now;
    }).length;

    const activeUsers = totalUsers - suspendedUsers;

    const newUsersLast7Days = allUsers.filter(
      (user) => new Date(user.created_at).getTime() >= sevenDaysAgo
    ).length;

    const newUsersLast30Days = allUsers.filter(
      (user) => new Date(user.created_at).getTime() >= thirtyDaysAgo
    ).length;

    // Count watchlist entries.
    const { count: watchlistEntries, error: watchlistError } =
      await adminClient
        .from("watchlist")
        .select("*", { count: "exact", head: true });

    if (watchlistError) throw watchlistError;

    // Count viewing records.
    const { count: viewingRecords, error: viewingError } =
      await adminClient
        .from("watch_progress")
        .select("*", { count: "exact", head: true });

    if (viewingError) throw viewingError;

    // Count reviews.
    const { count: totalReviews, error: reviewsCountError } =
      await adminClient
        .from("reviews")
        .select("*", { count: "exact", head: true });

    if (reviewsCountError) throw reviewsCountError;

    // Build activity statistics for the leaderboard.
    const activityMap = new Map<
      string,
      { watchCount: number; reviewCount: number }
    >();

    async function loadActivity(
      table: "watch_progress" | "reviews",
      activityType: "watchCount" | "reviewCount"
    ) {
      let start = 0;
      const batchSize = 1000;

      while (true) {
        const { data, error } = await adminClient
          .from(table)
          .select("user_id")
          .range(start, start + batchSize - 1);

        if (error) throw error;

        for (const row of data ?? []) {
          if (!row.user_id) continue;

          const current = activityMap.get(row.user_id) ?? {
            watchCount: 0,
            reviewCount: 0,
          };

          current[activityType]++;

          activityMap.set(row.user_id, current);
        }

        if (!data || data.length < batchSize) break;

        start += batchSize;
      }
    }

    await loadActivity("watch_progress", "watchCount");
    await loadActivity("reviews", "reviewCount");

    // Match activity records to user email addresses.
    const emailMap = new Map(
      allUsers.map((user) => [
        user.id,
        user.email || "Email unavailable",
      ])
    );

    // Return the ten most active users.
    const mostActiveUsers: ActivityUser[] = Array.from(
      activityMap.entries()
    )
      .map(([id, activity]) => ({
        id,
        email: emailMap.get(id) || "Unknown user",
        activityCount: activity.watchCount + activity.reviewCount,
        watchCount: activity.watchCount,
        reviewCount: activity.reviewCount,
      }))
      .sort((a, b) => b.activityCount - a.activityCount)
      .slice(0, 10);

    return NextResponse.json({
      totalUsers,
      activeUsers,
      suspendedUsers,
      newUsersLast7Days,
      newUsersLast30Days,
      watchlistEntries: watchlistEntries ?? 0,
      viewingRecords: viewingRecords ?? 0,
      totalReviews: totalReviews ?? 0,
      mostActiveUsers,
    });
  } catch (error) {
    // Allow Next.js prerender interruption signals to propagate.
    if (
      error &&
      typeof error === "object" &&
      "digest" in error &&
      error.digest === "NEXT_PRERENDER_INTERRUPTED"
    ) {
      throw error;
    }

    console.error("ADMIN ANALYTICS API ERROR:", error);

    return NextResponse.json(
      {
        error:
          "Unable to load analytics. Check the server terminal for details.",
      },
      { status: 500 }
    );
  }
}
