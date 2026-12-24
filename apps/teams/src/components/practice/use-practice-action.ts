"use client";

import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useTransition } from "react";

type Answer = { href: string } | { isFailed: true; reason?: string } | null;

/** Why a chat didn't start, for whoever practices. What the company may spend is the company's to know. */
function useStartRefusals(): Readonly<Record<string, string>> {
  const t = useExtracted();
  const paused = t("Chats are paused at your company for now.");

  return {
    full: paused,
    noPlan: t("Your company needs a plan to practice by chat."),
    paused,
    tooMany: t("No more chats today. More tomorrow."),
  };
}

/** Runs one of a practice's actions behind its button, goes where it leads, and says so when it fails. */
export function usePracticeAction() {
  const [isBusy, startTransition] = useTransition();
  const showFailed = useChangeSaveFailed();
  const router = useRouter();
  const refusals = useStartRefusals();

  const run = (action: () => Promise<Answer>) => {
    startTransition(async () => {
      const answer: Answer = await action().catch(() => ({ isFailed: true }));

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
