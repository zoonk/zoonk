"use client";

import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useTransition } from "react";

export type PracticeAnswer = { href: string } | { isFailed: true; reason?: string } | null;

/** Why a practice didn't start, for whoever practices. What the company may spend is the company's to know. */
function useStartRefusals(): Readonly<Record<string, string>> {
  const t = useExtracted();
  const paused = t("Practice with an AI is paused at your company for now.");

  return {
    full: paused,
    noPlan: t("Your company needs a plan to practice with an AI."),
    paused,
    talkedToday: t("That’s all the talking for today. You can still practice by chat."),
    tooMany: t("No more chats today. More tomorrow."),
  };
}

/** Runs one of a practice's actions behind its button, goes where it leads, and says so when it fails. */
export function usePracticeAction() {
  const [isBusy, startTransition] = useTransition();
  const showFailed = useChangeSaveFailed();
  const router = useRouter();
  const refusals = useStartRefusals();

  const run = (action: () => Promise<PracticeAnswer>) => {
    startTransition(async () => {
      const answer = await action().catch((): PracticeAnswer => ({ isFailed: true }));

      if (answer && "isFailed" in answer) {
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
