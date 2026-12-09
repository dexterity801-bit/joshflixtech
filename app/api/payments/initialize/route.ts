
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

type PaystackResponse = {
  status?: boolean;
  message?: string;
  data?: {
    authorization_url?: string;
    reference?: string;
  };
};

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
        { error: "Payment server configuration is incomplete." },
        { status: 500 }
      );
    }

    const authorization = request.headers.get("authorization");
    const token = authorization?.startsWith("Bearer ")
      ? authorization.slice(7)
      : null;

    if (!token) {
      return NextResponse.json(
        { error: "Please sign in before subscribing." },
        { status: 401 }
      );
    }

    const authClient = createClient(supabaseUrl, publishableKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const { data: userData, error: authError } =
      await authClient.auth.getUser(token);

    if (authError || !userData.user || !userData.user.email) {
      return NextResponse.json(
        { error: "Your session is invalid. Please sign in again." },
        { status: 401 }
      );
    }

    let body: {
      planId?: string;
      billingInterval?: string;
    };

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    const planId = body.planId;
    const billingInterval = body.billingInterval;

    const allowedPlans = ["basic", "standard", "premium"];

    if (
      typeof planId !== "string" ||
      !allowedPlans.includes(planId)
    ) {
      return NextResponse.json(
        { error: "Please select a valid paid subscription plan." },
        { status: 400 }
      );
    }

    if (
      billingInterval !== "monthly" &&
      billingInterval !== "annual"
    ) {
      return NextResponse.json(
        { error: "Please select monthly or annual billing." },
        { status: 400 }
      );
    }

    const { data: plan, error: planError } = await adminClient
      .from("subscription_plans")
      .select(
        "id, name, monthly_price_ngn, annual_price_ngn, is_active"
      )
      .eq("id", planId)
      .eq("is_active", true)
      .single();

    if (planError || !plan) {
      console.error("JOSHFLIX PLAN LOOKUP ERROR:", planError);

      return NextResponse.json(
        { error: "The selected subscription plan is unavailable." },
        { status: 404 }
      );
    }

    const amountNaira =
      billingInterval === "annual"
        ? plan.annual_price_ngn
        : plan.monthly_price_ngn;

    const amountKobo = Number(amountNaira) * 100;

    if (
      !Number.isSafeInteger(amountKobo) ||
      amountKobo <= 0
    ) {
      return NextResponse.json(
        { error: "The subscription price is invalid." },
        { status: 400 }
      );
    }

    const reference =
      `JFT-${Date.now()}-${crypto.randomUUID().replace(/-/g, "")}`;

    const { data: payment, error: paymentError } =
      await adminClient
        .from("payment_transactions")
        .insert({
          user_id: userData.user.id,
          reference,
          amount_kobo: amountKobo,
          currency: "NGN",
          plan_id: plan.id,
          billing_interval: billingInterval,
          status: "pending",
        })
        .select("id")
        .single();

    if (paymentError || !payment) {
      console.error("PAYMENT RECORD ERROR:", paymentError);

      return NextResponse.json(
        { error: "Could not create your payment record." },
        { status: 500 }
      );
    }

    const siteUrl = (
      process.env.NEXT_PUBLIC_SITE_URL ||
      request.nextUrl.origin
    ).replace(/\/+$/, "");

    try {
      const response = await fetch(
        "https://api.paystack.co/transaction/initialize",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${paystackSecretKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: userData.user.email,
            amount: amountKobo,
            currency: "NGN",
            reference,
            callback_url: `${siteUrl}/subscribe/verify`,
            metadata: {
              user_id: userData.user.id,
              payment_transaction_id: payment.id,
              plan_id: plan.id,
              billing_interval: billingInterval,
              custom_fields: [
                {
                  display_name: "Subscription Plan",
                  variable_name: "subscription_plan",
                  value: plan.name,
                },
                {
                  display_name: "Billing Interval",
                  variable_name: "billing_interval",
                  value: billingInterval,
                },
              ],
            },
          }),
          cache: "no-store",
        }
      );

      const paystackResponse =
        (await response.json()) as PaystackResponse;

      if (
        !response.ok ||
        !paystackResponse.status ||
        !paystackResponse.data?.authorization_url
      ) {
        console.error("PAYSTACK INITIALIZATION ERROR:", {
          httpStatus: response.status,
          message: paystackResponse.message,
        });

        await adminClient
          .from("payment_transactions")
          .update({ status: "failed" })
          .eq("id", payment.id);

        return NextResponse.json(
          {
            error:
              paystackResponse.message ||
              "Paystack could not initialize your payment.",
          },
          { status: 502 }
        );
      }

      return NextResponse.json({
        success: true,
        authorizationUrl:
          paystackResponse.data.authorization_url,
        reference:
          paystackResponse.data.reference || reference,
      });
    } catch (error) {
      console.error("PAYSTACK CONNECTION ERROR:", error);

      await adminClient
        .from("payment_transactions")
        .update({ status: "failed" })
        .eq("id", payment.id);

      return NextResponse.json(
        { error: "Could not connect to Paystack. Please try again." },
        { status: 502 }
      );
    }
  } catch (error) {
    console.error("PAYMENT INITIALIZATION ERROR:", error);

    return NextResponse.json(
      { error: "An unexpected payment error occurred." },
      { status: 500 }
    );
  }
}
