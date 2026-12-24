import "server-only";
import { found, related } from "@zoonk/db";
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
    const saved = await tx.orm.public.TeachingChange.where({ id: changeId, userId })
      .where((row) => row.goal.some(goalsOf(learner)))
      .where((row) => row.question.some((question) => question.thread.some({ userId })))
      .include("figure")
      .include("question", (question) => question.select("libraryStepId"))
      .first();

    const figure = toTutorFigureView(saved?.figure ?? null);

    if (!saved) {
      return unchanged({ status: "notFound" as const });
    }

    const change = toTeachingChangeView({ change: saved, figure });

    if (change.status === decision.status) {
      return unchanged({ change, figure, status: "updated" as const });
    }

    const { sayingId } = saved;

    if (decision.status === "applied") {
      if (figure?.status === "drawing") {
        return unchanged({ status: "drawing" as const });
      }

      const stepId = related(saved.question).libraryStepId;

      if (!stepId || !change.canApply) {
        return unchanged({ status: "conflict" as const });
      }

      const status = await applyTeachingChange({ change: saved, stepId, tx });

      if (status !== "applied") {
        return unchanged({ status: "conflict" as const });
      }
    } else {
      if (change.status !== "applied" || !sayingId) {
        return unchanged({ status: "conflict" as const });
      }

      const another = await tx.orm.public.TeachingChange.where({
        sayingId,
        status: "applied",
        userId,
      })
        .where((row) => row.id.neq(changeId))
        .select("id")
        .first();

      if (another) {
        await found(
          tx.orm.public.TeachingChange.where({ id: changeId }).updateAll({
            decidedAt: new Date(),
            status: "undone",
          }),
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
