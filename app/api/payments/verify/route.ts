
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function POST(request: NextRequest) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const publishableKey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const paystackSecretKey = process.env.PAYSTACK_SECRET_KEY;

    if (
      !supabaseUrl ||
      !publishableKey ||
      !serviceRoleKey ||
      !paystackSecretKey
    ) {
      return NextResponse.json(
        { error: "Payment verification is not configured." },
        { status: 500 }
      );
    }

    const authorization = request.headers.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "You must be logged in to verify this payment." },
        { status: 401 }
      );
    }

    const token = authorization.substring(7);

    const authClient = createClient(supabaseUrl, publishableKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser(token);

    if (authError || !user?.email) {
      return NextResponse.json(
        { error: "Your login session is invalid. Please sign in again." },
        { status: 401 }
      );
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    let body: { reference?: string };

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    const reference = body.reference;

    if (
      typeof reference !== "string" ||
      !reference.trim() ||
      reference.length > 200
    ) {
      return NextResponse.json(
        { error: "A valid payment reference is required." },
        { status: 400 }
      );
    }

    const { data: payment, error: paymentError } =
      await adminClient
        .from("payment_transactions")
        .select("*")
        .eq("reference", reference)
        .eq("user_id", user.id)
        .maybeSingle();

    if (paymentError || !payment) {
      console.error("Payment lookup error:", paymentError);

      return NextResponse.json(
        { error: "Payment transaction was not found." },
        { status: 404 }
      );
    }

    if (
      payment.status !== "pending" &&
      payment.status !== "success"
    ) {
      return NextResponse.json(
        { error: "This payment is no longer eligible for verification." },
        { status: 400 }
      );
    }

    const paystackResponse = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${paystackSecretKey}`,
          "Content-Type": "application/json",
        },
        cache: "no-store",
      }
    );

    const paystackResult = await paystackResponse.json();

    if (
      !paystackResponse.ok ||
      !paystackResult.status ||
      !paystackResult.data
    ) {
      return NextResponse.json(
        { error: "Paystack could not verify this transaction." },
        { status: 400 }
      );
    }

    const transaction = paystackResult.data;

    if (
      transaction.status !== "success" ||
      transaction.reference !== payment.reference ||
      Number(transaction.amount) !== Number(payment.amount_kobo) ||
      transaction.currency !== payment.currency ||
      transaction.currency !== "NGN" ||
      String(transaction.customer?.email || "").toLowerCase() !==
        user.email.toLowerCase()
    ) {
      return NextResponse.json(
        {
          error:
            "Payment verification failed. The transaction details do not match our records.",
        },
        { status: 400 }
      );
    }

    const metadata = transaction.metadata;

    if (metadata && typeof metadata === "object") {
      if (
        metadata.user_id &&
        metadata.user_id !== user.id
      ) {
        return NextResponse.json(
          { error: "Payment account verification failed." },
          { status: 400 }
        );
      }

      if (
        metadata.plan_id &&
        metadata.plan_id !== payment.plan_id
      ) {
        return NextResponse.json(
          { error: "Payment plan verification failed." },
          { status: 400 }
        );
      }

      if (
        metadata.billing_interval &&
        metadata.billing_interval !== payment.billing_interval
      ) {
        return NextResponse.json(
          { error: "Payment billing verification failed." },
          { status: 400 }
        );
      }

      if (
        metadata.payment_transaction_id &&
        metadata.payment_transaction_id !== payment.id
      ) {
        return NextResponse.json(
          { error: "Payment transaction verification failed." },
          { status: 400 }
        );
      }
    }

    if (
      !["monthly", "annual"].includes(payment.billing_interval)
    ) {
      return NextResponse.json(
        { error: "Invalid billing interval on this transaction." },
        { status: 400 }
      );
    }

    const { data: plan, error: planError } = await adminClient
      .from("subscription_plans")
      .select("id, is_active")
      .eq("id", payment.plan_id)
      .maybeSingle();

    if (planError || !plan || !plan.is_active) {
      return NextResponse.json(
        { error: "This subscription plan is no longer available." },
        { status: 400 }
      );
    }

    // Atomically activate the subscription and mark this payment successful.
    const { data: activation, error: activationError } =
      await adminClient.rpc("activate_verified_subscription", {
        p_payment_id: payment.id,
        p_paid_at: transaction.paid_at || new Date().toISOString(),
        p_customer_code: transaction.customer?.customer_code || null,
      });

    if (activationError || !activation?.success) {
      console.error(
        "Atomic subscription activation error:",
        activationError || activation
      );

      return NextResponse.json(
        {
          error:
            "Payment was verified, but subscription activation needs attention. Please contact support.",
        },
        { status: 500 }
      );
    }

    // Retrieve the current subscription for the response.
    const { data: subscription, error: subscriptionError } =
      await adminClient
        .from("user_subscriptions")
        .select(
          "id, plan_id, status, billing_interval, current_period_start, current_period_end"
        )
        .eq("user_id", user.id)
        .single();

    if (subscriptionError || !subscription) {
      console.error(
        "Subscription retrieval error:",
        subscriptionError
      );

      return NextResponse.json(
        {
          error:
            "Payment was processed, but subscription details could not be retrieved.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      alreadyProcessed: activation.already_processed === true,
      message: activation.already_processed
        ? "This payment was already verified."
        : "Payment verified and subscription activated.",
      subscription: {
        planId: subscription.plan_id,
        status: subscription.status,
        billingInterval: subscription.billing_interval,
        currentPeriodStart: subscription.current_period_start,
        currentPeriodEnd: subscription.current_period_end,
      },
    });
  } catch (error) {
    console.error("Payment verification error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred while verifying payment." },
      { status: 500 }
    );
  }
}
