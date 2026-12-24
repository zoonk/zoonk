import "server-only";
import {
  type Attempt,
  type Filter,
  type LearningEvent,
  type TransactionClient,
  and,
  jsonAt,
  or,
  prisma,
  queryRows,
  sql,
} from "@zoonk/db";
import { getString } from "@zoonk/utils/json";
import { LESSON_PROGRESS_WINDOW_MS, stepsOfVersion } from "../../library/lessons/lesson-versions";
import { CAPSULE_LEDGER_KIND } from "../../milestones/award-milestones";
import { NOT_MISTAKE_PRACTICE } from "../../mistakes/practice-answer";

const LESSON_RUN_KINDS = ["lesson", "review"] as const satisfies LearningEvent["kind"][];

/** Capsule reviews name their lesson but don't complete a lesson run. */
export const NOT_A_CAPSULE: Filter<"LearningEvent"> = (run) =>
  or(run.lessonKind.isNull(), run.lessonKind.neq(CAPSULE_LEDGER_KIND));

/** A run keeps its lesson as a plain id, so the ledger row outlives the content. */
function getRunLessonId(run: Pick<LearningEvent, "contentIds">): string | null {
  return getString(run.contentIds, "lessonId");
}

export function getRunStudySessionId(run: Pick<LearningEvent, "contentIds">): string | null {
  return getString(run.contentIds, "studySessionId");
}

/** Returns null for another learner's run or a run of another lesson. */
export async function findLessonRun({
  client = prisma,
  organizationId,
  lessonId,
  runId,
  userId,
}: {
  lessonId: string;
  runId: string;
  organizationId?: string;
  userId: string;
  client?: TransactionClient;
}): Promise<LearningEvent | null> {
  const run = await client.orm.public.LearningEvent.where((row) =>
    and(row.id.eq(runId), row.kind.in([...LESSON_RUN_KINDS]), row.userId.eq(userId)),
  ).first();

  if (!run || getRunLessonId(run) !== lessonId) {
    return null;
  }

  if (!organizationId) {
    return run;
  }

  const goal =
    run.goalId &&
    (await client.orm.public.Goal.where({ id: run.goalId, organizationId, userId })
      .select("id")
      .first());

  return goal ? run : null;
}

/**
 * On a company's site, only what was started with that company counts: the goals whose runs do.
 * Undefined everywhere else, where every run does.
 */
export async function findCountedGoals(
  client: Pick<TransactionClient, "orm">,
  { organizationId, userId }: RunsOf,
): Promise<string[] | undefined> {
  if (!organizationId) {
    return undefined;
  }

  const goals = await client.orm.public.Goal.where({ organizationId, userId }).select("id").all();

  return goals.map((goal) => goal.id);
}

/** Whose runs, and on a company's site which company's. */
export type RunsOf = { organizationId?: string | null; userId: string };

/** Locks against completion; returns false once finished so late grades cannot record an answer. */
export async function lockOpenRun(transaction: TransactionClient, runId: string): Promise<boolean> {
  const open = await queryRows(
    sql`
    SELECT "id" FROM "learning_events"
    WHERE "id" = ${runId}::uuid AND "ended_at" IS NULL
    FOR SHARE
  `,
    { id: "pg/text@1" },
    transaction,
  );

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
  const later = await transaction.orm.public.Attempt.where(NOT_MISTAKE_PRACTICE)
    .where((attempt) =>
      and(attempt.answeredAt.gt(since), attempt.stepId.eq(stepId), attempt.userId.eq(userId)),
    )
    .with((attempts) => attemptId && attempts.where((attempt) => attempt.id.neq(attemptId)))
    .select("id")
    .first();

  return later !== null;
}

/** Internal: `userId` comes from the session. */
export async function hasFinishedLesson({
  lessonId,
  ...learner
}: RunsOf & { lessonId: string }): Promise<boolean> {
  const goalIds = await findCountedGoals(prisma, learner);

  const run = await prisma.orm.public.LearningEvent.where(
    lessonRunsWhere({ goalIds, lessonId, userId: learner.userId }),
  )
    .where(NOT_A_CAPSULE)
    .where((row) => row.endedAt.isNotNull())
    .select("id")
    .first();

  return run !== null;
}

