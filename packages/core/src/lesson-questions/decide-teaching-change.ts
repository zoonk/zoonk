import "server-only";
import { eq, foundRow, tables } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getLearningProfileCacheTag } from "../cache/tags";
import { getLearnerScope, goalsOf } from "../learner/_utils/learner-scope";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { changeSaying } from "../profile/sayings/_utils/saying-writes";
import { applyTeachingChange } from "./figures/apply-teaching-change";
import { toTeachingChangeView, toTutorFigureView } from "./figures/teaching-change-view";
import {
  type TeachingChangeAnswerView,
  type TeachingChangeDecision,
} from "./teaching-change-contract";

type Outcome =
  | ({ status: "updated" } & TeachingChangeAnswerView)
  | { status: "notFound" | "unauthorized" | "conflict" | "drawing" };

export async function decideTeachingChange({
  changeId,
  decision,
}: {
  changeId: string;
  decision: TeachingChangeDecision;
}): Promise<Outcome> {
  const learner = await getLearnerScope();

  if (!learner) {
    return { status: "unauthorized" };
  }

  if (!isUuid(changeId)) {
    return { status: "notFound" };
  }

  const { userId } = learner;

  const result = await writeLearnerChange<Outcome>({ userId }, async (tx) => {
    const found = await tx.query.teachingChanges.findFirst({
      where: { goal: goalsOf(learner), id: changeId, question: { thread: { userId } }, userId },
      with: { figure: true, question: { columns: { libraryStepId: true } } },
    });

    const figure = toTutorFigureView(found?.figure ?? null);

    if (!found) {
      return unchanged({ status: "notFound" as const });
    }

    const change = toTeachingChangeView({ change: found, figure });

    if (change.status === decision.status) {
      return unchanged({ change, figure, status: "updated" as const });
    }

    const { sayingId } = found;

    if (decision.status === "applied") {
      if (figure?.status === "drawing") {
        return unchanged({ status: "drawing" as const });
      }

      const stepId = found.question.libraryStepId;

      if (!stepId || !change.canApply) {
        return unchanged({ status: "conflict" as const });
      }

      const status = await applyTeachingChange({ change: found, stepId, tx });

      if (status !== "applied") {
        return unchanged({ status: "conflict" as const });
      }
    } else {
      if (change.status !== "applied" || !sayingId) {
        return unchanged({ status: "conflict" as const });
      }

      const another = await tx.query.teachingChanges.findFirst({
        columns: { id: true },
        where: { id: { ne: changeId }, sayingId, status: "applied", userId },
      });

      if (another) {
        foundRow(
          await tx
            .update(tables.teachingChanges)
            .set({ decidedAt: new Date(), status: "undone" })
            .where(eq(tables.teachingChanges.id, changeId))
            .returning({ id: tables.teachingChanges.id }),
        );
      } else {
        await changeSaying(tx, { id: sayingId, text: null, userId });
      }
    }

    return { change: { ...change, status: decision.status }, figure, status: "updated" };
  });

  if (result.status === "updated") {
    revalidateCacheTags([getLearningProfileCacheTag(userId)]);
  }

  return result;
}
