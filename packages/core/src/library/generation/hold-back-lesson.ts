import "server-only";
import { type StudySessionStatus, type TransactionClient, prisma } from "@zoonk/db";
import { markLockedPlanInputsChanged } from "@zoonk/db/learner-writes";
import { safeAsync } from "@zoonk/utils/error";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getGoalsCacheTag, getLibraryLessonCacheTag } from "../../cache/tags";
import { toPlanChangePayload } from "../../plans/_utils/plan-change-payload";
import { hasSavedPath } from "../../plans/path/compute-path";
import { getSeenChange } from "../../plans/planner/plan-effect";
import { parsePlanGraph } from "../../plans/planner/plan-state";
import { refreshGoalPath } from "../../plans/refresh-goal-path";
import { refreshGoalPlan } from "../../plans/refresh-goal-plan";
import { oweStartedDaySettlements } from "../../sessions/_utils/owe-started-day-settlements";
import { lockPlanSourceWrite, writePlanInputs } from "../_utils/plan-input-write";
import { type HeldBackDraft, getLessonDraftLimit, parseHeldBackDrafts } from "./held-back-drafts";

const OPEN_SESSION_STATUSES: StudySessionStatus[] = ["planned", "active"];

const PLAN_REFRESH_BATCH_SIZE = 4;

class LessonClaimLostError extends Error {
  override name = "LessonClaimLostError";
}

function countSavedLessons(item: { lessonId: string | null; lessons?: number | null }): number {
  return item.lessonId ? 1 : (item.lessons ?? 1);
}

export async function moveOnWithoutLesson(
  tx: TransactionClient,
  lessonId: string,
  holdKey: string,
): Promise<string[]> {
  const items = await tx.planItem.findMany({
    select: { id: true, planId: true, titleSnapshot: true },
    where: { lessonId, status: "todo" },
  });

  const planIds = [...new Set(items.map((item) => item.planId))];

  const plans = await tx.plan.findMany({
    select: {
      graph: true,
      id: true,
      inputsKey: true,
      items: {
        select: {
          chapterId: true,
          id: true,
          kind: true,
          lessonId: true,
          lessons: true,
          phase: true,
          scheduledFor: true,
          skillId: true,
          status: true,
          titleSnapshot: true,
        },
      },
    },
    where: { id: { in: planIds } },
  });

  const planById = new Map(plans.map((plan) => [plan.id, plan]));

  /** Queue changes lock blocks before plan items; use the same order to avoid a cycle. */
  const blocks = await tx.$queryRaw<{ id: string; sessionId: string }[]>`
    SELECT block.id, block.session_id AS "sessionId" FROM study_session_blocks AS block
    JOIN study_sessions AS session ON session.id = block.session_id
    WHERE block.kind = 'learn' AND block.lesson_id = ${lessonId}::uuid
      AND session.status IN ('planned', 'active') AND block.status IN ('active', 'pending')
    ORDER BY block.id FOR UPDATE OF block
  `;

  await tx.studySessionBlock.updateMany({
    data: { status: "skipped" },
    where: {
      id: { in: blocks.map((block) => block.id) },
      kind: "learn",
      lessonId,
      session: { status: { in: OPEN_SESSION_STATUSES } },
      status: { in: ["active", "pending"] },
    },
  });

  await oweStartedDaySettlements(tx, blocks);

  await tx.planItem.updateMany({
    data: { status: "skipped" },
    where: { id: { in: items.map((item) => item.id) }, status: "todo" },
  });

  await Promise.all(
    [...Map.groupBy(items, (item) => item.planId)].map(async ([planId, removed]) => {
      const plan = planById.get(planId);

      if (plan && hasSavedPath(plan.inputsKey)) {
        await tx.planChange.create({
          data: {
            kind: "coverageChanged",
            payload: toPlanChangePayload({
              lessonHoldKey: holdKey,
              pathEffect: { lessonsAdded: 0, lessonsRemoved: removed.length, topics: [] },
              source: "system",
            }),
            planId,
            reason: "",
            status: "applied",
          },
        });

        return;
      }

      const before = plan?.items ?? [];
      const ids = new Set(removed.map((item) => item.id));

      const effect = getSeenChange({
        after: before.map((item) =>
          ids.has(item.id) ? { ...item, status: "skipped" as const } : item,
        ),
        before,
        graph: parsePlanGraph(plan?.graph),
        lessonsAfter: countSavedLessons,
        lessonsBefore: countSavedLessons,
      });

      await tx.planChange.create({
        data: {
          kind: "estimateUpdated",
          payload: toPlanChangePayload({ effect, lessonHoldKey: holdKey, source: "system" }),
          planId,
          reason: "An unplayable lesson was set aside.",
          status: "applied",
        },
      });
    }),
  );

  return planIds;
}

