import "server-only";
import { type Goal, type StudySessionBlock, type TransactionClient, prisma } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { findActiveSubscriptionForUser } from "../../auth/subscription";
import { listPracticeWritingTasks } from "../../exams/essays/_utils/practice-writing-tasks";
import { getDaysToExam } from "../../exams/final-stretch/final-stretch-rules";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { type SavedPlan, loadSavedPlan } from "../../learner/facts/saved-plan";
import {
  type LearnerExamBlueprint,
  loadLearnerBlueprint,
  readLearnerExamContent,
} from "../../library/exams/words/learner-exam";
import { hasSavedPath } from "../../plans/path/compute-path";
import { type PathItem, loadPathItems } from "../../plans/path/path-items";
import { getStartOfWeek } from "../../plans/path/plan-date";
import {
  type PlanGraph,
  type PlanSettings,
  type WrittenCadence,
  parsePlanGraph,
  parsePlanSettings,
} from "../../plans/path/plan-state";
import { longTaskSchema } from "../../sessions/block-identity";
import { type BlockPayload, readBlockPayload } from "../../sessions/block-payload";
import { type LongTaskRecord, getDueLongTask } from "./due-long-task";

export type StopClient = TransactionClient | typeof prisma;

export type ActiveBlock = Pick<
  StudySessionBlock,
  "estimatedMinutes" | "id" | "kind" | "lessonId" | "sessionId" | "startedAt" | "status"
> & { payload: BlockPayload };

export type LongTaskFacts = {
  daysToExam: number | null;
  /** Null for a goal that practises no written answer. */
  essayCadence: WrittenCadence | null;
  mocksAllowed: boolean;
  records: LongTaskRecord[];
};

export type PathFacts = {
  active: ActiveBlock[];
  /** The learner has live calls in this goal, so a language unit closes with one. */
  calls: boolean;
  graph: PlanGraph;
  items: PathItem[];
  /** Marks how the plan's path was saved; see `hasSavedPath`. */
  inputsKey: string | null;
  /** When the learner asked for the plan's next lessons; null when no ask is open. */
  lessonsAskedAt: Date | null;
  longTask: LongTaskFacts | null;
  planId: string;
  settings: PlanSettings;
  subscribed: boolean;
  timeZone: string;
  /** The learner-local date, as a UTC-midnight label. */
  today: Date;
};

export type ReadBlueprint = () => Promise<LearnerExamBlueprint | null>;

/** Only the exam text is shared between planning and the reply. The locked start reads fresh. */
export function startBlueprint({ examBlueprintId, language }: Goal): ReadBlueprint {
  const attempt: { blueprint?: ReturnType<typeof loadLearnerBlueprint> } = {};

  return () => {
    if (!examBlueprintId) {
      return Promise.resolve(null);
    }

    attempt.blueprint ??= loadLearnerBlueprint({ examBlueprintId, language });
    return attempt.blueprint;
  };
}

/** An essay is a long task only for an exam whose paper asks a written answer the learner can practise. */
async function hasWritingTasks({
  client,
  goal,
  knownBlueprint,
}: {
  client: StopClient;
  goal: Goal;
  knownBlueprint?: ReadBlueprint;
}) {
  if (!goal.examBlueprintId) {
    return false;
  }

  const blueprint = await (knownBlueprint
    ? knownBlueprint()
    : loadLearnerBlueprint(
        { examBlueprintId: goal.examBlueprintId, language: goal.language },
        client,
      ));

  if (!blueprint || (blueprint.ownerId !== goal.userId && blueprint.visibility !== "public")) {
    return false;
  }

  const { structure } = readLearnerExamContent(blueprint);
  return listPracticeWritingTasks({ classTest: Boolean(blueprint.ownerId), structure }).length > 0;
}

/** Lessons of the plan the learner studied: the ones a test found known don't count. */
export function countStudied(items: readonly PathItem[]): number {
  return items.filter((item) => item.kind === "lesson" && item.status === "done").length;
}

