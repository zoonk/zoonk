"use client";

import { confirmPaymentAction } from "@/lib/billing-actions";
import { getBillingPath } from "@zoonk/core/teams/money/billing-paths";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Spinner } from "@zoonk/ui/components/spinner";
import { useExtracted } from "next-intl";
import { useEffect } from "react";

const RETRY_MS = 5000;

/** Asks Stripe itself, whose event can come late or never, and again while it doesn't answer. */
export function ConfirmingPayment({
  company,
  next = getBillingPath(company),
}: {
  company: string;
  /** The page to open once it's saved. */
  next?: string;
}) {
  const t = useExtracted();
  const { replace } = useRouter();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let left = false;

    const confirm = async () => {
      const isSaved = await confirmPaymentAction(company).catch(() => false);

      if (left) {
        return;
      }

      if (isSaved) {
        replace(next);
      } else {
        timer = setTimeout(() => void confirm(), RETRY_MS);
      }
    };

    void confirm();

    return () => {
      left = true;
      clearTimeout(timer);
    };
  }, [company, next, replace]);

  return (
    <p className="text-muted-foreground flex items-center gap-2 text-sm">
      <Spinner aria-hidden="true" />
      {t("Confirming your payment. You can leave this page.")}
    </p>
  );
}
