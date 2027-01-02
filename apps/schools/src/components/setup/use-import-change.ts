"use client";

import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { useSecondStep } from "../second-step/second-step-provider";

/** Puts a whole list in or takes it back, with the second step when it's needed. */
export function useImportChange() {
  const t = useExtracted();
  const onFailed = useChangeSaveFailed();
  const withSecondStep = useSecondStep();
  const [pending, startTransition] = useTransition();

  const change = (send: () => Promise<{ reason?: string; status: string }>, onDone: () => void) =>
    startTransition(async () => {
      const { data } = await safeAsync(() => withSecondStep(send));

      if (data?.status === "ready") {
        onDone();
      } else if (data?.status === "refused" && data.reason === "yearClosed") {
        showErrorToast(t("That school year is closed."));
      } else if (data?.status === "refused" && data.reason === "held") {
        showErrorToast(t("These can’t be deleted yet. See why in Settings, under Students’ data."));
      } else if (data?.status !== "secondStepNeeded") {
        onFailed();
      }
    });

  return { change, pending };
}
