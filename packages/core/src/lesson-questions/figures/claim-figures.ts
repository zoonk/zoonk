import "server-only";
import { type DrawnForm } from "@zoonk/ai/tasks/tutor/figure-forms";
import { type TransactionClient, and } from "@zoonk/db";
import {
  type EntitlementViewer,
  getEntitlementViewerFor,
} from "../../entitlements/_utils/entitlement-viewer";
import { lockUsageForViewer } from "../../entitlements/_utils/usage-lock";
import { reserveLessonDrawings } from "../../entitlements/reserve-lesson-drawings";
import { type FollowUp } from "../../follow-ups/follow-up-contract";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { findResumableRun } from "../../lesson-player/_utils/resumable-run";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { findPlanFirstLessonId } from "../../plans/_utils/plan-first-lesson";
import { preferredForm } from "./applied-figures";

type DrawingBatch = {
  stepIds: string[];
  start?: { lessonId: string; viewer: EntitlementViewer; preparing: boolean };
};

/** Lock in step order across learners, but reserve for the current lesson before the next one. */
export async function claimFigures({
  form,
  batches,
  tx,
  userId,
}: {
  form: DrawnForm;
  batches: DrawingBatch[];
  tx: TransactionClient;
  userId: string;
}) {
  const stepIds = batches.flatMap((batch) => batch.stepIds);

  const claimed = await tx.orm.public.TutorFigure.select("id", "stepId").createAll(
    stepIds.toSorted().map((stepId) => ({ form, stepId })),
    { onConflict: "skip" },
  );

  const byStep = new Map(claimed.map(({ id, stepId }) => [stepId, id]));
  const followUps: FollowUp[] = [];
  const refused: { figureIds: string[]; preparing: boolean }[] = [];

  for (const batch of batches) {
    const [first, ...rest] = batch.stepIds.flatMap((stepId) => byStep.get(stepId) ?? []);

    if (first) {
      // oxlint-disable-next-line no-await-in-loop -- The next reservation must see the previous batch's spend.
      if (!batch.start || (await reserveLessonDrawings({ ...batch.start, targetId: first, tx }))) {
        followUps.push({ input: { figureIds: [first, ...rest] }, kind: "drawTutorFigure" });
      } else {
        refused.push({ figureIds: [first, ...rest], preparing: batch.start.preparing });
      }
    }
  }

  if (refused.length > 0) {
    await tx.orm.public.TutorFigure.where((row) =>
      row.id.in(refused.flatMap((batch) => batch.figureIds)),
    ).deleteAndCount();
  }

  if (followUps.length > 0) {
    await oweFollowUps({ db: tx, followUps, userId });
  }

  return {
    openLessonRefused: refused.some((batch) => !batch.preparing),
    recorded: followUps.length > 0,
  };
}

type Goal = { goalId: string; tx: TransactionClient; userId: string };

export async function oweLessonFigures({
  goalId,
  lessonId,
  tx,
  userId,
  viewer,
  publishedLessonId,
  previewStepId,
}: Goal & {
  previewStepId?: string;
  lessonId?: string;
  viewer?: EntitlementViewer;
  publishedLessonId?: string;
}) {
  const change = await preferredForm(tx, goalId, userId);

  if (!change) {
    return false;
  }

  const plan = { db: tx, goalId, userId };
  let next = await findPlanFirstLessonId({ ...plan, currentLessonId: lessonId });

  if (publishedLessonId && next && publishedLessonId !== next) {
    const run = await findResumableRun(tx, {
      askedRedoBlockId: null,
      goalId,
      lessonId: next,
      now: new Date(),
      userId,
    });

    if (run?.goalId !== goalId) {
      return false;
    }

    next = await findPlanFirstLessonId({ ...plan, currentLessonId: next });

    if (publishedLessonId !== next) {
      return false;
    }
  }

  const lessonIds = [lessonId, next].filter((id) => typeof id === "string");

  if (lessonIds.length === 0) {
    return false;
  }

  const steps = await tx.orm.public.Step.where({ ...CURRENT_STEPS, kind: "explanation" })
    .where((step) =>
      and(
        step.lesson.some(libraryRowsVisibleTo(userId)),
        step.lessonId.in(lessonIds),
        step.tutorFigures.none({ form: change.form }),
      ),
    )
    .orderBy((step) => step.position.asc())
    .select("id", "lessonId")
    .all();

  if (steps.length === 0) {
    return false;
  }

  const owner = viewer ?? (await getEntitlementViewerFor(userId, tx));

  if (!owner) {
    return { openLessonRefused: true, recorded: false };
  }

  if (!viewer) {
    await lockUsageForViewer({ transaction: tx, userId });
  }

  return claimFigures({
    batches: [
      ...(previewStepId ? [{ stepIds: [previewStepId] }] : []),
      ...lessonIds.map((id) => ({
        start: { lessonId: id, preparing: id !== lessonId, viewer: owner },
        stepIds: steps
          .filter((step) => step.lessonId === id && step.id !== previewStepId)
          .map((step) => step.id),
      })),
    ],
    form: change.form,
    tx,
    userId,
  });
}

/** The plan can ask before there are screens. A direct request must hold its own generation claim. */
export async function owePublishedLessonFigures({
  directGoalId,
  lessonId,
  planGoalId,
  tx,
}: {
  directGoalId?: string;
  lessonId: string;
  planGoalId?: string;
  tx: TransactionClient;
}) {
  const goalId = planGoalId ?? directGoalId;

  if (!goalId) {
    return;
  }

  const goal = await tx.orm.public.Goal.where({ id: goalId, status: "active" })
    .where((row) =>
      and(
        row.plan.some((plan) => plan.items.some({ lessonId, status: "todo" })),
        row.teachingChanges.some({ status: "applied" }),
      ),
    )
    .with(
      (goals) =>
        !planGoalId &&
        goals.where((row) =>
          row.user.some((user) =>
            user.usageRecords.some({
              generated: true,
              kind: "lessonStart",
              releasedAt: null,
              targetId: lessonId,
            }),
          ),
        ),
    )
    .select("userId")
    .first();

  if (goal) {
    await oweLessonFigures({ goalId, publishedLessonId: lessonId, tx, userId: goal.userId });
  }
}
