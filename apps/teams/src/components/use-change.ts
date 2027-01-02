"use client";

import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { unstable_rethrow } from "next/navigation";
import { useTransition } from "react";
import { usePlanSheet } from "./billing/plan-sheet-context";
import { useTalkToUs } from "./use-talk-to-us";

type Options<Data> = {
  onReady?: (data: Data) => void;
  refusals?: Readonly<Record<string, string>>;
};

/** What a plan is the answer to, so its sheet opens in place of the words that say it's missing. */
const PLAN_MISSING: ReadonlySet<string> = new Set(["freeUsed", "noPlan"]);

export function useChange() {
  const failed = useChangeSaveFailed();
  const [pending, startTransition] = useTransition();
  const openPlan = usePlanSheet();
  const talkToUs = useTalkToUs("teams-ai-ceiling");

  /** The same for a sheet that waits by itself, and stays open with what was typed unless this answers true. */
  async function save<Data>(
    act: () => Promise<TeamsAnswer<Data>>,
    { onReady, refusals = {} }: Options<Data> = {},
  ): Promise<boolean> {
    const { data: answer, error } = await safeAsync(act);
    // One that leaves for another site answers with a rejection the router takes.
    unstable_rethrow(error);

    if (answer?.status === "ready") {
      onReady?.(answer.data);
      return true;
    }

    const reason = answer?.status === "refused" ? answer.reason : "";

    if (PLAN_MISSING.has(reason) && (await openPlan().catch(() => false))) {
      return false;
    }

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