/** Internal: `userId` comes from the session. Which of the lessons the learner ever finished, by any route; one indexed lookup per lesson, however often it was replayed. */
export async function listFinishedLessonIds({
  client = prisma,
  lessonIds,
  organizationId,
  userId,
}: RunsOf & { client?: TransactionClient; lessonIds: readonly string[] }): Promise<Set<string>> {
  if (lessonIds.length === 0) {
    return new Set();
  }

  const goalIds = await findCountedGoals(client, { organizationId, userId });
  const counted = goalIds ? sql`AND run.goal_id = ANY(${goalIds}::uuid[])` : sql``;

  const rows = await queryRows(
    sql`
    SELECT lesson.id AS "lessonId" FROM unnest(${[...lessonIds]}::text[]) AS lesson(id)
    WHERE EXISTS (
      SELECT 1 FROM learning_events run
      WHERE run.user_id = ${userId}::uuid
        AND run.content_ids @> jsonb_build_object('lessonId', lesson.id)
        AND run.kind::text = ANY(${[...LESSON_RUN_KINDS]}::text[])
        AND run.ended_at IS NOT NULL
        ${counted}
        AND (run.lesson_kind IS NULL OR run.lesson_kind <> ${CAPSULE_LEDGER_KIND})
    )
  `,
    { lessonId: "pg/text@1" },
    client,
  );

  return new Set(rows.map((row) => row.lessonId));
}

/** The learner's latest unfinished run of a lesson, however long ago it started. */
export async function findOpenLessonRun({ lessonId, ...learner }: RunsOf & { lessonId: string }) {
  const goalIds = await findCountedGoals(prisma, learner);

  return prisma.orm.public.LearningEvent.where(
    lessonRunsWhere({ goalIds, lessonId, userId: learner.userId }),
  )
    .where({ endedAt: null })
    .orderBy((row) => row.startedAt.desc())
    .select("startedAt")
    .first();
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
}): Filter<"LearningEvent"> {
  return (run, tools) =>
    and(
      ...(goalIds ? [run.goalId.in([...goalIds])] : []),
      jsonAt(tools, run.contentIds, ["lessonId"]).eq(lessonId),
      run.kind.in([...LESSON_RUN_KINDS]),
      run.userId.eq(userId),
    );
}

/** When the learner last finished the lesson, or null if they never have. */
export async function findLastLessonFinish({
  before,
  client = prisma,
  lessonId,
  ...learner
}: RunsOf & { before?: Date; client?: TransactionClient; lessonId: string }): Promise<Date | null> {
  const goalIds = await findCountedGoals(client, learner);

  const finished = await client.orm.public.LearningEvent.where(
    lessonRunsWhere({ goalIds, lessonId, userId: learner.userId }),
  )
    .where(NOT_A_CAPSULE)
    .where((run) => run.endedAt.isNotNull())
    .with((runs) => before && runs.where((run) => run.endedAt.lte(before)))
    .orderBy((run) => run.endedAt.desc())
    .select("endedAt")
    .first();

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
  const goalIds = await findCountedGoals(prisma, learner);
  const after = progressStart(finishedAt, until);

  const runs = await prisma.orm.public.LearningEvent.where(
    lessonRunsWhere({ goalIds, lessonId, userId: learner.userId }),
  )
    .where(NOT_A_CAPSULE)
    .where((row, tools) =>
      and(
        or(row.startedAt.gte(after), jsonAt(tools, row.contentIds, ["guestId"]).isNotNull()),
        row.endedAt.isNull(),
        row.startedAt.lte(until),
      ),
    )
    .orderBy((row) => row.startedAt.asc())
    .select("contentIds", "goalId", "id", "place", "startedAt")
    .all();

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
  ...learner
}: LessonWindow & { client?: TransactionClient }): Promise<ProgressRun[]> {
  const [finished, goalIds] = await Promise.all([
    findLastLessonFinish({ ...learner, client, lessonId }),
    findCountedGoals(client, learner),
  ]);

  const after = progressStart(finished, until);

  return client.orm.public.LearningEvent.where(
    lessonRunsWhere({ goalIds, lessonId, userId: learner.userId }),
  )
    .where(NOT_A_CAPSULE)
    .where((row) => and(row.endedAt.isNull(), row.startedAt.gte(after), row.startedAt.lte(until)))
    .orderBy((row) => row.startedAt.asc())
    .select("contentIds", "id", "place", "startedAt")
    .all();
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
  const rows = await prisma.orm.public.Attempt.where(NOT_MISTAKE_PRACTICE)
    .where((attempt, tools) =>
      and(
        attempt.answeredAt.gte(since),
        attempt.step.some((step) =>
          and(step.lessonId.eq(lessonId), stepsOfVersion(version)(step, tools)),
        ),
        attempt.userId.eq(userId),
      ),
    )
    .orderBy((attempt) => attempt.answeredAt.asc())
    .select("answer", "answeredAt", "id", "isCorrect", "score", "stepId")
    .all();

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

  const earlier = await tx.orm.public.LearningEvent.where(
    lessonRunsWhere({ goalIds, lessonId, userId: learner.userId }),
  )
    .where(NOT_A_CAPSULE)
    .where((row) => and(row.endedAt.isNotNull(), row.id.neq(runId)))
    .select("id")
    .first();

  return earlier !== null;
}
