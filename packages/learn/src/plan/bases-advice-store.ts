"use client";

import { type PathBasesAdvice } from "@zoonk/core/plans/plan-bases-advice-contract";
import { safeAsync } from "@zoonk/utils/error";
import { useState } from "react";

type RecommendedBases = NonNullable<PathBasesAdvice["recommended"]>;

type Asked = {
  recommended: RecommendedBases | null;
  revision: string;
  status: "answered" | "pending" | "unanswered";
};

export type BasesAdviceStore = { ask: () => void; recommended: RecommendedBases | null };

/**
 * The learner's tap that opens the prerequisites sheet asks. The server plans the whole goal to
 * answer, so a reopen while the plan is the same keeps the answer instead of asking again; one that
 * never came is asked for on the next opening.
 */
export function useBasesAdviceStore({
  advise,
  revision,
}: {
  advise: () => Promise<PathBasesAdvice | null>;
  revision: string;
}): BasesAdviceStore {
  const [asked, setAsked] = useState<Asked | null>(null);
  const current = asked?.revision === revision ? asked : null;

  const ask = () => {
    if (current && current.status !== "unanswered") {
      return;
    }

    setAsked({ recommended: null, revision, status: "pending" });

    // It shows nothing while it waits, so it waits for the request itself: a reopen meanwhile never
    // sends a second one.
    void safeAsync(advise).then(({ data }) => {
      setAsked((now) =>
        now?.revision === revision && now.status === "pending"
          ? {
              recommended: data?.ready ? (data.recommended ?? null) : null,
              revision,
              status: data?.ready ? "answered" : "unanswered",
            }
          : now,
      );
    });
  };

  return { ask, recommended: current?.recommended ?? null };
}
