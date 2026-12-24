"use client";

import { changePlanAction } from "@/lib/settings-actions";
import { useChange } from "@/lib/use-change";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { useState } from "react";

type Sent = Parameters<typeof changePlanAction>[0];

/** Changes a school's plan, and goes on to Stripe's page when the rest happens there. */
export function usePlanChange() {
  const t = useExtracted();
  const locale = useAppLocale();
  const [isLeaving, setIsLeaving] = useState(false);

  const { change, pending } = useChange({
    cardFailed: t("The card was refused. Change it and try again."),
    hasPlan: t("Your school already has a plan or had its trial."),
    notYours: t("Your plan changed meanwhile. Open this page again."),
    otherWaits: t("We’re still checking your other school. Try this one after that."),
  });

  function send(sent: Sent, onDone?: () => void) {
    change(() => changePlanAction(sent, locale), {
      onDone: ({ url }) => {
        if (url) {
          setIsLeaving(true);
          globalThis.location.assign(url);
        }

        onDone?.();
      },
    });
  }

  return { busy: pending || isLeaving, send };
}
