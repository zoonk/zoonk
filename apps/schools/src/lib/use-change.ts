"use client";

import { useSecondStep } from "@/components/second-step/second-step-provider";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useTransition } from "react";

type Answer<Data> = { status: string } & { data?: Data; reason?: string };

/** What each reason to refuse reads as. */
type Why = Partial<Record<string, string>>;

/**
 * Sends one change at a time and asks for the second step when it's needed. A refusal says why in the
 * screen's own words, and anything else that went wrong is the app's one "didn't save". Someone who closes
 * the question of whether it's them changed their mind, so nothing is said.
 */
export function useChange(whyByDefault: Why = {}) {
  const router = useRouter();
  const onFailed = useChangeSaveFailed();
  const withSecondStep = useSecondStep();
  const [pending, startTransition] = useTransition();

  function change<Data>(
    send: () => Promise<Answer<Data>>,
    {
      onDone,
      show,
      why = whyByDefault,
    }: {
      onDone?: (data: Data) => void;
      /** Shows it as done on the way, with a `useOptimistic` setter: what isn't saved goes back by itself. */
      show?: () => void;
      why?: Why;
    } = {},
  ) {
    startTransition(async () => {
      show?.();
      const { data: answer } = await safeAsync(() => withSecondStep(send));

      if (answer?.status === "ready" && answer.data !== undefined) {
        onDone?.(answer.data);
        router.refresh();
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
