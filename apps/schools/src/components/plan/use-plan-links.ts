"use client";

import { changePlanLinksAction, undoPlanAction } from "@/lib/plan-actions";
import { useChange } from "@/lib/use-change";
import { type PlanLink } from "@zoonk/core/schools/teaching/own-plan";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { type PlanView } from "./plan-parts";
import { usePlanReasons } from "./use-plan-reasons";

export type PlanLinks = {
  busy: boolean;
  /** `onDone` runs once they're saved. */
  save: (links: PlanLink[], onDone?: () => void) => void;
};

/** Changes the teacher's own links. Null for a plan that isn't saved yet, was taught, or isn't theirs. */
export function usePlanLinks({
  page: { content },
  seen,
}: Pick<PlanView, "page" | "seen">): PlanLinks | null {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange(usePlanReasons());

  if (!seen?.may.change || !seen.planId || !content) {
    return null;
  }

  const { id: sessionId, planId, revision } = seen;

  return {
    busy: pending,
    save: (links, onDone) =>
      change(
        async () => {
          const answer = await changePlanLinksAction({ links, planId, revision, sessionId });

          // Another tab was first: the page then shows what's there now.
          if (answer.status === "refused" && answer.reason === "changedElsewhere") {
            router.refresh();
          }

          return answer;
        },
        {
          onDone: (saved) => {
            onDone?.();

            if (links.length < content.links.length) {
              showSuccessToast(t("Link removed"), {
                label: t("Undo"),
                onClick: () =>
                  change(() => undoPlanAction({ revision: saved.revision, sessionId })),
              });
            }
          },
        },
      ),
  };
}
