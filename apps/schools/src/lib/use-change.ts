"use client";

import { useSecondStep } from "@/components/second-step/second-step-provider";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useTransition } from "react";

type Answer<Data> = { status: string } & { data?: Data; reason?: string };

/**
 * Sends one change at a time. A refusal says why in the screen's own words, and anything else that went
 * wrong is the app's one "didn't save".
 */
export function useChange() {
  const router = useRouter();
  const onFailed = useChangeSaveFailed();
  const withSecondStep = useSecondStep();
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
      const { data: answer } = await safeAsync(() => withSecondStep(send));

      if (answer?.status === "ready" && answer.data !== undefined) {
        onDone?.(answer.data);
        return;
      }

      const reason = answer?.reason && why[answer.reason];

      if (reason) {
        showErrorToast(reason);
      } else if (answer?.status !== "secondStepNeeded") {
        onFailed();
      }

      // It isn't theirs anymore, such as after their role ended: the page, read again, says so.
      if (answer?.status === "notFound") {
        router.refresh();
      }
    });
  }

  return { change, pending };
}
