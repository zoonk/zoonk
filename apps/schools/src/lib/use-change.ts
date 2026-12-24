"use client";

import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useTransition } from "react";

type Answer<Data> = { status: string } & { data?: Data; reason?: string };

/**
 * Sends one change at a time. A refusal says why in the screen's own words, and anything else that went
 * wrong is the app's one "didn't save".
 */
export function useChange() {
  const onFailed = useChangeSaveFailed();
  const [pending, startTransition] = useTransition();

  function change<Data>(
    send: () => Promise<Answer<Data>>,
    {
      onDone,
      why = {},
    }: {
      onDone?: (data: Data) => void;
      /** What each reason to refuse reads as. */
      why?: Partial<Record<string, string>>;
    } = {},
  ) {
    startTransition(async () => {
      const { data: answer } = await safeAsync(send);

      if (answer?.status === "ready" && answer.data !== undefined) {
        onDone?.(answer.data);
        return;
      }

      const reason = answer?.reason && why[answer.reason];

      if (reason) {
        showErrorToast(reason);
      } else {
        onFailed();
      }
    });
  }

  return { change, pending };
}
