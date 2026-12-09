
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

async function verifyAdmin(request: NextRequest) {
  const authorization = request.headers.get("authorization");

  if (!authorization?.startsWith("Bearer ")) {
    return { error: "Authentication required.", status: 401 as const };
  }

  const token = authorization.substring(7);

  const userClient = createClient(supabaseUrl, publishableKey);

  const {
    data: { user },
    error: authError,
  } = await userClient.auth.getUser(token);

  if (authError || !user) {
    return { error: "Invalid or expired session.", status: 401 as const };
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey);

  const { data: role, error: roleError } = await adminClient
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .eq("role", "admin")
    .maybeSingle();

  if (roleError) {
    throw roleError;
  }

  if (!role) {
    return { error: "Administrator access required.", status: 403 as const };
  }

  return { user, adminClient };
}

// GET: Retrieve administrator activity logs.
export async function GET(request: NextRequest) {
  try {
    const auth = await verifyAdmin(request);

    if ("error" in auth) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status }
      );
    }

    const requestedLimit = Number(
      request.nextUrl.searchParams.get("limit") || 100
    );

    const limit = Number.isFinite(requestedLimit)
      ? Math.min(Math.max(Math.floor(requestedLimit), 1), 500)
      : 100;

    const { data, error } = await auth.adminClient
      .from("admin_activity_logs")
      .select(
        "id, admin_user_id, admin_email, action, target_type, target_id, description, created_at"
      )
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) throw error;

    return NextResponse.json({
      logs: data ?? [],
      total: data?.length ?? 0,
    });
  } catch (error) {
    console.error("ADMIN ACTIVITY LOGS GET ERROR:", error);

    return NextResponse.json(
      { error: "Unable to retrieve activity logs." },
      { status: 500 }
    );
  }
}

// POST: Record an administrator action.
export async function POST(request: NextRequest) {
  try {
    const auth = await verifyAdmin(request);

    if ("error" in auth) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status }
      );
    }

    const body = await request.json();

    const action =
      typeof body.action === "string" ? body.action.trim() : "";

    const description =
      typeof body.description === "string"
        ? body.description.trim()
        : "";

    const targetType =
      typeof body.target_type === "string"
        ? body.target_type.trim()
        : null;

    const targetId =
      typeof body.target_id === "string"
        ? body.target_id.trim()
        : null;

    if (!action || !description) {
      return NextResponse.json(
        { error: "Action and description are required." },
        { status: 400 }
      );
    }

    if (
      action.length > 100 ||
      description.length > 1000 ||
      (targetType && targetType.length > 100) ||
      (targetId && targetId.length > 200)
    ) {
      return NextResponse.json(
        { error: "One or more activity fields are too long." },
        { status: 400 }
      );
    }

    const { data, error } = await auth.adminClient
      .from("admin_activity_logs")
      .insert({
        admin_user_id: auth.user.id,
        admin_email: auth.user.email || null,
        action,
        target_type: targetType,
        target_id: targetId,
        description,
      })
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json(
      {
        success: true,
        message: "Activity recorded successfully.",
        log: data,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("ADMIN ACTIVITY LOGS POST ERROR:", error);

    return NextResponse.json(
      { error: "Unable to record administrator activity." },
      { status: 500 }
    );
  }
}
