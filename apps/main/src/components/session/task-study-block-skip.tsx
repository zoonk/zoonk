"use client";

import { type StudyBlockSkip } from "@/lib/session/study-block-skip";
import { useSetStudyBlockSkipped } from "@/lib/session/use-study-block-skip";
import { useStudyNavigation } from "@/lib/session/use-study-navigation";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import {
  type SkipNoun,
  StudyBlockSkipContext,
  getSkipNoun,
  getSkipNounOfKind,
} from "@zoonk/learn/session/study-block-skip-menu";
import { safeAsync } from "@zoonk/utils/error";
import { type ReactNode } from "react";

/** Stopping the day from inside one of its tasks, after the task saved what it holds (`before`). */
function useStopDay(sessionId: string | undefined) {
  const navigation = useStudyNavigation(sessionId ?? "");
  const saveFailed = useChangeSaveFailed();

  if (!sessionId) {
    return;
  }

  return async (before?: () => Promise<boolean>) => {
    const { data: stopped } = await safeAsync(async () =>
      before && !(await before()) ? false : navigation.stop(),
    );

    if (!stopped) {
      saveFailed();
    }
  };
}

/**
 * The skip names the task from its kind, or from `block` when the page holds the whole block, or as
 * `noun` says when the page knows what the task is, such as a challenge that is a call.
 */
export function TaskStudyBlockSkip({
  block,
  children,
  noun,
  offer,
}: {
  block?: Parameters<typeof getSkipNoun>[0];
  children: ReactNode;
  noun?: SkipNoun;
  offer?: StudyBlockSkip | null;
}) {
  const setSkipped = useSetStudyBlockSkipped("task");
  const stop = useStopDay(offer?.sessionId);

  return (
    <StudyBlockSkipContext
      value={
        offer?.skip === "offer"
          ? {
              noun: noun ?? (block ? getSkipNoun(block) : getSkipNounOfKind(offer.kind)),
              skip: (before) => setSkipped(offer, before),
              stop,
            }
          : null
      }
    >
      {children}
    </StudyBlockSkipContext>
  );
}
