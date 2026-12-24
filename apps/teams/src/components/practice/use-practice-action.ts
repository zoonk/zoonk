"use client";

import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useTransition } from "react";

export type PracticeAnswer = { href: string } | { isFailed: true; reason?: string } | null;

/** Runs one of a practice's actions behind its button, goes where it leads, and says so when it fails. */
export function usePracticeAction() {
  const [isBusy, startTransition] = useTransition();
  const showFailed = useChangeSaveFailed();
  const t = useExtracted();
  const router = useRouter();

  const run = (action: () => Promise<PracticeAnswer>) => {
    startTransition(async () => {
      const answer = await action().catch((): PracticeAnswer => ({ isFailed: true }));

      if (answer && "isFailed" in answer && answer.reason === "talkedToday") {
        showErrorToast(t("That’s all the talking for today. You can still practice by chat."));
      } else if (answer && "isFailed" in answer) {
        showFailed();
      } else if (answer) {
        router.push(answer.href);
      }
    });
  };

  return { isBusy, run };
}
