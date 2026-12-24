import "server-only";
import { type GenerationStatus, type TransactionClient, and, or, prisma } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import {
  getCourseCacheTag,
  getCourseCurriculumCacheTag,
  getLibraryLessonCacheTag,
} from "../../cache/tags";
import { getChapterCacheTags } from "../chapters/chapter-cache-tags";
import { retireUnaskedQuestions, startLessonVersion } from "../lessons/lesson-versions";

export type LibraryGenerationTarget =
  | "chapterOutline"
  | "courseOutline"
  | "lessonContent"
  | "lessonSpec";

export type LibraryClaimResult = "claimed" | "completed" | "running";

type ClaimInput = { id: string; workflowRunId: string };
type ClaimState = { runId: string | null; status: GenerationStatus | null };

type ClaimTargetOps = {
  /** Runs each time the run holds the claim, so a retried step repeats it. */
  afterClaim?: (id: string) => Promise<unknown>;
  /** How many rows it claimed: none when another run holds the claim. */
  claim: (db: TransactionClient, input: ClaimInput) => Promise<number>;
  finish: (input: ClaimInput & { status: "completed" | "failed" }) => Promise<number>;
  read: (db: TransactionClient, id: string) => Promise<ClaimState | null>;
  reset?: (db: TransactionClient, id: string) => Promise<unknown>;
  tags: (id: string) => Promise<string[]> | string[];
};

const CLAIMABLE_STATUSES: GenerationStatus[] = ["pending", "failed"];

const CLAIM_TARGETS: Readonly<Record<LibraryGenerationTarget, ClaimTargetOps>> = {
  chapterOutline: {
    claim: (db, { id, workflowRunId }) =>
      db.orm.public.Chapter.where((row) =>
        and(row.id.eq(id), row.outlineStatus.in(CLAIMABLE_STATUSES)),
      ).updateAndCount({ outlineRunId: workflowRunId, outlineStatus: "running" }),
    finish: ({ id, status, workflowRunId }) =>
      prisma.orm.public.Chapter.where({
        id,
        outlineRunId: workflowRunId,
        outlineStatus: "running",
      }).updateAndCount({ outlineStatus: status }),
    read: async (db, id) => {
      const chapter = await db.orm.public.Chapter.where({ id })
        .select("outlineRunId", "outlineStatus")
        .first();

      return chapter && { runId: chapter.outlineRunId, status: chapter.outlineStatus };
    },
    tags: (id) => getChapterCacheTags(id),
  },
  courseOutline: {
    claim: (db, { id, workflowRunId }) =>
      db.orm.public.Course.where((row) =>
        and(
          row.id.eq(id),
          or(row.outlineStatus.in(CLAIMABLE_STATUSES), row.outlineStatus.isNull()),
        ),
      ).updateAndCount({ outlineRunId: workflowRunId, outlineStatus: "running" }),
    finish: ({ id, status, workflowRunId }) =>
      prisma.orm.public.Course.where({
        id,
        outlineRunId: workflowRunId,
        outlineStatus: "running",
      }).updateAndCount({ outlineStatus: status }),
    read: async (db, id) => {
      const course = await db.orm.public.Course.where({ id })
        .select("outlineRunId", "outlineStatus")
        .first();

      return course && { runId: course.outlineRunId, status: course.outlineStatus };
    },
    tags: (id) => [getCourseCacheTag(id), getCourseCurriculumCacheTag(id)],
  },
  lessonContent: {
    afterClaim: (id) =>
      prisma.transaction((tx) => retireUnaskedQuestions(tx, (step) => step.lessonId.eq(id))),
    claim: (db, { id, workflowRunId }) =>
      db.orm.public.Lesson.where((row) =>
        and(row.id.eq(id), row.contentStatus.in(CLAIMABLE_STATUSES)),
      ).updateAndCount({ contentRunId: workflowRunId, contentStatus: "running" }),
    finish: ({ id, status, workflowRunId }) =>
      prisma.orm.public.Lesson.where({
        contentRunId: workflowRunId,
        contentStatus: "running",
        id,
      }).updateAndCount({ contentStatus: status }),
    read: async (db, id) => {
      const lesson = await db.orm.public.Lesson.where({ id })
        .select("contentRunId", "contentStatus", "specRunId", "specStatus")
        .first();

      return lesson && { runId: lesson.contentRunId, status: lesson.contentStatus };
    },
    reset: (db, id) => startLessonVersion(db, id),
    tags: (id) => [getLibraryLessonCacheTag(id)],
  },
  lessonSpec: {
    claim: (db, { id, workflowRunId }) =>
      db.orm.public.Lesson.where((row) =>
        and(row.id.eq(id), row.specStatus.in(CLAIMABLE_STATUSES)),
      ).updateAndCount({ specRunId: workflowRunId, specStatus: "running" }),
    finish: ({ id, status, workflowRunId }) =>
      prisma.orm.public.Lesson.where({
        id,
        specRunId: workflowRunId,
        specStatus: "running",
      }).updateAndCount({ specStatus: status }),
    read: async (db, id) => {
      const lesson = await db.orm.public.Lesson.where({ id })
        .select("contentRunId", "contentStatus", "specRunId", "specStatus")
        .first();

      return lesson && { runId: lesson.specRunId, status: lesson.specStatus };
    },
    tags: (id) => [getLibraryLessonCacheTag(id)],
  },
};

function toClaimResult({
  state,
  workflowRunId,
}: {
  state: ClaimState;
  workflowRunId: string;
}): LibraryClaimResult {
  if (state.status === "completed") {
    return "completed";
  }

  if (state.status === "running" && state.runId === workflowRunId) {
    return "claimed";
  }

  return "running";
}

async function claimWith(
  db: TransactionClient,
  {
    id,
    ops,
    target,
    workflowRunId,
  }: ClaimInput & { ops: ClaimTargetOps; target: LibraryGenerationTarget },
): Promise<{ changed: boolean; result: LibraryClaimResult }> {
  const claimed = await ops.claim(db, { id, workflowRunId });

  if (claimed > 0) {
    await ops.reset?.(db, id);
    return { changed: true, result: "claimed" };
  }

  const state = await ops.read(db, id);

  if (!state) {
    throw new Error(`Cannot claim ${target} for missing row ${id}.`);
  }

  return { changed: false, result: toClaimResult({ state, workflowRunId }) };
}

/** Claim a phase before starting AI work; only `claimed` grants ownership of generation. */
export async function claimLibraryGeneration({
  id,
  target,
  workflowRunId,
}: ClaimInput & { target: LibraryGenerationTarget }): Promise<LibraryClaimResult> {
  const ops = CLAIM_TARGETS[target];
  const input = { id, ops, target, workflowRunId };

  const { changed, result } = ops.reset
    ? await prisma.transaction((tx) => claimWith(tx, input))
    : await claimWith(prisma, input);

  if (result === "claimed") {
    await ops.afterClaim?.(id);
  }

  if (changed) {
    revalidateCourseContent(await ops.tags(id));
  }

  return result;
}

/** Returns false if another run replaced the claim; callers must not treat that as completion. */
export async function finishLibraryGeneration({
  id,
  status,
  target,
  workflowRunId,
}: ClaimInput & {
  status: "completed" | "failed";
  target: LibraryGenerationTarget;
}): Promise<boolean> {
  const ops = CLAIM_TARGETS[target];
  const count = await ops.finish({ id, status, workflowRunId });

  if (count > 0) {
    revalidateCourseContent(await ops.tags(id));
  }

  return count > 0;
}