export async function readHeldPlanIds(tx: TransactionClient, holdKey: string): Promise<string[]> {
  const losses = await tx.planChange.findMany({
    select: { planId: true },
    where: {
      kind: { in: ["coverageChanged", "estimateUpdated"] },
      payload: { equals: holdKey, path: ["lessonHoldKey"] },
    },
  });

  return [...new Set(losses.map((loss) => loss.planId))];
}

export async function refreshPlansWithoutLesson(planIds: readonly string[]): Promise<string[]> {
  const plans = await prisma.plan.findMany({
    select: { goal: { select: { userId: true } }, goalId: true, inputsKey: true },
    where: { id: { in: [...planIds] } },
  });

  const failures: Error[] = [];

  for (let offset = 0; offset < plans.length; offset += PLAN_REFRESH_BATCH_SIZE) {
    // oxlint-disable-next-line no-await-in-loop -- Bound planning work while every affected plan settles before retry.
    const results = await Promise.allSettled(
      plans
        .slice(offset, offset + PLAN_REFRESH_BATCH_SIZE)
        .map((plan) =>
          hasSavedPath(plan.inputsKey)
            ? refreshGoalPath({ goalId: plan.goalId, keepsOpenUndo: true })
            : refreshGoalPlan({ goalId: plan.goalId }),
        ),
    );

    for (const result of results) {
      if (result.status === "rejected") {
        failures.push(
          result.reason instanceof Error ? result.reason : new Error(String(result.reason)),
        );
      }
    }
  }

  const [failure] = failures;

  if (failure) {
    throw failure;
  }

  return [...new Set(plans.map((plan) => plan.goal.userId))];
}

export async function holdBackLessonDraft({
  lessonId,
  model,
  problems,
  workflowRunId,
}: {
  lessonId: string;
  model: string;
  problems: HeldBackDraft["problems"];
  workflowRunId: string;
}): Promise<{ setAside: boolean } | null> {
  const holdKey = `${lessonId}:${workflowRunId}`;

  const { data: heldBack, error } = await safeAsync(() =>
    writePlanInputs(async (tx) => {
      const lesson = await tx.lesson.findFirst({
        select: { contentStatus: true, heldBackDrafts: true, ownerId: true, setAsideAt: true },
        where: { contentRunId: workflowRunId, id: lessonId },
      });

      if (!lesson) {
        return null;
      }

      const previous = parseHeldBackDrafts(lesson.heldBackDrafts);

      if (lesson.contentStatus !== "running") {
        const saved = previous.find((draft) => draft.runId === workflowRunId);

        return lesson.setAsideAt && saved
          ? { planIds: await readHeldPlanIds(tx, holdKey), setAside: true }
          : null;
      }

      const now = new Date();
      const draft = { heldBackAt: now.toISOString(), model, problems, runId: workflowRunId };
      const drafts = [...previous, draft];

      const setAside = drafts.length >= getLessonDraftLimit(lesson.ownerId);

      const dependentPlanIds = await lockPlanSourceWrite(tx, { lessonIds: [lessonId] });

      if (setAside) {
        await markLockedPlanInputsChanged(tx, { planIds: dependentPlanIds });
      }

      const planIds = setAside ? await moveOnWithoutLesson(tx, lessonId, holdKey) : [];

      const { count } = await tx.lesson.updateMany({
        data: {
          contentStatus: setAside ? "failed" : "pending",
          heldBackDrafts: drafts,
          setAsideAt: setAside ? now : null,
        },
        where: { contentRunId: workflowRunId, contentStatus: "running", id: lessonId },
      });

      if (count === 0) {
        throw new LessonClaimLostError();
      }

      return { planIds, setAside };
    }),
  );

  if (error instanceof LessonClaimLostError) {
    return null;
  }

  if (error) {
    throw error;
  }

  if (!heldBack) {
    return null;
  }

  const userIds = heldBack.setAside ? await refreshPlansWithoutLesson(heldBack.planIds) : [];

  revalidateCacheTags([
    getLibraryLessonCacheTag(lessonId),
    ...userIds.map((userId) => getGoalsCacheTag(userId)),
  ]);

  return { setAside: heldBack.setAside };
}
