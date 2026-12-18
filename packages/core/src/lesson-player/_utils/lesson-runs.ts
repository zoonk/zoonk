import "server-only";
import {
  AnyNull,
  type Attempt,
  DbNull,
  type LearningEvent,
  type TransactionClient,
  prisma,
} from "@zoonk/db";
import { MS_PER_WEEK } from "@zoonk/utils/date";
import { getString } from "@zoonk/utils/json";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { CAPSULE_LEDGER_KIND } from "../../milestones/award-milestones";
import { NOT_MISTAKE_PRACTICE } from "../../mistakes/practice-answer";

/** Runs older than the counted lesson-time limit must restart rather than resume. */
const RUN_RESUME_WINDOW_MS = 1_800_000;

const LESSON_RUN_KINDS = ["lesson", "review"] as const satisfies LearningEvent["kind"][];

/** Capsule reviews name their lesson but don't complete a lesson run. */
export const NOT_A_CAPSULE = {
  OR: [{ lessonKind: null }, { lessonKind: { not: CAPSULE_LEDGER_KIND } }],
};

/** A run keeps its lesson as a plain id, so the ledger row outlives the content. */
function getRunLessonId(run: Pick<LearningEvent, "contentIds">): string | null {
  return getString(run.contentIds, "lessonId");
}

export function getRunStudySessionId(run: Pick<LearningEvent, "contentIds">): string | null {
  return getString(run.contentIds, "studySessionId");
}

/** Returns null for another learner's run or a run of another lesson. */
export async function findLessonRun({
  lessonId,
  runId,
  userId,
}: {
  lessonId: string;
  runId: string;
  userId: string;
}): Promise<LearningEvent | null> {
  const run = await prisma.learningEvent.findFirst({
    where: { id: runId, kind: { in: [...LESSON_RUN_KINDS] }, userId },
  });

  return run && getRunLessonId(run) === lessonId ? run : null;
}

