"use client";

import {
  answerNewerPlanAction,
  answerPlanAction,
  changePlanAction,
  movePlanAction,
  planItemAction,
  planOwnVersionAction,
  removePlanAction,
  sendPlansAction,
  undoPlanAction,
} from "@/lib/plan-actions";
import { getPlanPath } from "@/lib/school-paths";
import { undo } from "@/lib/undo";
import { useChange } from "@/lib/use-change";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { type PlanTime, type PlanView } from "./plan-parts";
import { usePlanReasons } from "./use-plan-reasons";

/** Everything the plan's page does. Each change names the plan that was drawn, never the one that's there now. */
export function usePlanActions({ back, next, page: { item, newer, own }, seen }: PlanView) {
  const t = useExtracted();
  const router = useRouter();

  const { change, pending } = useChange(usePlanReasons(), {
    // Another tab was first: the page then shows what's there now.
    onRefused: { changedElsewhere: () => router.refresh() },
  });

  const { day, gradeKey, id: sessionId, planId, revision, slot } = seen;
  const { classSubjectId } = seen.class;
  const itemId = item.id;

  return {
    answerNewer: (take: boolean) =>
      newer &&
      change(() => answerNewerPlanAction({ planId: newer.planId, revision, sessionId, take })),
    ask: (said: string, onDone: () => void) =>
      change(() => changePlanAction({ revision, said, sessionId }), { onDone }),
    busy: pending,
    move: (to: PlanTime) =>
      change(() => movePlanAction({ itemId, sessionId, to: { day: to.day, slot: to.slot } })),
    /** The same plan for another class of theirs, on its next empty time. */
    planNext: () =>
      next &&
      change(
        () =>
          planItemAction({ classSubjectId: next.classSubjectId, gradeKey: next.gradeKey, itemId }),
        { onDone: ({ sessionId: id }) => router.push(getPlanPath(id)) },
      ),
    remove: () =>
      change(() => removePlanAction({ itemId, sessionId }), {
        onDone: () => {
          showSuccessToast(t("Taken off the calendar"), {
            label: t("Undo"),
            onClick: () =>
              change(
                async () =>
                  (await undo("savePlans", {
                    classSubjectId,
                    gradeKey,
                    plans: [{ day, itemId, planId, slot }],
                  })) ?? { status: "failed" },
              ),
          });

          router.replace(back.href);
        },
      }),
    send: () => change(() => sendPlansAction([{ classSubjectId, sessionIds: [sessionId] }])),
    undo: () => change(() => undoPlanAction({ revision, sessionId })),
    /** The class as they changed it for another one of theirs. */
    useOwn: () =>
      own &&
      change(() =>
        planOwnVersionAction({
          classSubjectId,
          day,
          gradeKey,
          itemId,
          slot,
          versionId: own.versionId,
        }),
      ),
    /** What whoever reads the plans says, or the teacher writes back with no state. */
    write: ({
      onDone,
      state,
      words,
    }: {
      onDone?: () => void;
      state: "approved" | "asked" | null;
      words: string;
    }) =>
      change(() => answerPlanAction({ read: { planId, revision }, sessionId, state, words }), {
        onDone,
      }),
  };
}

export type PlanActions = ReturnType<typeof usePlanActions>;
