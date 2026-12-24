import "server-only";
import { type Lesson, type TransactionClient, and, countRows, prisma } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getLibraryLessonCacheTag } from "../../cache/tags";
import { releaseUnplayedLessons } from "../../entitlements/_utils/release-unplayed-lessons";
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
  client: TransactionClient = prisma,
): Promise<Map<string, LessonGenerationState>> {
  if (lessonIds.length === 0) {
    return new Map();
  }

  const lessons = await client.orm.public.Lesson.where((row) => row.id.in([...lessonIds]))
    .select("contentRunId", "contentStatus", "heldBackDrafts", "id", "setAsideAt")
    .all();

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
  client: TransactionClient = prisma,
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
  const saved = await countRows(
    prisma.orm.public.Lesson.where((row) =>
      and(
        row.contentRunId.eq(workflowRunId),
        row.contentStatus.in(["running", "completed"]),
        row.id.eq(lessonId),
        row.steps.some(CURRENT_STEPS),
      ),
    ),
  );

  return saved > 0;
}

/** The run that holds the lesson's plan claim, so a claim whose run has died can be released. */
export async function readLessonSpecRunId(lessonId: string): Promise<string | null> {
  const lesson = await prisma.orm.public.Lesson.where({ id: lessonId }).select("specRunId").first();

  return lesson?.specRunId ?? null;
}

export async function isLessonSpecSavedByRun({
  lessonId,
  workflowRunId,
}: {
  lessonId: string;
  workflowRunId: string;
}): Promise<boolean> {
  const saved = await countRows(
    prisma.orm.public.Lesson.where({
      id: lessonId,
      specRunId: workflowRunId,
      specStatus: "completed",
    }),
  );

  return saved > 0;
}

/** Internal workflow bridge: true once the run's lesson is ready, also when it already was. */
export async function completeLessonContent({
  lessonId,
  workflowRunId,
}: {
  lessonId: string;
  workflowRunId: string;
}): Promise<boolean> {
  const count = await prisma.orm.public.Lesson.where({
    contentRunId: workflowRunId,
    contentStatus: "running",
    id: lessonId,
  }).updateAndCount({ contentStatus: "completed" });

  if (count > 0) {
    revalidateCourseContent([getLibraryLessonCacheTag(lessonId)]);
    return true;
  }

  const lesson = await prisma.orm.public.Lesson.where({ id: lessonId })
    .select("contentRunId", "contentStatus")
    .first();

  return lesson?.contentStatus === "completed" && lesson.contentRunId === workflowRunId;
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
  const { released, tags: usageTags } = await prisma.transaction(async (tx) => {
    const [content, spec] = await Promise.all([
      tx.orm.public.Lesson.where({ contentRunId: staleRunId, id: lessonId })
        .where((lesson) => lesson.contentStatus.in(["pending", "running"]))
        .updateAndCount({ contentStatus: "failed", ...(setAside && { setAsideAt: new Date() }) }),
      tx.orm.public.Lesson.where({
        id: lessonId,
        specRunId: staleRunId,
        specStatus: "running",
      }).updateAndCount({ specStatus: "failed" }),
    ]);

    const tags = content > 0 && setAside ? await releaseUnplayedLessons(tx, lessonId) : [];
    return { released: content + spec > 0, tags };
  });

  if (released) {
    revalidateCourseContent([getLibraryLessonCacheTag(lessonId), ...usageTags]);
  }

  return released;
}
