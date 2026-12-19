import "server-only";
import { type DrawnForm } from "@zoonk/ai/tasks/tutor/figure-forms";
import { type TransactionClient } from "@zoonk/db";
import { type EntitlementViewer } from "../../entitlements/_utils/entitlement-viewer";
import { reserveLessonDrawings } from "../../entitlements/reserve-lesson-drawings";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { preferredForm } from "./applied-figures";

/** A buddy preview is part of the admitted question. A lesson start reserves one batch. */
export async function claimFigures({
  form,
  stepIds,
  tx,
  userId,
  start,
}: {
  form: DrawnForm;
  stepIds: string[];
  tx: TransactionClient;
  userId: string;
  start?: { lessonId: string; viewer: EntitlementViewer };
}) {
  const claimed = await tx.tutorFigure.createManyAndReturn({
    data: stepIds.toSorted().map((stepId) => ({ form, stepId })),
    select: { id: true },
    skipDuplicates: true,
  });

  const [first] = claimed;

  if (!first) {
    return;
  }

  if (start && !(await reserveLessonDrawings({ ...start, targetId: first.id, tx }))) {
    await tx.tutorFigure.deleteMany({ where: { id: { in: claimed.map(({ id }) => id) } } });
    return;
  }

  await oweFollowUps({
    db: tx,
    followUps: claimed.map(({ id }) => ({ input: { figureId: id }, kind: "drawTutorFigure" })),
    userId,
  });
}

export async function oweLessonFigures({
  goalId,
  lessonId,
  tx,
  viewer,
}: {
  goalId: string;
  lessonId: string;
  tx: TransactionClient;
  viewer: EntitlementViewer;
}) {
  const { userId } = viewer;
  const change = await preferredForm(tx, goalId, userId);

  if (!change) {
    return;
  }

  const steps = await tx.step.findMany({
    select: { id: true },
    where: {
      ...CURRENT_STEPS,
      kind: "explanation",
      lessonId,
      tutorFigures: { none: { form: change.form } },
    },
  });

  if (steps.length > 0) {
    await claimFigures({
      form: change.form,
      start: { lessonId, viewer },
      stepIds: steps.map(({ id }) => id),
      tx,
      userId,
    });
  }
}