async function loadLongTaskRecords({
  client,
  goalId,
  weekStart,
}: {
  client: StopClient;
  goalId: string;
  weekStart: Date;
}): Promise<LongTaskRecord[]> {
  const rows = await client.$queryRaw<{ localDate: Date; task: unknown }[]>`
    SELECT b.payload -> 'longTask' AS task, s.local_date AS "localDate"
    FROM study_session_blocks b JOIN study_sessions s ON s.id = b.session_id
    WHERE s.goal_id = ${goalId}::uuid AND b.payload ? 'longTask'
  `;

  return rows.flatMap(({ localDate, task }) => {
    const { data } = longTaskSchema.safeParse(task);
    return data ? [{ ...data, thisWeek: localDate.getTime() >= weekStart.getTime() }] : [];
  });
}

async function loadLongTaskFacts({
  client,
  goal,
  items,
  readBlueprint,
  settings,
  subscribed,
  today,
}: {
  client: StopClient;
  goal: Goal;
  items: readonly PathItem[];
  readBlueprint?: ReadBlueprint;
  settings: PlanSettings;
  subscribed: boolean;
  today: Date;
}): Promise<LongTaskFacts | null> {
  if (goal.kind !== "exam") {
    return null;
  }

  const facts = {
    daysToExam: getDaysToExam({ targetDate: goal.targetDate, today }),
    essayCadence: settings.writtenCadence,
    mocksAllowed: subscribed,
    records: await loadLongTaskRecords({
      client,
      goalId: goal.id,
      weekStart: getStartOfWeek(today),
    }),
  };

  // The exam's text is read only when an essay would come up now.
  return getDueLongTask({ ...facts, studied: countStudied(items) }) !== "essay" ||
    (await hasWritingTasks({ client, goal, knownBlueprint: readBlueprint }))
    ? facts
    : { ...facts, essayCadence: null };
}

async function loadActiveBlocks({
  client,
  goalId,
}: {
  client: StopClient;
  goalId: string;
}): Promise<ActiveBlock[]> {
  const blocks = await client.studySessionBlock.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      estimatedMinutes: true,
      id: true,
      kind: true,
      lessonId: true,
      payload: true,
      sessionId: true,
      startedAt: true,
      status: true,
    },
    where: { session: { goalId }, status: "active" },
  });

  return blocks.map((block) => ({ ...block, payload: readBlockPayload(block) }));
}

/**
 * Reads fresh, for a write, a worker or a read that already authorized the goal. Null until the
 * goal has a plan with items. Inside a transaction the plan's path must be saved already
 * (`savePathFor`), since an unsaved one is worked out on connections of its own.
 */
export async function loadPathFacts({
  client = prisma,
  readBlueprint,
  goal,
  now,
  known,
  timeZone: requestTimeZone,
}: {
  client?: StopClient;
  readBlueprint?: ReadBlueprint;
  goal: Goal;
  known?: { path: PathItem[] | null; plan: SavedPlan; subscribed: boolean };
  now: Date;
  /** The request's zone, used only by a goal that has none stored. */
  timeZone?: string;
}): Promise<PathFacts | null> {
  const plan = known?.plan ?? (await loadSavedPlan(goal.id, client));

  if (!plan || plan.items.length === 0) {
    return null;
  }

  if (client !== prisma && !hasSavedPath(plan.inputsKey)) {
    return null;
  }

  const timeZone = getAnswerTimeZone({ goal, timeZone: requestTimeZone });
  const today = getDateInTimeZone({ date: now, timeZone });
  const settings = parsePlanSettings(plan.settings);

  const [items, active, subscribed] = await Promise.all([
    known ? known.path : loadPathItems({ client, goalId: goal.id, saved: plan }),
    loadActiveBlocks({ client, goalId: goal.id }),
    known?.subscribed ??
      findActiveSubscriptionForUser({ client, now, userId: goal.userId }).then(
        (subscription) => subscription !== null,
      ),
  ]);

  return {
    active,
    calls: goal.kind === "language" && subscribed,
    graph: parsePlanGraph(plan.graph),
    inputsKey: plan.inputsKey,
    items: items ?? [],
    lessonsAskedAt: plan.lessonsAskedAt,
    longTask: await loadLongTaskFacts({
      client,
      goal,
      items: items ?? [],
      readBlueprint,
      settings,
      subscribed,
      today,
    }),
    planId: plan.id,
    settings,
    subscribed,
    timeZone,
    today,
  };
}
