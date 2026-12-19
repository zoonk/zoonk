import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getLearningProfileCacheTag } from "../cache/tags";
import { getEntitlementViewerFor } from "../entitlements/_utils/entitlement-viewer";
import { lockUsageForViewer } from "../entitlements/_utils/usage-lock";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { libraryRowsVisibleTo } from "../library/_utils/library-visibility";
import { CURRENT_STEPS } from "../library/lessons/lesson-versions";
import { changeSaying, hasSayingRoom, writeSaying } from "../profile/sayings/_utils/saying-writes";
import { getSession } from "../users/get-session";
import { oweLessonFigures } from "./figures/claim-figures";
import { toTeachingChangeView, toTutorFigureView } from "./figures/teaching-change-view";
import {
  type TeachingChangeAnswerView,
  type TeachingChangeDecision,
} from "./teaching-change-contract";

type Outcome =
  | ({ status: "updated" } & TeachingChangeAnswerView)
  | { status: "notFound" | "unauthorized" | "conflict" | "drawing" };

async function drawRemainingScreens(
  tx: TransactionClient,
  userId: string,
  goalId: string,
  lessonId: string,
) {
  const viewer = await getEntitlementViewerFor(userId, tx);

  if (viewer) {
    await lockUsageForViewer({ transaction: tx, userId });
    await oweLessonFigures({ goalId, lessonId, tx, viewer });
  }
}

export async function decideTeachingChange({
  changeId,
  decision,
}: {
  changeId: string;
  decision: TeachingChangeDecision;
}): Promise<Outcome> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  if (!isUuid(changeId)) {
    return { status: "notFound" };
  }

  const userId = session.user.id;

  const result = await writeLearnerChange<Outcome>({ userId }, async (tx) => {
    const found = await tx.teachingChange.findFirst({
      include: { figure: true, question: { select: { libraryStepId: true } } },
      where: { goal: { userId }, id: changeId, question: { thread: { userId } }, userId },
    });

    const figure = toTutorFigureView(found?.figure ?? null);

    if (!found) {
      return unchanged({ status: "notFound" as const });
    }

    const change = toTeachingChangeView({ change: found, figure });

    if (change.status === decision.status) {
      return unchanged({ change, figure, status: "updated" as const });
    }

    const { goalId, sayingId, text, questionId } = found;

    if (decision.status === "applied") {
      if (figure?.status === "drawing") {
        return unchanged({ status: "drawing" as const });
      }

      const stepId = found.question.libraryStepId;

      if (!stepId || !change.canApply) {
        return unchanged({ status: "conflict" as const });
      }

      const step = await tx.step.findFirst({
        select: { lessonId: true },
        where: {
          ...CURRENT_STEPS,
          id: stepId,
          lesson: { ...libraryRowsVisibleTo(userId), contentStatus: "completed" },
        },
      });

      if (!step) {
        return unchanged({ status: "conflict" as const });
      }

      const existing = await tx.learnerSaying.findFirst({
        select: { id: true },
        where: {
          OR: [{ text }, ...(sayingId ? [{ id: sayingId }] : [])],
          goalId,
          removedAt: null,
          source: "buddy",
          teachingChanges: { some: { status: "applied" } },
          userId,
        },
      });

      if (!existing && !(await hasSayingRoom(tx, userId))) {
        return unchanged({ status: "conflict" as const });
      }

      const saying =
        existing ??
        (sayingId
          ? await tx.learnerSaying.update({
              data: { removedAt: null },
              where: { id: sayingId, userId },
            })
          : await writeSaying(tx, {
              goalId,
              source: "buddy",
              sourceRef: questionId,
              text,
              userId,
            }));

      await tx.teachingChange.update({
        data: { decidedAt: new Date(), sayingId: saying.id, status: "applied" },
        where: { id: changeId },
      });

      await drawRemainingScreens(tx, userId, goalId, step.lessonId);
    } else {
      if (change.status !== "applied" || !sayingId) {
        return unchanged({ status: "conflict" as const });
      }

      const another = await tx.teachingChange.findFirst({
        select: { id: true },
        where: { id: { not: changeId }, sayingId, status: "applied", userId },
      });

      if (another) {
        await tx.teachingChange.update({
          data: { decidedAt: new Date(), status: "undone" },
          where: { id: changeId },
        });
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
