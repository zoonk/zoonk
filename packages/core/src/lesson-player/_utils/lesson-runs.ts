import "server-only";
import {
  type Attempt,
  type Filter,
  type LearningEvent,
  type TransactionClient,
  db,
  jsonAt,
  sql,
} from "@zoonk/db";
import { getString } from "@zoonk/utils/json";
import { LESSON_PROGRESS_WINDOW_MS, stepsOfVersion } from "../../library/lessons/lesson-versions";
import { CAPSULE_LEDGER_KIND } from "../../milestones/award-milestones";
import { ANSWERED_IN_PLACE } from "../../mistakes/practice-answer";

export const LESSON_RUN_KINDS = ["lesson", "review"] as const satisfies LearningEvent["kind"][];

/** Capsule reviews name their lesson but don't complete a lesson run. */
export const NOT_A_CAPSULE = {
  OR: [{ lessonKind: { isNull: true } }, { lessonKind: { ne: CAPSULE_LEDGER_KIND } }],
} satisfies Filter<"learningEvents">;

/** A run keeps its lesson as a plain id, so the ledger row outlives the content. */
function getRunLessonId(run: Pick<LearningEvent, "contentIds">): string | null {
  return getString(run.contentIds, "lessonId");
}

export function getRunStudySessionId(run: Pick<LearningEvent, "contentIds">): string | null {
  return getString(run.contentIds, "studySessionId");
}

type OwnRun = {
  client?: TransactionClient;
  organizationId?: string;
  runId: string;
  userId: string;
};

/** Returns null for another learner's run or a run of another lesson. */
export async function findLessonRun({
  lessonId,
  ...own
}: OwnRun & { lessonId: string }): Promise<LearningEvent | null> {
  const run = await findOwnRun(own);
  return run && getRunLessonId(run) === lessonId ? run : null;
}

/** The run a screen of another lesson came back in, and the lesson it plays. */
export async function findOpenedRun(
  own: OwnRun,
): Promise<{ lessonId: string; run: LearningEvent } | null> {
  const run = await findOwnRun(own);
  const lessonId = run && getRunLessonId(run);
  return lessonId ? { lessonId, run } : null;
}

async function findOwnRun({ client = db, organizationId, runId, userId }: OwnRun) {
  const run = await client.query.learningEvents.findFirst({
    where: { id: runId, kind: { in: [...LESSON_RUN_KINDS] }, userId },
  });

  if (!run || !organizationId) {
    return run ?? null;
  }

  const goal =
    run.goalId &&
    (await client.query.goals.findFirst({
      columns: { id: true },
      where: { id: run.goalId, organizationId, userId },
    }));

  return goal ? run : null;
}

/**
 * On a company's site, only what was started with that company counts: the goals whose runs do.
 * Undefined everywhere else, where every run does.
 */
export async function findCountedGoals(
  client: TransactionClient,
  { organizationId, userId }: RunsOf,
): Promise<string[] | undefined> {
  if (!organizationId) {
    return undefined;
  }

  const goals = await client.query.goals.findMany({
    columns: { id: true },
    where: { organizationId, userId },
  });

  return goals.map((goal) => goal.id);
}

/** Whose runs, and on a company's site which company's. */
export type RunsOf = { organizationId?: string | null; userId: string };

/** Locks against completion; returns false once finished so late grades cannot record an answer. */
export async function lockOpenRun(transaction: TransactionClient, runId: string): Promise<boolean> {
  const { rows } = await transaction.execute<{ id: string }>(sql`
    SELECT "id" FROM "learning_events"
    WHERE "id" = ${runId}::uuid AND "ended_at" IS NULL
    FOR SHARE
  `);

  return rows.length > 0;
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
  const later = await transaction.query.attempts.findFirst({
    columns: { id: true },
    where: {
      ...ANSWERED_IN_PLACE,
      answeredAt: { gt: since },
      stepId,
      userId,
      ...(attemptId && { id: { ne: attemptId } }),
    },
  });

  return Boolean(later);
}

/** Internal: `userId` comes from the session. */
export async function hasFinishedLesson(input: RunsOf & { lessonId: string }): Promise<boolean> {
  return (await findLastLessonFinish(input)) !== null;
}

/** Internal: `userId` comes from the session. Which of the lessons the learner ever finished, by any route; one indexed lookup per lesson, however often it was replayed. */
export async function listFinishedLessonIds({
  client = db,
  lessonIds,
  organizationId,
  userId,
}: RunsOf & { client?: TransactionClient; lessonIds: readonly string[] }): Promise<Set<string>> {
  if (lessonIds.length === 0) {
    return new Set();
  }

  const goalIds = await findCountedGoals(client, { organizationId, userId });
  const counted = goalIds ? sql`AND run.goal_id = ANY(${sql.param(goalIds)}::uuid[])` : sql``;

  const { rows } = await client.execute<{ lessonId: string }>(sql`
    SELECT lesson.id AS "lessonId" FROM unnest(${sql.param([...lessonIds])}::text[]) AS lesson(id)
    WHERE EXISTS (
      SELECT 1 FROM learning_events run
      WHERE run.user_id = ${userId}::uuid
        AND run.content_ids @> jsonb_build_object('lessonId', lesson.id)
        AND run.kind::text = ANY(${sql.param([...LESSON_RUN_KINDS])}::text[])
        AND run.ended_at IS NOT NULL
        ${counted}
        AND (run.lesson_kind IS NULL OR run.lesson_kind <> ${CAPSULE_LEDGER_KIND})
    )
  `);

  return new Set(rows.map((row) => row.lessonId));
}

