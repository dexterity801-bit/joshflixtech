
"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";

type VerificationStatus = "checking" | "success" | "failed";

function VerifyPaymentContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [status, setStatus] =
    useState<VerificationStatus>("checking");

  const [message, setMessage] = useState(
    "Confirming your payment securely..."
  );

  const [planName, setPlanName] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function verifyPayment() {
      const reference =
        searchParams.get("reference") ||
        searchParams.get("trxref");

      if (!reference) {
        if (!cancelled) {
          setStatus("failed");
          setMessage("We couldn't find your payment reference.");
        }
        return;
      }

      try {
        const {
          data: { session },
          error: sessionError,
        } = await supabase.auth.getSession();

        if (sessionError || !session?.access_token) {
          if (!cancelled) {
            setStatus("failed");
            setMessage(
              "Please sign in to the account used to make this payment, then try again."
            );
          }
          return;
        }

        const response = await fetch("/api/payments/verify", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({ reference }),
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(
            result.error || "Payment verification failed."
          );
        }

        if (!cancelled) {
          setStatus("success");
          setPlanName(
            result.subscription?.planId || "Your selected plan"
          );
          setMessage(
            "Your payment has been verified and your subscription is now active."
          );
        }
      } catch (error) {
        if (!cancelled) {
          setStatus("failed");
          setMessage(
            error instanceof Error
              ? error.message
              : "We couldn't verify your payment. Please try again."
          );
        }
      }
    }

    verifyPayment();

    return () => {
      cancelled = true;
    };
  }, [searchParams]);

  return (
    <main className="min-h-screen bg-[#08090d] px-5 py-16 text-white flex items-center justify-center">
      <div className="w-full max-w-lg rounded-3xl border border-white/10 bg-[#11131a] p-8 text-center shadow-2xl sm:p-12">
        {status === "checking" && (
          <div className="mx-auto mb-7 h-16 w-16 animate-spin rounded-full border-4 border-white/10 border-t-[#d6aa55]" />
        )}

        {status === "success" && (
          <div className="mx-auto mb-7 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-400 text-3xl">
            ✓
          </div>
        )}

        {status === "failed" && (
          <div className="mx-auto mb-7 flex h-16 w-16 items-center justify-center rounded-full bg-red-500/10 text-red-400 text-3xl">
            !
          </div>
        )}

        <p className="mb-3 text-xs font-bold uppercase tracking-[0.3em] text-[#d6aa55]">
          JOSHFLIXTECH
        </p>

        <h1 className="mb-4 text-2xl font-bold sm:text-3xl">
          {status === "checking" && "Verifying Payment"}
          {status === "success" && "Welcome to Premium"}
          {status === "failed" && "Verification Unsuccessful"}
        </h1>

        <p className="text-sm leading-7 text-gray-400">
          {message}
        </p>

        {status === "success" && (
          <div className="mt-7 rounded-2xl border border-[#d6aa55]/20 bg-[#d6aa55]/5 p-5">
            <p className="text-xs uppercase tracking-widest text-gray-500">
              Activated plan
            </p>
            <p className="mt-2 text-xl font-bold capitalize text-[#e7bc70]">
              {planName}
            </p>
          </div>
        )}

        {status === "success" && (
          <button
            onClick={() => router.push("/profiles")}
            className="mt-8 w-full rounded-xl bg-[#d6aa55] px-6 py-4 font-bold text-black transition hover:bg-[#e7bc70]"
          >
            Continue to Joshflixtech
          </button>
        )}

        {status === "failed" && (
          <div className="mt-8 flex flex-col gap-3">
            <Link
              href="/subscribe"
              className="rounded-xl bg-[#d6aa55] px-6 py-4 font-bold text-black transition hover:bg-[#e7bc70]"
            >
              View Subscription Plans
            </Link>

            <Link
              href="/"
              className="rounded-xl border border-white/10 px-6 py-4 font-semibold text-white transition hover:bg-white/5"
            >
              Return Home
            </Link>
          </div>
        )}

        {status === "checking" && (
          <p className="mt-8 text-xs text-gray-600">
            Please don't close this page.
          </p>
        )}
      </div>
    </main>
  );
}

export default function VerifyPaymentPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#08090d] flex items-center justify-center px-5 text-white">
          <div className="text-center">
            <div className="mx-auto mb-5 h-12 w-12 animate-spin rounded-full border-4 border-white/10 border-t-[#d6aa55]" />
            <p className="text-sm text-gray-400">
              Loading payment verification...
            </p>
          </div>
        </main>
      }
    >
      <VerifyPaymentContent />
    </Suspense>
  );
}
