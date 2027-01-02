import "server-only";
import { type Lesson, type TransactionClient, db, matching, tables } from "@zoonk/db";
import { inTurn } from "../../_utils/in-turn";
import { settleHoldInWrite } from "../../brands/billing/charges";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getLibraryLessonCacheTag } from "../../cache/tags";
import { listAskedLessonHolds } from "../../entitlements/_utils/admit-cover";
import { endLessonWriting } from "../../entitlements/_utils/release-unplayed-lessons";
import { goOnWithout } from "../../teams/lessons/go-on-without";
import { CURRENT_STEPS } from "../lessons/lesson-versions";
import { parseHeldBackDrafts } from "./held-back-drafts";

export type LessonGenerationState =
  | { status: "ready" }
  | { runId: string; status: "generating" }
  | { status: "notStarted" }
  | { heldBackDrafts: number; setAside: boolean; status: "failed" };

type StateRow = Pick<Lesson, "contentRunId" | "contentStatus" | "heldBackDrafts" | "setAsideAt">;

function toLessonGenerationState(lesson: StateRow): LessonGenerationState {
  if (lesson.contentStatus === "completed") {
    return { status: "ready" };
  }

  if (lesson.setAsideAt !== null || lesson.contentStatus === "failed") {
    return {
      heldBackDrafts: parseHeldBackDrafts(lesson.heldBackDrafts).length,
      setAside: lesson.setAsideAt !== null,
      status: "failed",
    };
  }

  if (lesson.contentStatus === "running" && lesson.contentRunId) {
    return { runId: lesson.contentRunId, status: "generating" };
  }

  return { status: "notStarted" };
}

export async function getLessonGenerationStates(
  lessonIds: readonly string[],
  client: TransactionClient = db,
): Promise<Map<string, LessonGenerationState>> {
  if (lessonIds.length === 0) {
    return new Map();
  }

  const lessons = await client.query.lessons.findMany({
    columns: {
      contentRunId: true,
      contentStatus: true,
      heldBackDrafts: true,
      id: true,
      setAsideAt: true,
    },
    where: { id: { in: [...lessonIds] } },
  });

  return new Map(lessons.map((lesson) => [lesson.id, toLessonGenerationState(lesson)]));
}

export function canRedraftLesson(state: LessonGenerationState | null | undefined): boolean {
  return (
    state?.status === "notStarted" ||
    (state?.status === "failed" && state.heldBackDrafts > 0 && !state.setAside)
  );
}

export async function getLessonGenerationState(
  lessonId: string,
  client: TransactionClient = db,
): Promise<LessonGenerationState | null> {
  const states = await getLessonGenerationStates([lessonId], client);
  return states.get(lessonId) ?? null;
}

/**
 * Claiming the lesson retires its screens, so screens current under this run's claim are the ones
 * it saved, whether or not it has reported the lesson ready yet.
 */
export async function isLessonSavedByRun({
  lessonId,
  workflowRunId,
}: {
  lessonId: string;
  workflowRunId: string;
}): Promise<boolean> {
  const saved = await db.$count(
    tables.lessons,
    matching.lessons({
      contentRunId: workflowRunId,
      contentStatus: { in: ["running", "completed"] },
      id: lessonId,
      steps: CURRENT_STEPS,
    }),
  );

  return saved > 0;
}

/** The run that holds the lesson's plan claim, so a claim whose run has died can be released. */
export async function readLessonSpecRunId(lessonId: string): Promise<string | null> {
  const lesson = await db.query.lessons.findFirst({
    columns: { specRunId: true },
    where: { id: lessonId },
  });

  return lesson?.specRunId ?? null;
}

export async function isLessonSpecSavedByRun({
  lessonId,
  workflowRunId,
}: {
  lessonId: string;
  workflowRunId: string;
}): Promise<boolean> {
  const saved = await db.$count(
    tables.lessons,
    matching.lessons({ id: lessonId, specRunId: workflowRunId, specStatus: "completed" }),
  );

  return saved > 0;
}

/** Internal workflow bridge: true once the run's lesson is ready, also when it already was. */
export async function completeLessonContent({
  holdId,
  lessonId,
  workflowRunId,
}: {
  /** What its calls are on, when a company pays for it. */
  holdId?: string;
  lessonId: string;
  workflowRunId: string;
}): Promise<boolean> {
  const isWritten = await db.transaction(async (tx) => {
    const { rowCount } = await tx
      .update(tables.lessons)
      .set({ contentStatus: "completed" })
      .where(
        matching.lessons({ contentRunId: workflowRunId, contentStatus: "running", id: lessonId }),
      );

    if (rowCount) {
      await giveBackAskedHolds(tx, { lessonId, ownId: holdId });
    }

    return Boolean(rowCount);
  });

  if (isWritten) {
    revalidateCourseContent([getLibraryLessonCacheTag(lessonId)]);
    return true;
  }

  const lesson = await db.query.lessons.findFirst({
    columns: { contentRunId: true, contentStatus: true },
    where: { id: lessonId },
  });

  return lesson?.contentStatus === "completed" && lesson.contentRunId === workflowRunId;
}

/**
 * What was set aside for a lesson ends with its writing, or nobody could use that money until tomorrow. `ownId` is
 * the hold a run that wrote it settles by itself, once whatever it started has ended too.
 */
async function giveBackAskedHolds(
  tx: TransactionClient,
  { lessonId, ownId }: { lessonId: string; ownId?: string },
): Promise<void> {
  const holds = await listAskedLessonHolds(tx, lessonId);

  await inTurn(
    holds.filter(({ id }) => id !== ownId),
    ({ id }) => settleHoldInWrite(tx, id),
  );
}

export async function releaseStaleLessonClaims({
  lessonId,
  setAside = false,
  staleRunId,
}: {
  lessonId: string;
  setAside?: boolean;
  staleRunId: string;
}): Promise<boolean> {
  const { released, tags: usageTags } = await db.transaction(async (tx) => {
    const [content, spec] = await Promise.all([
      tx
        .update(tables.lessons)
        .set({ contentStatus: "failed", ...(setAside && { setAsideAt: new Date() }) })
        .where(
          matching.lessons({
            contentRunId: staleRunId,
            contentStatus: { in: ["pending", "running"] },
            id: lessonId,
          }),
        ),
      tx
        .update(tables.lessons)
        .set({ specStatus: "failed" })
        .where(matching.lessons({ id: lessonId, specRunId: staleRunId, specStatus: "running" })),
    ]);

    if (content.rowCount && setAside) {
      await goOnWithout(tx, lessonId);
    }

    const tags = content.rowCount ? await endLessonWriting(tx, lessonId) : [];

    if (content.rowCount) {
      await giveBackAskedHolds(tx, { lessonId });
    }

    return { released: Boolean(content.rowCount || spec.rowCount), tags };
  });

  if (released) {
    revalidateCourseContent([getLibraryLessonCacheTag(lessonId), ...usageTags]);
  }

  return released;
}
