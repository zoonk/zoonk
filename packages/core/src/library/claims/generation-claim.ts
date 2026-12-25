import "server-only";
import { type GenerationStatus, type TransactionClient, db, matching, tables } from "@zoonk/db";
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
  claim: (client: TransactionClient, input: ClaimInput) => Promise<{ rowCount: number | null }>;
  finish: (
    input: ClaimInput & { status: "completed" | "failed" },
  ) => Promise<{ rowCount: number | null }>;
  read: (client: TransactionClient, id: string) => Promise<ClaimState | undefined>;
  reset?: (client: TransactionClient, id: string) => Promise<unknown>;
  tags: (id: string) => Promise<string[]> | string[];
};

const CLAIMABLE_STATUSES: GenerationStatus[] = ["pending", "failed"];

const CLAIM_TARGETS: Readonly<Record<LibraryGenerationTarget, ClaimTargetOps>> = {
  chapterOutline: {
    claim: (client, { id, workflowRunId }) =>
      client
        .update(tables.chapters)
        .set({ outlineRunId: workflowRunId, outlineStatus: "running" })
        .where(matching.chapters({ id, outlineStatus: { in: [...CLAIMABLE_STATUSES] } })),
    finish: ({ id, status, workflowRunId }) =>
      db
        .update(tables.chapters)
        .set({ outlineStatus: status })
        .where(matching.chapters({ id, outlineRunId: workflowRunId, outlineStatus: "running" })),
    read: async (client, id) => {
      const chapter = await client.query.chapters.findFirst({ where: { id } });
      return chapter && { runId: chapter.outlineRunId, status: chapter.outlineStatus };
    },
    tags: (id) => getChapterCacheTags(id),
  },
  courseOutline: {
    claim: (client, { id, workflowRunId }) =>
      client
        .update(tables.courses)
        .set({ outlineRunId: workflowRunId, outlineStatus: "running" })
        .where(
          matching.courses({
            OR: [
              { outlineStatus: { in: [...CLAIMABLE_STATUSES] } },
              { outlineStatus: { isNull: true } },
            ],
            id,
          }),
        ),
    finish: ({ id, status, workflowRunId }) =>
      db
        .update(tables.courses)
        .set({ outlineStatus: status })
        .where(matching.courses({ id, outlineRunId: workflowRunId, outlineStatus: "running" })),
    read: async (client, id) => {
      const course = await client.query.courses.findFirst({ where: { id } });
      return course && { runId: course.outlineRunId, status: course.outlineStatus };
    },
    tags: (id) => [getCourseCacheTag(id), getCourseCurriculumCacheTag(id)],
  },
  lessonContent: {
    afterClaim: (id) => db.transaction((tx) => retireUnaskedQuestions(tx, { lessonId: id })),
    claim: (client, { id, workflowRunId }) =>
      client
        .update(tables.lessons)
        .set({ contentRunId: workflowRunId, contentStatus: "running" })
        .where(matching.lessons({ contentStatus: { in: [...CLAIMABLE_STATUSES] }, id })),
    finish: ({ id, status, workflowRunId }) =>
      db
        .update(tables.lessons)
        .set({ contentStatus: status })
        .where(matching.lessons({ contentRunId: workflowRunId, contentStatus: "running", id })),
    read: async (client, id) => {
      const lesson = await client.query.lessons.findFirst({
        columns: { spec: false, summary: false },
        where: { id },
      });

      return lesson && { runId: lesson.contentRunId, status: lesson.contentStatus };
    },
    reset: (client, id) => startLessonVersion(client, id),
    tags: (id) => [getLibraryLessonCacheTag(id)],
  },
  lessonSpec: {
    claim: (client, { id, workflowRunId }) =>
      client
        .update(tables.lessons)
        .set({ specRunId: workflowRunId, specStatus: "running" })
        .where(matching.lessons({ id, specStatus: { in: [...CLAIMABLE_STATUSES] } })),
    finish: ({ id, status, workflowRunId }) =>
      db
        .update(tables.lessons)
        .set({ specStatus: status })
        .where(matching.lessons({ id, specRunId: workflowRunId, specStatus: "running" })),
    read: async (client, id) => {
      const lesson = await client.query.lessons.findFirst({
        columns: { spec: false, summary: false },
        where: { id },
      });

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
  client: TransactionClient,
  {
    id,
    ops,
    target,
    workflowRunId,
  }: ClaimInput & { ops: ClaimTargetOps; target: LibraryGenerationTarget },
): Promise<{ changed: boolean; result: LibraryClaimResult }> {
  const claim = await ops.claim(client, { id, workflowRunId });

  if (claim.rowCount) {
    await ops.reset?.(client, id);
    return { changed: true, result: "claimed" };
  }

  const state = await ops.read(client, id);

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
    ? await db.transaction((tx) => claimWith(tx, input))
    : await claimWith(db, input);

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
  const { rowCount } = await ops.finish({ id, status, workflowRunId });

  if (rowCount) {
    revalidateCourseContent(await ops.tags(id));
  }

  return Boolean(rowCount);
}