/** The learner's latest unfinished run of a lesson, however long ago it started. */
export async function findOpenLessonRun({ lessonId, ...learner }: RunsOf & { lessonId: string }) {
  const goalIds = await findCountedGoals(db, learner);

  const run = await db.query.learningEvents.findFirst({
    columns: { startedAt: true },
    orderBy: { startedAt: "desc" },
    where: {
      ...lessonRunsWhere({ goalIds, lessonId, userId: learner.userId }),
      endedAt: { isNull: true },
    },
  });

  return run ?? null;
}

type ProgressRun = Pick<LearningEvent, "contentIds" | "id" | "place" | "startedAt">;

export function lessonRunsWhere({
  goalIds,
  lessonId,
  userId,
}: {
  goalIds?: readonly string[];
  lessonId: string;
  userId: string;
}) {
  return {
    ...(goalIds && { goalId: { in: [...goalIds] } }),
    RAW: (row) => jsonAt(row.contentIds, ["lessonId"]).eq(lessonId),
    kind: { in: [...LESSON_RUN_KINDS] },
    userId,
  } satisfies Filter<"learningEvents">;
}

/** When the learner last finished the lesson, or null if they never have. */
export async function findLastLessonFinish({
  before,
  client = db,
  lessonId,
  ...learner
}: RunsOf & { before?: Date; client?: TransactionClient; lessonId: string }): Promise<Date | null> {
  const goalIds = await findCountedGoals(client, learner);

  const finished = await client.query.learningEvents.findFirst({
    columns: { endedAt: true },
    orderBy: { endedAt: "desc" },
    where: {
      ...lessonRunsWhere({ goalIds, lessonId, userId: learner.userId }),
      ...NOT_A_CAPSULE,
      endedAt: { isNotNull: true, ...(before && { lte: before }) },
    },
  });

  return finished?.endedAt ?? null;
}

function progressStart(finished: Date | null, until: Date) {
  const windowStart = new Date(until.getTime() - LESSON_PROGRESS_WINDOW_MS);
  return finished && finished > windowStart ? finished : windowStart;
}

type LessonWindow = RunsOf & { lessonId: string; until: Date };

/** The device can still owe a check for an open guest run after its progress expired. */
export async function loadVisitRuns({
  finishedAt,
  lessonId,
  until,
  ...learner
}: LessonWindow & { finishedAt: Date | null }) {
  const goalIds = await findCountedGoals(db, learner);
  const after = progressStart(finishedAt, until);

  const runs = await db.query.learningEvents.findMany({
    columns: { contentIds: true, goalId: true, id: true, place: true, startedAt: true },
    orderBy: { startedAt: "asc" },
    where: {
      ...lessonRunsWhere({ goalIds, lessonId, userId: learner.userId }),
      AND: [NOT_A_CAPSULE],
      OR: [
        { startedAt: { gte: after } },
        { RAW: (row) => jsonAt(row.contentIds, ["guestId"]).isNotNull() },
      ],
      endedAt: { isNull: true },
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
  client = db,
  lessonId,
  until,
  ...learner
}: LessonWindow & { client?: TransactionClient }): Promise<ProgressRun[]> {
  const [finished, goalIds] = await Promise.all([
    findLastLessonFinish({ ...learner, client, lessonId }),
    findCountedGoals(client, learner),
  ]);

  const after = progressStart(finished, until);

  return client.query.learningEvents.findMany({
    columns: { contentIds: true, id: true, place: true, startedAt: true },
    orderBy: { startedAt: "asc" },
    where: {
      ...lessonRunsWhere({ goalIds, lessonId, userId: learner.userId }),
      ...NOT_A_CAPSULE,
      endedAt: { isNull: true },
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

/** Answers to the screens the learner opened, oldest first. */
export async function loadProgressAnswers({
  lessonId,
  since,
  userId,
  version,
}: {
  lessonId: string;
  since: Date;
  userId: string;
  version: number | null;
}): Promise<(ProgressAttempt & Pick<Attempt, "id">)[]> {
  const rows = await db.query.attempts.findMany({
    columns: {
      answer: true,
      answeredAt: true,
      id: true,
      isCorrect: true,
      score: true,
      stepId: true,
    },
    orderBy: { answeredAt: "asc" },
    where: {
      ...ANSWERED_IN_PLACE,
      answeredAt: { gte: since },
      step: { lessonId, ...stepsOfVersion(version) },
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
  { lessonId, runId, ...learner }: RunsOf & { lessonId: string; runId: string },
): Promise<boolean> {
  const goalIds = await findCountedGoals(tx, learner);

  const earlier = await tx.query.learningEvents.findFirst({
    columns: { id: true },
    where: {
      ...lessonRunsWhere({ goalIds, lessonId, userId: learner.userId }),
      ...NOT_A_CAPSULE,
      endedAt: { isNotNull: true },
      id: { ne: runId },
    },
  });

  return Boolean(earlier);
}
