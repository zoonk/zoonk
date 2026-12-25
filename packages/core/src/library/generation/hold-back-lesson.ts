import "server-only";
import { type TransactionClient, db, jsonAt, matching, sql, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { inWaves } from "@zoonk/utils/waves";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getGoalsCacheTag, getLibraryLessonCacheTag } from "../../cache/tags";
import { releaseUnplayedLessons } from "../../entitlements/_utils/release-unplayed-lessons";
import { markReadingPlansChanged } from "../../learner/_utils/mark-learner-changed";
import { toPlanChangePayload } from "../../plans/_utils/plan-change-payload";
import { PLAN_REFRESHES_AT_ONCE } from "../../plans/plan-refresh-waves";
import { refreshGoalPath } from "../../plans/refresh-goal-path";
import { type HeldBackDraft, getLessonDraftLimit, parseHeldBackDrafts } from "./held-back-drafts";

class LessonClaimLostError extends Error {
  override name = "LessonClaimLostError";
}

export async function moveOnWithoutLesson(
  tx: TransactionClient,
  lessonId: string,
  holdKey: string,
): Promise<string[]> {
  const items = await tx.query.planItems.findMany({
    columns: { planId: true, status: true, titleSnapshot: true },
    where: { lessonId, status: { in: ["todo", "skipped"] } },
  });

  const planIds = [...new Set(items.map((item) => item.planId))];

  /** Queue changes lock blocks before plan items; use the same order to avoid a cycle. */
  const { rows: blocks } = await tx.execute<{ id: string; sessionId: string }>(sql`
    SELECT block.id, block.session_id AS "sessionId" FROM study_session_blocks AS block
    WHERE block.kind = 'learn' AND block.lesson_id = ${lessonId}::uuid AND block.status = 'active'
    ORDER BY block.id FOR UPDATE OF block
  `);

  await tx
    .update(tables.studySessionBlocks)
    .set({ status: "skipped" })
    .where(
      matching.studySessionBlocks({
        id: { in: blocks.map((block) => block.id) },
        kind: "learn",
        lessonId,
        status: "active",
      }),
    );

  await tx
    .delete(tables.planItems)
    .where(matching.planItems({ lessonId, status: { in: ["todo", "skipped"] } }));

  const lost = items.filter((item) => item.status === "todo");

  await Promise.all(
    [...Map.groupBy(lost, (item) => item.planId)].map(([planId, removed]) =>
      tx
        .insert(tables.planChanges)
        .values({
          kind: "coverageChanged",
          payload: toPlanChangePayload({
            lessonHoldKey: holdKey,
            pathEffect: {
              lessonsAdded: 0,
              lessonsRemoved: removed.length,
              topics: [...new Set(removed.flatMap((item) => item.titleSnapshot ?? []))],
            },
            source: "system",
          }),
          planId,
          reason: "",
          status: "applied",
        }),
    ),
  );

  return planIds;
}

export async function readHeldPlanIds(tx: TransactionClient, holdKey: string): Promise<string[]> {
  const losses = await tx.query.planChanges.findMany({
    columns: { planId: true },
    where: {
      RAW: (row) => jsonAt(row.payload, ["lessonHoldKey"]).eq(holdKey),
      kind: "coverageChanged",
    },
  });

  return [...new Set(losses.map((loss) => loss.planId))];
}

export async function refreshPlansWithoutLesson(planIds: readonly string[]): Promise<string[]> {
  const plans = await db.query.plans.findMany({
    columns: { goalId: true },
    where: { id: { in: [...planIds] } },
    with: { goal: { columns: { userId: true } } },
  });

  // Every affected plan settles before a failure is thrown for the step to retry.
  const refreshed = await inWaves(plans, PLAN_REFRESHES_AT_ONCE, (plan) =>
    safeAsync(() => refreshGoalPath({ goalId: plan.goalId, keepsOpenUndo: true })),
  );

  const failure = refreshed.find((result) => result.error)?.error;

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
    db.transaction(async (tx) => {
      const lesson = await tx.query.lessons.findFirst({
        columns: { contentStatus: true, heldBackDrafts: true, ownerId: true, setAsideAt: true },
        where: { contentRunId: workflowRunId, id: lessonId },
      });

      if (!lesson) {
        return null;
      }

      const previous = parseHeldBackDrafts(lesson.heldBackDrafts);

      if (lesson.contentStatus !== "running") {
        const saved = previous.find((draft) => draft.runId === workflowRunId);

        return lesson.setAsideAt && saved
          ? { planIds: await readHeldPlanIds(tx, holdKey), setAside: true, tags: [] }
          : null;
      }

      const now = new Date();
      const draft = { heldBackAt: now.toISOString(), model, problems, runId: workflowRunId };
      const drafts = [...previous, draft];

      const setAside = drafts.length >= getLessonDraftLimit(lesson.ownerId);

      if (setAside) {
        await markReadingPlansChanged(tx, { lessonIds: [lessonId] });
      }

      const planIds = setAside ? await moveOnWithoutLesson(tx, lessonId, holdKey) : [];

      const { rowCount } = await tx
        .update(tables.lessons)
        .set({
          contentStatus: setAside ? "failed" : "pending",
          heldBackDrafts: drafts,
          setAsideAt: setAside ? now : null,
        })
        .where(
          matching.lessons({ contentRunId: workflowRunId, contentStatus: "running", id: lessonId }),
        );

      if (!rowCount) {
        throw new LessonClaimLostError();
      }

      return {
        planIds,
        setAside,
        tags: setAside ? await releaseUnplayedLessons(tx, lessonId) : [],
      };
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

  revalidateCourseContent([
    getLibraryLessonCacheTag(lessonId),
    ...heldBack.tags,
    ...userIds.map((userId) => getGoalsCacheTag(userId)),
  ]);

  return { setAside: heldBack.setAside };
}
