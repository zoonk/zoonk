"use client";

import { usePlanSheet } from "@/components/billing/plan-sheet-context";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useTransition } from "react";

export type PracticeAnswer = { href: string } | { isFailed: true; reason?: string } | null;

/** What the company may spend is the company's to know. */
function useStartRefusals(): Readonly<Record<string, string>> {
  const t = useExtracted();
  const paused = t("Practice with an AI is paused at your company for now.");

  return {
    full: paused,
    noPlan: t("Your company needs a plan to practice with an AI."),
    paused,
    talkedToday: t("That’s all the talking for today. You can still practice by chat."),
    tooMany: t("No more chats today. More tomorrow."),
    triedToday: t("That’s a lot for one day. Try again tomorrow."),
  };
}

export function usePracticeAction() {
  const [isBusy, startTransition] = useTransition();
  const showFailed = useChangeSaveFailed();
  const router = useRouter();
  const refusals = useStartRefusals();
  const openPlan = usePlanSheet();

  const run = (action: () => Promise<PracticeAnswer>) => {
    startTransition(async () => {
      const answer = await action().catch((): PracticeAnswer => ({ isFailed: true }));

      if (answer && "isFailed" in answer) {
        if (answer.reason === "noPlan" && (await openPlan().catch(() => false))) {
          return;
        }

        const words = refusals[answer.reason ?? ""];

        if (words) {
          showErrorToast(words);
        } else {
          showFailed();
        }
      } else if (answer) {
        router.push(answer.href);
      }
    });
  };

  return { isBusy, run };
}
