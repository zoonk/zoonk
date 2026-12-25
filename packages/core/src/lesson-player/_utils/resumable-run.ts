import "server-only";
import {
  type LearningEvent,
  type TransactionClient,
  eq,
  foundRow,
  jsonAt,
  tables,
} from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { pauseRunBlockClocks } from "../../sessions/_utils/block-timing";
import { LESSON_RUN_KINDS, getRunStudySessionId } from "./lesson-runs";

/** Runs older than the counted lesson-time limit must restart rather than resume. */
const RUN_RESUME_WINDOW_MS = 1_800_000;

function resumableSince(now: Date): Date {
  return new Date(now.getTime() - RUN_RESUME_WINDOW_MS);
}

/** The company a goal was started with; null for a goal, or no goal, of the learner's own. */
export async function readGoalOrganizationId(
  tx: TransactionClient,
  goalId: string | null,
): Promise<string | null> {
  const goal = goalId
    ? await tx.query.goals.findFirst({ columns: { organizationId: true }, where: { id: goalId } })
    : null;

  return goal?.organizationId ?? null;
}

/** Only a run started with the same company as `goalId`, so none crosses into a company's goal or out of it. */
export async function findResumableRun(
  tx: TransactionClient,
  {
    askedRedoBlockId,
    goalId,
    lessonId,
    now,
    userId,
  }: {
    askedRedoBlockId: string | null;
    goalId: string | null;
    lessonId: string;
    now: Date;
    userId: string;
  },
): Promise<LearningEvent | null> {
  const runs = await tx.query.learningEvents.findMany({
    orderBy: { startedAt: "desc" },
    where: {
      AND: [
        { RAW: (row) => jsonAt(row.contentIds, ["lessonId"]).eq(lessonId) },
        {
          RAW: (row) => {
            const redo = jsonAt(row.contentIds, ["askedRedoBlockId"]);
            return askedRedoBlockId ? redo.eq(askedRedoBlockId) : redo.isNull();
          },
        },
      ],
      endedAt: { isNull: true },
      kind: { in: [...LESSON_RUN_KINDS] },
      startedAt: { gte: resumableSince(now) },
      userId,
    },
  });

  const [latest] = runs;

  if (!latest || latest.goalId === goalId) {
    return latest ?? null;
  }

  const goals = await tx.query.goals.findMany({
    columns: { id: true, organizationId: true },
    where: { id: { in: [goalId, ...runs.map((run) => run.goalId)].filter((id) => id !== null) } },
  });

  const organizations = new Map(goals.map((goal) => [goal.id, goal.organizationId]));
  const organizationOf = (id: string | null) => (id && organizations.get(id)) ?? null;

  return runs.find((run) => organizationOf(run.goalId) === organizationOf(goalId)) ?? null;
}

/**
 * A run opened from a goal outside its study session leaves the session: the session's block keeps
 * the time studied there and stops counting, and the run's own clock counts from here.
 */
export async function moveRun({
  goalId,
  now,
  run,
  studySessionId,
  tx,
  userId,
}: {
  goalId: string | null;
  now: Date;
  run: LearningEvent;
  studySessionId: string | null;
  tx: TransactionClient;
  userId: string;
}): Promise<LearningEvent> {
  const content = isJsonObject(run.contentIds) ? run.contentIds : {};
  const leaves = !studySessionId && getRunStudySessionId(run) !== null;

  if (leaves) {
    await pauseRunBlockClocks({ now, runId: run.id, tx, userId });
  }

  const { clockBlockId: _block, studySessionId: _session, ...outside } = content;

  return tx
    .update(tables.learningEvents)
    .set({
      contentIds: leaves
        ? { ...outside, timing: { activeAt: null, elapsedMs: 0 } }
        : { ...content, ...(studySessionId && { studySessionId }) },
      goalId,
    })
    .where(eq(tables.learningEvents.id, run.id))
    .returning()
    .then(foundRow);
}
