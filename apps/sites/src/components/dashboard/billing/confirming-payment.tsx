"use client";

import { confirmCheckoutAction } from "@/lib/dashboard/billing-actions";
import { DASHBOARD_PATHS } from "@zoonk/core/brands/sites/dashboard-paths";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Spinner } from "@zoonk/ui/components/spinner";
import { useExtracted } from "next-intl";
import { useEffect } from "react";

const RETRY_MS = 5000;

/**
 * Asks Stripe itself, since its event can come late or never, and again while it doesn't answer.
 * Once nothing is left to save, Billing's own address draws what there is.
 */
export function ConfirmingPayment() {
  const t = useExtracted();
  const { replace } = useRouter();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let left = false;

    const confirm = async () => {
      const isConfirmed = await confirmCheckoutAction().catch(() => false);

      if (left) {
        return;
      }

      if (isConfirmed) {
        replace(DASHBOARD_PATHS.billing);
      } else {
        timer = setTimeout(() => void confirm(), RETRY_MS);
      }
    };

    void confirm();

    return () => {
      left = true;
      clearTimeout(timer);
    };
  }, [replace]);

  return (
    <p className="text-muted-foreground flex items-center gap-2 text-sm">
      <Spinner aria-hidden="true" />
      {t("You can leave this page.")}
    </p>
  );
}
