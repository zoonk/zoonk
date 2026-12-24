"use client";

import { ACCESS_ERROR_CODES } from "@zoonk/auth/access-contract";
import { trackEvent } from "@zoonk/core/analytics/client";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { useExtracted } from "next-intl";
import { useEffect, useState } from "react";
import { PLUS_CTA_CLASS } from "./plus-cta";

/** Plus bought elsewhere while this page was open: the answer says where it's managed. */
type AlreadyPlus = { provider: unknown };
type RequestState = AlreadyPlus | "error" | "idle" | "loading";
type StripeLocaleOverride = "de" | "es-419" | "fr" | "it" | "ja" | "ko" | "pl" | "pt-BR" | "tr";

/**
 * Stripe can infer English and unknown locales from the browser. The supported non-English app
 * locales need an explicit mapping, including Stripe's distinct Brazilian Portuguese and Latin
 * American Spanish codes.
 */
const STRIPE_LOCALE_OVERRIDES: Readonly<Record<string, StripeLocaleOverride | undefined>> = {
  de: "de",
  es: "es-419",
  fr: "fr",
  it: "it",
  ja: "ja",
  ko: "ko",
  pl: "pl",
  pt: "pt-BR",
  tr: "tr",
};

function readBillingPeriod(billingSwitch: string): "monthly" | "yearly" {
  const checked = document.querySelector<HTMLInputElement>(
    `input[name="${billingSwitch}"]:checked`,
  );

  return checked?.value === "yearly" ? "yearly" : "monthly";
}

function AlreadyPlusMessage({ provider }: AlreadyPlus) {
  const t = useExtracted("pricing");

  if (provider === "apple") {
    return t("You already have Plus through the App Store.");
  }

  if (provider === "google") {
    return t("You already have Plus through Google Play.");
  }

  if (provider === "stripe") {
    return t("You already have Plus through the Zoonk website.");
  }

  return t("You already have Plus.");
}

/** The auth client loads on the tap, so the pricing page doesn't ship it up front. */
export function SubscribeButton({ billingSwitch }: { billingSwitch: string }) {
  const t = useExtracted("pricing");
  const locale = useAppLocale();
  const [requestState, setRequestState] = useState<RequestState>("idle");
  const isLoading = requestState === "loading";

  // Stripe's page opened, and Back can restore this one as it was left.
  useEffect(() => {
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        setRequestState("idle");
      }
    };

    globalThis.addEventListener("pageshow", onShow);
    return () => globalThis.removeEventListener("pageshow", onShow);
  }, []);

  const subscribe = async () => {
    const period = readBillingPeriod(billingSwitch);
    setRequestState("loading");

    trackEvent({
      name: "Subscription Checkout Started",
      properties: { billingPeriod: period, plan: "plus" },
    });

    const { data: refusal, error } = await safeAsync(async () => {
      const { authClient } = await import("@zoonk/auth/client/subscription");

      const { error: upgradeError } = await authClient.subscription.upgrade({
        annual: period === "yearly",
        cancelUrl: "/subscription",
        locale: STRIPE_LOCALE_OVERRIDES[locale],
        plan: "plus",
        successUrl: "/subscription?stripe_checkout=complete",
      });

      return upgradeError;
    });

    if (refusal?.code === ACCESS_ERROR_CODES.plusAlreadyActive) {
      setRequestState({ provider: "provider" in refusal ? refusal.provider : null });
      return;
    }

    const failure = error ?? refusal;

    if (failure) {
      setRequestState("error");
      reportFailure("Couldn't start a Plus checkout", { error: failure, key: refusal?.code });
    }
  };

  return (
    <>
      <Button
        busy={isLoading}
        className={PLUS_CTA_CLASS}
        onClick={subscribe}
        size="lg"
        type="button"
      >
        {t("Subscribe")}
      </Button>

      {requestState === "error" && (
        <p className="text-destructive-text text-sm" role="alert">
          {t("Unable to start checkout. Contact us at hello@zoonk.com")}
        </p>
      )}

      {typeof requestState === "object" && (
        <p className="text-muted-foreground text-sm" role="status">
          <AlreadyPlusMessage provider={requestState.provider} />
        </p>
      )}
    </>
  );
}
