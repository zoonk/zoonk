"use client";

import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useTransition } from "react";

export type PracticeAnswer = { href: string } | { isFailed: true } | null;

/** Runs one of a practice's actions behind its button, goes where it leads, and says so when it fails. */
export function usePracticeAction() {
  const [isBusy, startTransition] = useTransition();
  const showFailed = useChangeSaveFailed();
  const router = useRouter();

  const run = (action: () => Promise<PracticeAnswer>) => {
    startTransition(async () => {
      const answer = await action().catch(() => ({ isFailed: true }) as const);

      if (answer && "isFailed" in answer) {
        showFailed();
      } else if (answer) {
        router.push(answer.href);
      }
    });
  };

  return { isBusy, run };
}
