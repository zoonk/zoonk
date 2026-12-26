"use client";

import { confirmCheckoutAction } from "@/lib/dashboard/billing-actions";
import { DASHBOARD_PATHS } from "@zoonk/core/brands/sites/dashboard-paths";
import { usePoll } from "@zoonk/learn/_utils/use-poll";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Spinner } from "@zoonk/ui/components/spinner";
import { useExtracted } from "next-intl";

const RETRY_MS = 5000;

/**
 * Asks Stripe itself, since its event can come late or never, and again while it doesn't answer.
 * Once nothing is left to save, Billing's own address draws what there is.
 */
export function ConfirmingPayment() {
  const t = useExtracted();
  const { replace } = useRouter();

  usePoll({
    active: true,
    intervalMs: RETRY_MS,
    onPoll: async (signal) => {
      const isConfirmed = await confirmCheckoutAction().catch(() => false);

      if (isConfirmed && !signal.aborted) {
        replace(DASHBOARD_PATHS.billing);
      }
    },
    timeoutMs: Infinity,
  });

  return (
    <p className="text-muted-foreground flex items-center gap-2 text-sm">
      <Spinner aria-hidden="true" />
      {t("You can leave this page.")}
    </p>
  );
}
