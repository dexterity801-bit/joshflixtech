
import { NextRequest, NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";


export async function POST(request: NextRequest) {
  try {
    const secretKey = process.env.PAYSTACK_SECRET_KEY;
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!secretKey || !supabaseUrl || !serviceRoleKey) {
      console.error("Paystack webhook environment variables are missing.");

      return NextResponse.json(
        { error: "Webhook is not configured." },
        { status: 500 }
      );
    }

    const rawBody = await request.text();
    const signature = request.headers.get("x-paystack-signature");

    if (!signature || !/^[a-f0-9]{128}$/i.test(signature)) {
      return NextResponse.json(
        { error: "Missing or invalid Paystack signature." },
        { status: 401 }
      );
    }

    const expectedSignature = createHmac("sha512", secretKey)
      .update(rawBody)
      .digest("hex");

    const receivedBuffer = Buffer.from(signature, "hex");
    const expectedBuffer = Buffer.from(expectedSignature, "hex");

    if (
      receivedBuffer.length !== expectedBuffer.length ||
      !timingSafeEqual(receivedBuffer, expectedBuffer)
    ) {
      return NextResponse.json(
        { error: "Invalid webhook signature." },
        { status: 401 }
      );
    }

    let event: {
      event?: string;
      data?: {
        reference?: string;
      };
    };

    try {
      event = JSON.parse(rawBody);
    } catch {
      return NextResponse.json(
        { error: "Invalid webhook payload." },
        { status: 400 }
      );
    }

    if (event.event !== "charge.success") {
      return NextResponse.json({
        received: true,
        message: "Event ignored.",
      });
    }

    const reference = event.data?.reference;

    if (typeof reference !== "string" || !reference.trim()) {
      return NextResponse.json(
        { error: "Missing transaction reference." },
        { status: 400 }
      );
    }

    const adminClient = createClient(
      supabaseUrl,
      serviceRoleKey,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      }
    );

    const { data: payment, error: paymentError } =
      await adminClient
        .from("payment_transactions")
        .select("*")
        .eq("reference", reference)
        .maybeSingle();

    if (paymentError) {
      console.error("Webhook payment lookup failed:", paymentError);

      return NextResponse.json(
        { error: "Could not retrieve payment record." },
        { status: 500 }
      );
    }

    if (!payment) {
      console.error("Unknown Paystack reference:", reference);

      return NextResponse.json(
        { error: "Payment record not found." },
        { status: 404 }
      );
    }

    if (payment.status === "success") {
      return NextResponse.json({
        received: true,
        success: true,
        alreadyProcessed: true,
        message: "Payment was already processed.",
      });
    }

    if (payment.status !== "pending") {
      return NextResponse.json(
        { error: "This payment is not pending." },
        { status: 400 }
      );
    }

    if (!["monthly", "annual"].includes(payment.billing_interval)) {
      return NextResponse.json(
        { error: "Invalid billing interval." },
        { status: 400 }
      );
    }

    // Independently verify the payment with Paystack.
    const verifyResponse = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${secretKey}`,
          "Content-Type": "application/json",
        },
        cache: "no-store",
      }
    );

    const verifyResult = await verifyResponse.json();

    if (
      !verifyResponse.ok ||
      !verifyResult.status ||
      !verifyResult.data
    ) {
      console.error("Paystack transaction verification failed.");

      return NextResponse.json(
        { error: "Could not verify Paystack transaction." },
        { status: 502 }
      );
    }

    const transaction = verifyResult.data;

    if (
      transaction.status !== "success" ||
      transaction.reference !== payment.reference ||
      Number(transaction.amount) !== Number(payment.amount_kobo) ||
      transaction.currency !== payment.currency ||
      transaction.currency !== "NGN"
    ) {
      console.error("Webhook transaction details did not match.");

      return NextResponse.json(
        { error: "Transaction details do not match." },
        { status: 400 }
      );
    }

    // Confirm the transaction belongs to the recorded account.
    const {
      data: { user },
      error: userError,
    } = await adminClient.auth.admin.getUserById(payment.user_id);

    if (userError || !user?.email) {
      console.error("Could not verify payment account.");

      return NextResponse.json(
        { error: "Payment account could not be verified." },
        { status: 400 }
      );
    }

    if (
      String(transaction.customer?.email || "").toLowerCase() !==
      user.email.toLowerCase()
    ) {
      return NextResponse.json(
        { error: "Customer email does not match the account." },
        { status: 400 }
      );
    }

    // Validate metadata when Paystack returns it.
    const metadata = transaction.metadata;

    if (metadata && typeof metadata === "object") {
      if (metadata.user_id && metadata.user_id !== payment.user_id) {
        return NextResponse.json(
          { error: "Account metadata mismatch." },
          { status: 400 }
        );
      }

      if (metadata.plan_id && metadata.plan_id !== payment.plan_id) {
        return NextResponse.json(
          { error: "Plan metadata mismatch." },
          { status: 400 }
        );
      }

      if (
        metadata.billing_interval &&
        metadata.billing_interval !== payment.billing_interval
      ) {
        return NextResponse.json(
          { error: "Billing metadata mismatch." },
          { status: 400 }
        );
      }

      if (
        metadata.payment_transaction_id &&
        metadata.payment_transaction_id !== payment.id
      ) {
        return NextResponse.json(
          { error: "Transaction metadata mismatch." },
          { status: 400 }
        );
      }
    }

    const { data: plan, error: planError } = await adminClient
      .from("subscription_plans")
      .select("id, is_active")
      .eq("id", payment.plan_id)
      .maybeSingle();

    if (planError || !plan || !plan.is_active) {
      return NextResponse.json(
        { error: "Subscription plan is unavailable." },
        { status: 400 }
      );
    }

    // Atomic activation: payment and subscription are updated together.
    const { data: activation, error: activationError } =
      await adminClient.rpc("activate_verified_subscription", {
        p_payment_id: payment.id,
        p_paid_at: transaction.paid_at || new Date().toISOString(),
        p_customer_code: transaction.customer?.customer_code || null,
      });

    if (activationError || !activation?.success) {
      console.error(
        "Webhook atomic activation error:",
        activationError || activation
      );

      return NextResponse.json(
        { error: "Subscription activation failed." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      received: true,
      success: true,
      alreadyProcessed: activation.already_processed === true,
      message: activation.already_processed
        ? "Payment was already processed."
        : "Subscription activated successfully.",
    });
  } catch (error) {
    console.error("Paystack webhook error:", error);

    return NextResponse.json(
      { error: "An unexpected webhook error occurred." },
      { status: 500 }
    );
  }
}
