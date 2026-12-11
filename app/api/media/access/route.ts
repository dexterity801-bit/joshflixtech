
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const publishableKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const adminClient = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

const authClient = createClient(supabaseUrl, publishableKey);

function response(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: NextRequest) {
  try {
    if (!supabaseUrl || !publishableKey || !serviceRoleKey) {
      console.error("Media access API environment variables are missing.");
      return response("Media access is not configured.", 500);
    }

    const body = await request.json();
    const episodeId = body?.episodeId;

    if (
      typeof episodeId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        episodeId
      )
    ) {
      return response("A valid episode ID is required.", 400);
    }

    // Identify the signed-in viewer, if there is one.
    let userId: string | null = null;

    const authorization = request.headers.get("authorization");

    if (authorization?.startsWith("Bearer ")) {
      const token = authorization.slice(7);

      const { data, error } = await authClient.auth.getUser(token);

      if (!error && data.user) {
        userId = data.user.id;
      }
    }

    // Load the published episode and its parent show.
    const { data: episode, error: episodeError } =
      await adminClient
        .from("episodes")
        .select(`
          id,
          season_id,
          video_path,
          video_url,
          is_premium,
          status,
          seasons!inner (
            id,
            tv_show_id,
            status,
            catalogue!inner (
              id,
              is_premium,
              status
            )
          )
        `)
        .eq("id", episodeId)
        .eq("status", "published")
        .eq("seasons.status", "published")
        .eq("seasons.catalogue.status", "published")
        .maybeSingle();

    if (episodeError) {
      console.error("Episode lookup failed:", episodeError.message);
      return response("Could not verify this episode.", 500);
    }

    if (!episode) {
      return response("This episode is unavailable.", 404);
    }

    const season = Array.isArray(episode.seasons)
      ? episode.seasons[0]
      : episode.seasons;

    const show = season
      ? Array.isArray(season.catalogue)
        ? season.catalogue[0]
        : season.catalogue
      : null;

    if (!season || !show) {
      return response("This episode is unavailable.", 404);
    }

    const isPremium =
      Boolean(episode.is_premium) || Boolean(show.is_premium);

    let isAdmin = false;

    // Check administrator access.
    if (userId) {
      const { data: role } = await adminClient
        .from("user_roles")
        .select("role")
        .eq("user_id", userId)
        .eq("role", "admin")
        .maybeSingle();

      isAdmin = Boolean(role);
    }

    // Premium episodes require an active paid subscription unless
    // the viewer is an administrator.
    if (isPremium && !isAdmin) {
      if (!userId) {
        return response(
          "This is a Premium episode. Please sign in and subscribe to watch.",
          403
        );
      }

      const now = new Date().toISOString();

      const { data: subscriptions, error: subscriptionError } =
        await adminClient
          .from("user_subscriptions")
          .select("id, plan_id, current_period_end")
          .eq("user_id", userId)
          .eq("status", "active")
          .gt("current_period_end", now);

      if (subscriptionError) {
        console.error(
          "Subscription lookup failed:",
          subscriptionError.message
        );
        return response("Could not verify your subscription.", 500);
      }

      const planIds = [
        ...new Set(
          (subscriptions ?? [])
            .map((subscription) => subscription.plan_id)
            .filter(Boolean)
        ),
      ];

      let hasPaidSubscription = false;

      if (planIds.length > 0) {
        const { data: plans, error: plansError } =
          await adminClient
            .from("subscription_plans")
            .select(
              "id, monthly_price_ngn, annual_price_ngn, catalogue_access, is_active"
            )
            .in("id", planIds);

        if (plansError) {
          console.error("Plan lookup failed:", plansError.message);
          return response("Could not verify your subscription plan.", 500);
        }

        hasPaidSubscription = (plans ?? []).some(
          (plan) =>
            plan.is_active === true &&
            plan.catalogue_access === "full" &&
            (
              Number(plan.monthly_price_ngn) > 0 ||
              Number(plan.annual_price_ngn) > 0
            )
        );
      }

      if (!hasPaidSubscription) {
        return response(
          "An active paid subscription is required to watch this Premium episode.",
          403
        );
      }
    }

    // Always sign private Storage files on the server.
    if (episode.video_path) {
      const { data: signedData, error: signedError } =
        await adminClient.storage
          .from("joshflixtech-videos")
          .createSignedUrl(episode.video_path, 600);

      if (signedError || !signedData?.signedUrl) {
        console.error(
          "Could not create episode playback URL:",
          signedError?.message
        );
        return response("Could not prepare episode playback.", 500);
      }

      return NextResponse.json({
        playbackUrl: signedData.signedUrl,
        expiresIn: 600,
      });
    }

    // External URLs cannot be securely hidden or revoked by this API.
    // Do not allow them to bypass protection for Premium content.
    if (isPremium) {
      return response(
        "This Premium episode must be stored in private video storage before playback can be enabled.",
        403
      );
    }

    // Preserve existing external video playback for free episodes.
    if (episode.video_url) {
      return NextResponse.json({
        playbackUrl: episode.video_url,
        expiresIn: null,
      });
    }

    return response("No video has been added to this episode yet.", 404);
  } catch (error) {
    console.error("Media access error:", error);

    return response("An unexpected media access error occurred.", 500);
  }
}
