"use client";

import { confirmPaymentAction } from "@/lib/billing-actions";
import { getBillingPath } from "@zoonk/core/teams/money/billing-paths";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Spinner } from "@zoonk/ui/components/spinner";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent } from "react";

const RETRY_MS = 5000;

/** Asks Stripe itself, whose event can come late or never, and again while it doesn't answer. */
export function ConfirmingPayment({
  company,
  onSaved,
}: {
  company: string;
  /** In a sheet, which goes on where it is. The bill opens when it's left out. */
  onSaved?: () => void;
}) {
  const t = useExtracted();
  const { replace } = useRouter();

  const goOn = useEffectEvent(() => {
    if (onSaved) {
      onSaved();
    } else {
      replace(getBillingPath(company));
    }
  });

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let left = false;

    const confirm = async () => {
      const isSaved = await confirmPaymentAction(company).catch(() => false);

      if (left) {
        return;
      }

      if (isSaved) {
        goOn();
      } else {
        timer = setTimeout(() => void confirm(), RETRY_MS);
      }
    };

    void confirm();

    return () => {
      left = true;
      clearTimeout(timer);
    };
  }, [company]);

  return (
    <p className="text-muted-foreground flex items-center gap-2 text-sm">
      <Spinner aria-hidden="true" />
      {t("Confirming your payment. You can leave this page.")}
    </p>
  );
}
