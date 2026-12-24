"use client";

import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useTransition } from "react";

type Options<Data> = {
  onReady?: (data: Data) => void;
  /** What to say for each reason the change gives. */
  refusals?: Readonly<Record<string, string>>;
};

/** Makes one change of a company and says what came of it. `pending` is for the button that made it. */
export function useChange() {
  const failed = useChangeSaveFailed();
  const [pending, startTransition] = useTransition();

  function change<Data>(
    act: () => Promise<TeamsAnswer<Data>>,
    { onReady, refusals = {} }: Options<Data> = {},
  ) {
    startTransition(async () => {
      const { data: answer } = await safeAsync(act);

      if (answer?.status === "ready") {
        onReady?.(answer.data);
        return;
      }

      const words = answer?.status === "refused" ? refusals[answer.reason] : undefined;

      if (words) {
        showErrorToast(words);
      } else {
        failed();
      }
    });
  }

  return { change, pending };
}
