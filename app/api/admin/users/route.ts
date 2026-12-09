
import { NextRequest, NextResponse } from "next/server";
import {
  createClient,
  type SupabaseClient,
} from "@supabase/supabase-js";

type AdminSupabaseClient = SupabaseClient<
  any,
  "public",
  "public",
  any,
  any
>;

async function verifyAdmin(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !publishableKey || !secretKey) {
    throw new Error("Supabase server configuration is incomplete.");
  }

  const authorization = request.headers.get("authorization");
  const token = authorization?.startsWith("Bearer ")
    ? authorization.slice(7)
    : null;

  if (!token) {
    return { error: "Please sign in first.", status: 401 };
  }

  const userClient = createClient<any>(
    supabaseUrl,
    publishableKey,
    {
      global: {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    }
  );

  const { data: userData, error: authError } =
    await userClient.auth.getUser(token);

  if (authError || !userData.user) {
    return {
      error: "Your session is invalid. Please sign in again.",
      status: 401,
    };
  }

  const { data: roleData, error: roleError } =
    await userClient
      .from("user_roles")
      .select("role")
      .eq("user_id", userData.user.id)
      .maybeSingle();

  if (roleError) {
    console.error("ROLE LOOKUP ERROR:", roleError.message);
    return {
      error: "Could not verify administrator permissions.",
      status: 500,
    };
  }

  if (roleData?.role !== "admin") {
    return {
      error: "Administrator access required.",
      status: 403,
    };
  }

  const adminClient: AdminSupabaseClient =
    createClient<any>(supabaseUrl, secretKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

  return {
    user: userData.user,
    adminClient,
  };
}

function validUserId(userId: unknown): userId is string {
  return (
    typeof userId === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      userId
    )
  );
}

async function protectTargetAccount(
  adminClient: AdminSupabaseClient,
  userId: string
) {
  const { data: targetRole, error } = await adminClient
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    console.error("TARGET ROLE ERROR:", error.message);
    return {
      error: "Could not verify the target account's role.",
      status: 500,
    };
  }

  if (targetRole?.role === "admin") {
    return {
      error: "Administrator accounts are protected.",
      status: 403,
    };
  }

  return null;
}

// Record successful administrator actions.
// Logging errors do not change the result of an already completed operation.
async function recordActivity(
  adminClient: AdminSupabaseClient,
  admin: { id: string; email?: string },
  action: string,
  description: string,
  targetId: string
) {
  const { error } = await adminClient
    .from("admin_activity_logs")
    .insert({
      admin_user_id: admin.id,
      admin_email: admin.email || null,
      action,
      target_type: "user",
      target_id: targetId,
      description,
    });

  if (error) {
    console.error("ADMIN ACTIVITY RECORD ERROR:", error.message);
  }
}

export async function GET(request: NextRequest) {
  try {
    const auth = await verifyAdmin(request);

    if ("error" in auth) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status }
      );
    }

    const { data, error } =
      await auth.adminClient.auth.admin.listUsers({
        page: 1,
        perPage: 100,
      });

    if (error) {
      console.error("USER LIST ERROR:", error.message);
      return NextResponse.json(
        { error: "Could not retrieve registered users." },
        { status: 500 }
      );
    }

    const users = data.users.map((user) => ({
      id: user.id,
      email: user.email ?? "",
      created_at: user.created_at,
      last_sign_in_at: user.last_sign_in_at ?? null,
      email_confirmed_at: user.email_confirmed_at ?? null,
      banned_until: user.banned_until ?? null,
    }));

    return NextResponse.json({
      success: true,
      users,
      total: data.total ?? users.length,
    });
  } catch (error) {
    console.error("ADMIN USERS API ERROR:", error);
    return NextResponse.json(
      { error: "An unexpected server error occurred." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await verifyAdmin(request);

    if ("error" in auth) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status }
      );
    }

    const body = await request.json();
    const userId = body.userId;

    if (!validUserId(userId)) {
      return NextResponse.json(
        { error: "A valid user ID is required." },
        { status: 400 }
      );
    }

    if (userId === auth.user.id) {
      return NextResponse.json(
        {
          error: "You cannot delete your own administrator account.",
        },
        { status: 400 }
      );
    }

    const protection = await protectTargetAccount(
      auth.adminClient,
      userId
    );

    if (protection) {
      return NextResponse.json(
        { error: protection.error },
        { status: protection.status }
      );
    }

    const { data: targetData } =
      await auth.adminClient.auth.admin.getUserById(userId);

    const targetEmail = targetData.user?.email || userId;

    const { error: deleteError } =
      await auth.adminClient.auth.admin.deleteUser(userId);

    if (deleteError) {
      console.error("USER DELETE ERROR:", deleteError.message);
      return NextResponse.json(
        { error: "Could not delete this user account." },
        { status: 500 }
      );
    }

    await recordActivity(
      auth.adminClient,
      auth.user,
      "delete_user",
      `Deleted user account: ${targetEmail}`,
      userId
    );

    return NextResponse.json({
      success: true,
      message: "User account deleted successfully.",
      userId,
    });
  } catch (error) {
    console.error("ADMIN USER DELETE ERROR:", error);
    return NextResponse.json(
      { error: "An unexpected server error occurred." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await verifyAdmin(request);

    if ("error" in auth) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status }
      );
    }

    const body = await request.json();
    const userId = body.userId;
    const action = body.action;

    if (!validUserId(userId)) {
      return NextResponse.json(
        { error: "A valid user ID is required." },
        { status: 400 }
      );
    }

    if (action !== "suspend" && action !== "activate") {
      return NextResponse.json(
        { error: "Action must be suspend or activate." },
        { status: 400 }
      );
    }

    if (userId === auth.user.id) {
      return NextResponse.json(
        {
          error:
            "You cannot suspend or change your own administrator account.",
        },
        { status: 400 }
      );
    }

    const protection = await protectTargetAccount(
      auth.adminClient,
      userId
    );

    if (protection) {
      return NextResponse.json(
        { error: protection.error },
        { status: protection.status }
      );
    }

    const { data: targetData } =
      await auth.adminClient.auth.admin.getUserById(userId);

    const targetEmail = targetData.user?.email || userId;

    const { data, error } =
      await auth.adminClient.auth.admin.updateUserById(userId, {
        ban_duration: action === "suspend" ? "876000h" : "none",
      });

    if (error) {
      console.error("USER STATUS UPDATE ERROR:", error.message);
      return NextResponse.json(
        { error: "Could not update this user's account status." },
        { status: 500 }
      );
    }

    await recordActivity(
      auth.adminClient,
      auth.user,
      action === "suspend" ? "suspend_user" : "reactivate_user",
      action === "suspend"
        ? `Suspended user account: ${targetEmail}`
        : `Reactivated user account: ${targetEmail}`,
      userId
    );

    return NextResponse.json({
      success: true,
      message:
        action === "suspend"
          ? "User account suspended successfully."
          : "User account reactivated successfully.",
      userId,
      banned_until: data.user.banned_until ?? null,
    });
  } catch (error) {
    console.error("ADMIN USER STATUS ERROR:", error);
    return NextResponse.json(
      { error: "An unexpected server error occurred." },
      { status: 500 }
    );
  }
}