/** Locks against completion; returns false once finished so late grades cannot record an answer. */
export async function lockOpenRun(transaction: TransactionClient, runId: string): Promise<boolean> {
  const open = await transaction.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "learning_events"
    WHERE "id" = ${runId}::uuid AND "ended_at" IS NULL
    FOR SHARE
  `;

  return open.length > 0;
}

/** Uses arrival order, not grading completion order; excludes a retry with the same attemptId. */
export async function hasAnswerSince(
  transaction: TransactionClient,
  {
    attemptId,
    since,
    stepId,
    userId,
  }: { attemptId?: string; since: Date; stepId: string; userId: string },
): Promise<boolean> {
  const later = await transaction.attempt.findFirst({
    select: { id: true },
    where: {
      ...NOT_MISTAKE_PRACTICE,
      answeredAt: { gt: since },
      stepId,
      userId,
      ...(attemptId && { id: { not: attemptId } }),
    },
  });

  return later !== null;
}

/** Internal: `userId` comes from the session. */
export async function hasFinishedLesson({
  lessonId,
  userId,
}: {
  lessonId: string;
  userId: string;
}): Promise<boolean> {
  const run = await prisma.learningEvent.findFirst({
    select: { id: true },
    where: {
      ...NOT_A_CAPSULE,
      contentIds: { equals: lessonId, path: ["lessonId"] },
      endedAt: { not: null },
      kind: { in: [...LESSON_RUN_KINDS] },
      userId,
    },
  });

  return run !== null;
}

/** Internal: `userId` comes from the session. Which of the lessons the learner ever finished, by any route; one indexed lookup per lesson, however often it was replayed. */
export async function listFinishedLessonIds({
  client = prisma,
  lessonIds,
  userId,
}: {
  client?: TransactionClient;
  lessonIds: readonly string[];
  userId: string;
}): Promise<Set<string>> {
  if (lessonIds.length === 0) {
    return new Set();
  }

  const rows = await client.$queryRaw<{ lessonId: string }[]>`
    SELECT lesson.id AS "lessonId" FROM unnest(${[...lessonIds]}::text[]) AS lesson(id)
    WHERE EXISTS (
      SELECT 1 FROM learning_events run
      WHERE run.user_id = ${userId}::uuid
        AND run.content_ids @> jsonb_build_object('lessonId', lesson.id)
        AND run.kind::text = ANY(${[...LESSON_RUN_KINDS]}::text[])
        AND run.ended_at IS NOT NULL
        AND (run.lesson_kind IS NULL OR run.lesson_kind <> ${CAPSULE_LEDGER_KIND})
    )
  `;

  return new Set(rows.map((row) => row.lessonId));
}

/** The learner's latest unfinished run of a lesson, however long ago it started. */
export function findOpenLessonRun({ lessonId, userId }: { lessonId: string; userId: string }) {
  return prisma.learningEvent.findFirst({
    orderBy: { startedAt: "desc" },
    select: { startedAt: true },
    where: {
      contentIds: { equals: lessonId, path: ["lessonId"] },
      endedAt: null,
      kind: { in: [...LESSON_RUN_KINDS] },
      userId,
    },
  });
}

function resumableSince(now: Date): Date {
  return new Date(now.getTime() - RUN_RESUME_WINDOW_MS);
}

export function findResumableRun(
  tx: TransactionClient,
  {
    askedRedoBlockId,
    lessonId,
    now,
    userId,
  }: { askedRedoBlockId: string | null; lessonId: string; now: Date; userId: string },
) {
  return tx.learningEvent.findFirst({
    orderBy: { startedAt: "desc" },
    where: {
      AND: [
        { contentIds: { equals: lessonId, path: ["lessonId"] } },
        { contentIds: { equals: askedRedoBlockId ?? DbNull, path: ["askedRedoBlockId"] } },
      ],
      endedAt: null,
      kind: { in: [...LESSON_RUN_KINDS] },
      startedAt: { gte: resumableSince(now) },
      userId,
    },
  });
}

/** Progress survives a weekend, but a lesson left longer than a week starts over. */
const PROGRESS_WINDOW_MS = MS_PER_WEEK;

type ProgressRun = Pick<LearningEvent, "contentIds" | "id" | "place" | "startedAt">;

export function lessonRunsWhere({ lessonId, userId }: { lessonId: string; userId: string }) {
  return {
    contentIds: { equals: lessonId, path: ["lessonId"] },
    kind: { in: [...LESSON_RUN_KINDS] },
    userId,
  };
}

/** When the learner last finished the lesson, or null if they never have. */
export async function findLastLessonFinish({
  client = prisma,
  lessonId,
  userId,
}: {
  client?: TransactionClient;
  lessonId: string;
  userId: string;
}): Promise<Date | null> {
  const finished = await client.learningEvent.findFirst({
    orderBy: { endedAt: "desc" },
    select: { endedAt: true },
    where: { ...lessonRunsWhere({ lessonId, userId }), ...NOT_A_CAPSULE, endedAt: { not: null } },
  });

  return finished?.endedAt ?? null;
}

function progressStart(finished: Date | null, until: Date) {
  const windowStart = new Date(until.getTime() - PROGRESS_WINDOW_MS);
  return finished && finished > windowStart ? finished : windowStart;
}

type LessonWindow = { lessonId: string; until: Date; userId: string };

/** The device can still owe a check for an open guest run after its progress expired. */
export async function loadVisitRuns({
  finishedAt,
  lessonId,
  until,
  userId,
}: LessonWindow & { finishedAt: Date | null }) {
  const after = progressStart(finishedAt, until);

  const runs = await prisma.learningEvent.findMany({
    orderBy: { startedAt: "asc" },
    select: { contentIds: true, id: true, place: true, startedAt: true },
    where: {
      ...lessonRunsWhere({ lessonId, userId }),
      AND: [NOT_A_CAPSULE],
      OR: [{ startedAt: { gte: after } }, { contentIds: { not: AnyNull, path: ["guestId"] } }],
      endedAt: null,
      startedAt: { lte: until },
    },
  });

  const guestRuns = runs.flatMap(({ contentIds, id }) => {
    const guestId = getString(contentIds, "guestId");
    return guestId ? [{ guestId, runId: id }] : [];
  });

  return { guestRuns, runs: runs.filter((run) => run.startedAt >= after) };
}

/** Oldest first, bounded by until and the last completion, at most one week back. */
export async function loadProgressRuns({
  client = prisma,
  lessonId,
  until,
  userId,
}: LessonWindow & { client?: TransactionClient }): Promise<ProgressRun[]> {
  const finished = await findLastLessonFinish({ client, lessonId, userId });
  const after = progressStart(finished, until);

  return client.learningEvent.findMany({
    orderBy: { startedAt: "asc" },
    select: { contentIds: true, id: true, place: true, startedAt: true },
    where: {
      ...lessonRunsWhere({ lessonId, userId }),
      ...NOT_A_CAPSULE,
      endedAt: null,
      startedAt: { gte: after, lte: until },
    },
  });
}

/** Where the lesson's progress starts: its oldest unfinished sitting this week, else until. */
export async function loadProgressSince(
  input: Parameters<typeof loadProgressRuns>[0],
): Promise<Date> {
  const [first] = await loadProgressRuns(input);
  return first?.startedAt ?? input.until;
}

export type ProgressAttempt = Pick<Attempt, "answer" | "answeredAt" | "isCorrect" | "score"> & {
  stepId: string;
};

/** Oldest first; rewritten screens exclude answers to their replaced versions. */
export async function loadProgressAnswers({
  lessonId,
  since,
  userId,
  version = null,
}: {
  lessonId: string;
  since: Date;
  userId: string;
  version?: number | null;
}): Promise<(ProgressAttempt & Pick<Attempt, "id">)[]> {
  const rows = await prisma.attempt.findMany({
    orderBy: { answeredAt: "asc" },
    select: {
      answer: true,
      answeredAt: true,
      id: true,
      isCorrect: true,
      score: true,
      stepId: true,
    },
    where: {
      ...NOT_MISTAKE_PRACTICE,
      answeredAt: { gte: since },
      step: { lessonId, ...(version === null ? CURRENT_STEPS : { version }) },
      userId,
    },
  });

  return rows.flatMap(({ stepId, ...row }) => (stepId ? [{ ...row, stepId }] : []));
}

export function toSittings(runs: readonly ProgressRun[]) {
  return runs.map((run) => ({
    startedAt: run.startedAt,
    studySessionId: getRunStudySessionId(run),
  }));
}

export async function hasFinishedLessonBefore(
  tx: TransactionClient,
  { lessonId, runId, userId }: { lessonId: string; runId: string; userId: string },
): Promise<boolean> {
  const earlier = await tx.learningEvent.findFirst({
    select: { id: true },
    where: {
      ...NOT_A_CAPSULE,
      contentIds: { equals: lessonId, path: ["lessonId"] },
      endedAt: { not: null },
      id: { not: runId },
      kind: { in: [...LESSON_RUN_KINDS] },
      userId,
    },
  });

  return earlier !== null;
}
