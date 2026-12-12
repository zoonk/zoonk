"use client";

import { type PathLearnerOperation } from "@zoonk/core/plans/path-plan-contract";
import { LEFT, untilNavigation } from "@zoonk/ui/lib/page-visit";
import { safeAsync } from "@zoonk/utils/error";
import { useTransition } from "react";
import { useChangeSaveFailed } from "../_components/save-error";
import { useStillMounted } from "../_utils/use-still-mounted";
import { useSharedRequest } from "./layout-shared";
import { type PlanChangeOutcome, usePlanScreen } from "./plan-context";
import { useReportEditorChange } from "./plan-editor-change-context";

type PlanChangeAnswer = (outcome: PlanChangeOutcome | null) => void;

/** A refused change reaches `answer` as one that didn't save, unless `onRefused` shows the plan as it now is. */
export function usePlanChange() {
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
    operations: PathLearnerOperation[],
    answer?: PlanChangeAnswer,
    { onRefused }: { onRefused?: () => void } = {},
  ): Promise<PlanChangeOutcome | null> => {
    keepFocus();
    const done = Promise.withResolvers<PlanChangeOutcome | null>();

    startTransition(async () => {
      request.start();
      const { data: reply } = await safeAsync(() => untilNavigation(actions.change(operations)));

      if (reply === LEFT) {
        done.resolve(null);
        return;
      }

      const outcome = !reply || reply.status === "refused" ? null : reply;

      // Updates after an `await` join the transition only when started in one again.
      startTransition(() => {
        if (reply?.status === "refused" && onRefused) {
          if (isMounted()) {
            onRefused();
          }

          return;
        }

        if (!outcome) {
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
