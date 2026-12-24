"use client";

import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useTransition } from "react";
import { useTalkToUs } from "./use-talk-to-us";

type Options<Data> = {
  onReady?: (data: Data) => void;
  /** What to say for each reason the change gives. */
  refusals?: Readonly<Record<string, string>>;
};

/** Makes one change of a company and says what came of it. `pending` is for the button that made it. */
export function useChange() {
  const failed = useChangeSaveFailed();
  const [pending, startTransition] = useTransition();
  const talkToUs = useTalkToUs("teams-ai-ceiling");

  /** The same for a sheet that waits by itself, and stays open with what was typed unless this answers true. */
  async function save<Data>(
    act: () => Promise<TeamsAnswer<Data>>,
    { onReady, refusals = {} }: Options<Data> = {},
  ): Promise<boolean> {
    const { data: answer } = await safeAsync(act);

    if (answer?.status === "ready") {
      onReady?.(answer.data);
      return true;
    }

    const reason = answer?.status === "refused" ? answer.reason : "";
    const words = refusals[reason];

    if (words) {
      // Only we can lift this one before its day, so the way to us is on it.
      showErrorToast(words, reason === "paused" ? talkToUs : undefined);
    } else {
      failed();
    }

    return false;
  }

  function change<Data>(act: () => Promise<TeamsAnswer<Data>>, options?: Options<Data>) {
    startTransition(async () => {
      await save(act, options);
    });
  }

  return { change, pending, save };
}
