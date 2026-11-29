"use client";

import { type LearnerPlanOperation } from "@zoonk/core/plans/plan-contract";
import { safeAsync } from "@zoonk/utils/error";
import { useTransition } from "react";
import { useChangeSaveFailed } from "../_components/save-error";
import { useStillMounted } from "../_utils/use-still-mounted";
import { useSharedRequest } from "./layout-shared";
import { type PlanChangeOutcome, usePlanScreen } from "./plan-context";
import { useReportEditorChange } from "./plan-editor-change-context";

type PlanChangeAnswer = (outcome: PlanChangeOutcome | null) => void;

/**
 * A refused change reaches `answer` as one that didn't save. `offer`: the change is an offer the
 * plan made, so a refusal says nothing, since the plan read again offers what it allows now.
 */
export function usePlanChange({ offer = false }: { offer?: boolean } = {}) {
  const { actions, keepFocus } = usePlanScreen();
  const editor = useReportEditorChange();
  const [isPending, startTransition] = useTransition();
  const saveFailed = useChangeSaveFailed();
  const isMounted = useStillMounted();
  const request = useSharedRequest("change", isPending);

  /**
   * `answer` runs in the change's transition, so what it shows arrives with the re-planned page,
   * never over the old plan, and only while the screen that asked is still there: a sheet the
   * learner closed doesn't close the one they opened since.
   */
  const change = (
    operations: LearnerPlanOperation[],
    answer?: PlanChangeAnswer,
  ): Promise<PlanChangeOutcome | null> => {
    keepFocus();
    const done = Promise.withResolvers<PlanChangeOutcome | null>();

    startTransition(async () => {
      request.start();
      const { data: reply } = await safeAsync(() => actions.change(operations));
      const refused = reply?.status === "refused";
      const outcome = refused ? null : (reply ?? null);

      // Updates after an `await` join the transition only when started in one again.
      startTransition(() => {
        if (!outcome && !(refused && offer)) {
          saveFailed();
        }

        if (isMounted()) {
          answer?.(outcome);
        }

        if (outcome?.status === "applied" && outcome.change) {
          editor.report(outcome.change);
        }
      });

      done.resolve(outcome);
    });

    return done.promise;
  };

  return { change, isPending: request.busy };
}
