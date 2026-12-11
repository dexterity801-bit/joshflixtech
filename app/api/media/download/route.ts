
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";


function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: NextRequest) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const publishableKey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !publishableKey || !serviceRoleKey) {
      console.error("Media download API environment variables are missing.");
      return fail("Download service is not configured.", 500);
    }

    const authorization = request.headers.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return fail("Please sign in to download this movie.", 401);
    }

    const token = authorization.slice(7);

    const authClient = createClient(supabaseUrl, publishableKey);
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    const { data: authData, error: authError } =
      await authClient.auth.getUser(token);

    if (authError || !authData.user) {
      return fail("Your session has expired. Please sign in again.", 401);
    }

    const userId = authData.user.id;
    const body = await request.json();
    const movieId = body?.movieId;

    if (
      typeof movieId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        movieId
      )
    ) {
      return fail("A valid movie ID is required.", 400);
    }

    const { data: movie, error: movieError } = await adminClient
      .from("catalogue")
      .select("id, title, content_type, is_premium, status")
      .eq("id", movieId)
      .eq("content_type", "movie")
      .eq("status", "published")
      .maybeSingle();

    if (movieError) {
      console.error("Movie access lookup failed:", movieError.message);
      return fail("Could not verify this movie.", 500);
    }

    if (!movie) {
      return fail("This movie is unavailable.", 404);
    }

    const { data: adminRole, error: roleError } = await adminClient
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .eq("role", "admin")
      .maybeSingle();

    if (roleError) {
      console.error("Admin role lookup failed:", roleError.message);
      return fail("Could not verify account permissions.", 500);
    }

    const isAdmin = Boolean(adminRole);

    if (movie.is_premium && !isAdmin) {
      const now = new Date().toISOString();

      const { data: subscriptions, error: subscriptionError } =
        await adminClient
          .from("user_subscriptions")
          .select("id, plan_id")
          .eq("user_id", userId)
          .eq("status", "active")
          .gt("current_period_end", now);

      if (subscriptionError) {
        console.error(
          "Subscription lookup failed:",
          subscriptionError.message
        );
        return fail("Could not verify your subscription.", 500);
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
        const { data: plans, error: plansError } = await adminClient
          .from("subscription_plans")
          .select(
            "id, monthly_price_ngn, annual_price_ngn, catalogue_access, is_active"
          )
          .in("id", planIds);

        if (plansError) {
          console.error("Plan lookup failed:", plansError.message);
          return fail("Could not verify your subscription plan.", 500);
        }

        hasPaidSubscription = (plans ?? []).some(
          (plan) =>
            plan.is_active === true &&
            plan.catalogue_access === "full" &&
            (Number(plan.monthly_price_ngn) > 0 ||
              Number(plan.annual_price_ngn) > 0)
        );
      }

      if (!hasPaidSubscription) {
        return fail(
          "An active paid subscription is required to download this Premium movie.",
          403
        );
      }
    }

    const { data: download, error: downloadError } = await adminClient
      .from("catalogue_downloads")
      .select("download_url")
      .eq("catalogue_id", movieId)
      .maybeSingle();

    if (downloadError) {
      console.error("Movie download lookup failed:", downloadError.message);
      return fail("Unable to retrieve the download link.", 500);
    }

    const downloadUrl = download?.download_url?.trim();

    if (!downloadUrl) {
      return fail("A download is not currently available for this movie.", 404);
    }

    let parsedUrl: URL;

    try {
      parsedUrl = new URL(downloadUrl);
    } catch {
      return fail("The movie download link is invalid.", 500);
    }

    if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
      return fail("The movie download link is not permitted.", 500);
    }

    return NextResponse.json({ downloadUrl });
  } catch (error) {
    console.error("Movie download access error:", error);
    return fail("An unexpected download error occurred.", 500);
  }
}
