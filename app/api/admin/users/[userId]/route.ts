import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  try {
    const { userId } = await params;

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        userId
      )
    ) {
      return NextResponse.json({ error: "Invalid user ID." }, { status: 400 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const publishableKey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

    if (!supabaseUrl || !publishableKey || !serviceRoleKey) {
      return NextResponse.json(
        { error: "Server environment is not configured." },
        { status: 500 }
      );
    }

    const authorization = request.headers.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const token = authorization.slice(7);

    const userClient = createClient(supabaseUrl, publishableKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
      global: {
        headers: { Authorization: `Bearer ${token}` },
      },
    });

    const { data: authData, error: authError } =
      await userClient.auth.getUser(token);

    if (authError || !authData.user) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const { data: adminRole, error: roleError } = await userClient
      .from("user_roles")
      .select("role")
      .eq("user_id", authData.user.id)
      .eq("role", "admin")
      .maybeSingle();

    if (roleError || !adminRole) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const { data: targetData, error: targetError } =
      await adminClient.auth.admin.getUserById(userId);

    if (targetError || !targetData.user) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const targetUser = targetData.user;

    const [
      profileResult,
      watchlistResult,
      progressResult,
      reviewsResult,
      roleResult,
    ] = await Promise.all([
      adminClient
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .maybeSingle(),
      adminClient
        .from("watchlist")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false }),
      adminClient
        .from("watch_progress")
        .select("*")
        .eq("user_id", userId)
        .order("updated_at", { ascending: false }),
      adminClient
        .from("reviews")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false }),
      adminClient
        .from("user_roles")
        .select("role")
        .eq("user_id", userId),
    ]);

    if (profileResult.error) throw profileResult.error;
    if (watchlistResult.error) throw watchlistResult.error;
    if (progressResult.error) throw progressResult.error;
    if (reviewsResult.error) throw reviewsResult.error;
    if (roleResult.error) throw roleResult.error;

    const watchlist = watchlistResult.data ?? [];
    const progress = progressResult.data ?? [];
    const reviews = reviewsResult.data ?? [];

    const catalogueIds = [
      ...new Set([
        ...watchlist.map((item) => item.catalogue_id),
        ...reviews.map((item) => item.catalogue_id),
      ]),
    ].filter(Boolean);

    const episodeIds = [
      ...new Set(progress.map((item) => item.episode_id).filter(Boolean)),
    ];

    const catalogueResult = catalogueIds.length
      ? await adminClient
          .from("catalogue")
          .select("id,title,content_type,poster_url,release_year,slug")
          .in("id", catalogueIds)
      : { data: [], error: null };

    if (catalogueResult.error) throw catalogueResult.error;

    const episodeResult = episodeIds.length
      ? await adminClient
          .from("episodes")
          .select("id,title,episode_number,season_id")
          .in("id", episodeIds)
      : { data: [], error: null };

    if (episodeResult.error) throw episodeResult.error;

    const episodes = episodeResult.data ?? [];
    const seasonIds = [
      ...new Set(episodes.map((episode) => episode.season_id).filter(Boolean)),
    ];

    const seasonResult = seasonIds.length
      ? await adminClient
          .from("seasons")
          .select("id,tv_show_id,season_number,title")
          .in("id", seasonIds)
      : { data: [], error: null };

    if (seasonResult.error) throw seasonResult.error;

    const seasons = seasonResult.data ?? [];
    const showIds = [
      ...new Set(seasons.map((season) => season.tv_show_id).filter(Boolean)),
    ];

    const showResult = showIds.length
      ? await adminClient
          .from("catalogue")
          .select("id,title,content_type,poster_url,release_year,slug")
          .in("id", showIds)
      : { data: [], error: null };

    if (showResult.error) throw showResult.error;

    const catalogueMap = new Map(
      (catalogueResult.data ?? []).map((item) => [item.id, item])
    );

    const episodeMap = new Map(episodes.map((item) => [item.id, item]));
    const seasonMap = new Map(seasons.map((item) => [item.id, item]));
    const showMap = new Map((showResult.data ?? []).map((item) => [item.id, item]));

    const detailedWatchlist = watchlist.map((item) => ({
      ...item,
      catalogue: catalogueMap.get(item.catalogue_id) ?? null,
    }));

    const detailedProgress = progress.map((item) => {
      const episode = episodeMap.get(item.episode_id);
      const season = episode ? seasonMap.get(episode.season_id) : null;
      const show = season ? showMap.get(season.tv_show_id) : null;

      return {
        ...item,
        episode: episode ?? null,
        season: season ?? null,
        show: show ?? null,
      };
    });

    const detailedReviews = reviews.map((item) => ({
      ...item,
      catalogue: catalogueMap.get(item.catalogue_id) ?? null,
    }));

    return NextResponse.json({
      user: {
        id: targetUser.id,
        email: targetUser.email,
        created_at: targetUser.created_at,
        last_sign_in_at: targetUser.last_sign_in_at,
        email_confirmed_at: targetUser.email_confirmed_at,
        banned_until: targetUser.banned_until,
      },
      profile: profileResult.data ?? null,
      roles: roleResult.data ?? [],
      watchlist: detailedWatchlist,
      watchProgress: detailedProgress,
      reviews: detailedReviews,
    });
  } catch (error) {
    console.error("USER DETAILS API ERROR:", error);

    return NextResponse.json(
      { error: "Unable to load user details." },
      { status: 500 }
    );
  }
}