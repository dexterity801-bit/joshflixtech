
"use client";

import { useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type BillingInterval = "monthly" | "annual";

const plans = [
  {
    id: "free",
    name: "Free",
    monthly: 0,
    annual: 0,
    description: "Explore Joshflixtech.",
    features: ["Limited catalogue access"],
  },
  {
    id: "basic",
    name: "Basic",
    monthly: 1500,
    annual: 15000,
    description: "More entertainment for less.",
    features: ["Full catalogue access"],
  },
  {
    id: "standard",
    name: "Standard",
    monthly: 3000,
    annual: 30000,
    description: "A better streaming experience.",
    features: ["Full catalogue access"],
  },
  {
    id: "premium",
    name: "Premium",
    monthly: 4500,
    annual: 45000,
    description: "The ultimate Joshflixtech experience.",
    features: ["Full catalogue access"],
    featured: true,
  },
];

function formatPrice(amount: number) {
  return `₦${amount.toLocaleString("en-NG")}`;
}

export default function SubscribePage() {
  const [billing, setBilling] =
    useState<BillingInterval>("monthly");

  const [loadingPlan, setLoadingPlan] = useState<string | null>(
    null
  );

  const [error, setError] = useState("");

  async function handleSubscribe(planId: string) {
    setError("");

    try {
      setLoadingPlan(planId);

      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session?.access_token) {
        setError(
          "Please sign in to your Joshflixtech account before subscribing."
        );
        setLoadingPlan(null);
        return;
      }

      const response = await fetch("/api/payments/initialize", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          planId,
          billingInterval: billing,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.authorizationUrl) {
        throw new Error(
          result.error || "Unable to start checkout. Please try again."
        );
      }

      window.location.assign(result.authorizationUrl);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again."
      );
      setLoadingPlan(null);
    }
  }

  return (
    <main className="min-h-screen bg-[#08090d] px-5 py-16 text-white">
      <div className="mx-auto max-w-7xl">
        <header className="mb-14 text-center">
          <Link
            href="/"
            className="mb-10 inline-block text-sm font-black tracking-[0.3em] text-[#d6aa55]"
          >
            JOSHFLIXTECH
          </Link>

          <p className="mb-4 text-xs font-bold uppercase tracking-[0.35em] text-[#d6aa55]">
            Membership
          </p>

          <h1 className="text-4xl font-black tracking-tight sm:text-6xl">
            Entertainment without limits.
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-sm leading-7 text-gray-400 sm:text-base">
            Choose the membership that works for you.
            Discover your next favourite movie or TV show
            with Joshflixtech.
          </p>
        </header>

        <div className="mb-12 flex flex-col items-center gap-4">
          <div className="inline-flex rounded-full border border-white/10 bg-[#151720] p-1">
            <button
              onClick={() => setBilling("monthly")}
              className={`rounded-full px-6 py-3 text-sm font-semibold transition ${
                billing === "monthly"
                  ? "bg-[#d6aa55] text-black"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              Monthly
            </button>

            <button
              onClick={() => setBilling("annual")}
              className={`rounded-full px-6 py-3 text-sm font-semibold transition ${
                billing === "annual"
                  ? "bg-[#d6aa55] text-black"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              Annual
            </button>
          </div>

          {billing === "annual" && (
            <span className="text-xs font-semibold tracking-wide text-emerald-400">
              Two months free on annual plans
            </span>
          )}
        </div>

        {error && (
          <div className="mx-auto mb-8 max-w-2xl rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-center text-sm text-red-300">
            {error}
            <div className="mt-3">
              <Link
                href="/login"
                className="font-bold text-[#e7bc70] underline underline-offset-4"
              >
                Sign in to continue
              </Link>
            </div>
          </div>
        )}

        <section className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
          {plans.map((plan) => {
            const price =
              billing === "monthly"
                ? plan.monthly
                : plan.annual;

            const isFeatured = "featured" in plan && plan.featured;

            return (
              <article
                key={plan.id}
                className={`relative flex flex-col rounded-3xl border p-7 transition duration-300 hover:-translate-y-1 ${
                  isFeatured
                    ? "border-[#d6aa55]/70 bg-gradient-to-b from-[#292216] to-[#11131a] shadow-[0_0_40px_rgba(214,170,85,0.08)]"
                    : "border-white/10 bg-[#11131a] hover:border-white/20"
                }`}
              >
                {isFeatured && (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#d6aa55] px-4 py-1.5 text-[10px] font-black uppercase tracking-widest text-black">
                    Recommended
                  </span>
                )}

                <div className="mb-7">
                  <h2 className="text-xl font-bold">
                    {plan.name}
                  </h2>

                  <p className="mt-2 min-h-10 text-sm leading-6 text-gray-400">
                    {plan.description}
                  </p>
                </div>

                <div className="mb-7">
                  <div className="flex items-end gap-2">
                    <span className="text-4xl font-black tracking-tight">
                      {formatPrice(price)}
                    </span>

                    {price > 0 && (
                      <span className="pb-1 text-xs text-gray-500">
                        / {billing === "monthly" ? "month" : "year"}
                      </span>
                    )}
                  </div>

                  {billing === "annual" && price > 0 && (
                    <p className="mt-2 text-xs text-emerald-400">
                      Equivalent to {formatPrice(price / 12)} per month
                    </p>
                  )}
                </div>

                <div className="mb-8 border-t border-white/10 pt-6">
                  <p className="mb-4 text-xs font-bold uppercase tracking-widest text-gray-500">
                    What's included
                  </p>

                  <ul className="space-y-4">
                    {plan.features.map((feature) => (
                      <li
                        key={feature}
                        className="flex items-start gap-3 text-sm text-gray-300"
                      >
                        <span className="text-[#d6aa55]">✓</span>
                        {feature}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-auto">
                  {plan.id === "free" ? (
                    <Link
                      href="/profiles"
                      className="block w-full rounded-xl border border-white/15 px-5 py-4 text-center text-sm font-bold transition hover:bg-white/5"
                    >
                      Continue with Free
                    </Link>
                  ) : (
                    <button
                      onClick={() => handleSubscribe(plan.id)}
                      disabled={loadingPlan !== null}
                      className={`w-full rounded-xl px-5 py-4 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                        isFeatured
                          ? "bg-[#d6aa55] text-black hover:bg-[#e7bc70]"
                          : "bg-white/10 text-white hover:bg-white/15"
                      }`}
                    >
                      {loadingPlan === plan.id
                        ? "Connecting to Paystack..."
                        : "Choose " + plan.name}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </section>

        <div className="mx-auto mt-12 max-w-2xl text-center">
          <p className="text-xs leading-6 text-gray-500">
            Payments are processed securely through Paystack.
            Your selected billing period is paid upfront.
            Automatic renewal is not enabled yet.
          </p>

          <Link
            href="/"
            className="mt-6 inline-block text-sm text-gray-400 transition hover:text-[#e7bc70]"
          >
            ← Back to Joshflixtech
          </Link>
        </div>
      </div>
    </main>
  );
}
