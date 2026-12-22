"use client";

import { settleCheckoutAction } from "@/lib/dashboard/billing-actions";
import { Spinner } from "@zoonk/ui/components/spinner";
import { useExtracted } from "next-intl";
import { useEffect } from "react";

const RETRY_MS = 5000;

/** Asks Stripe itself, since its event can come late or never. The page draws the plan once it's saved. */
export function ConfirmingPayment() {
  const t = useExtracted();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let left = false;

    const settle = async () => {
      const settled = await settleCheckoutAction().catch(() => false);

      if (!settled && !left) {
        timer = setTimeout(() => void settle(), RETRY_MS);
      }
    };

    void settle();

    return () => {
      left = true;
      clearTimeout(timer);
    };
  }, []);

  return (
    <p className="text-muted-foreground flex items-center gap-2 text-sm">
      <Spinner aria-hidden="true" />
      {t("You can leave this page.")}
    </p>
  );
}
