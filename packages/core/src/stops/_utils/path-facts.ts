import "server-only";
import { type Goal, type StudySessionBlock, type TransactionClient, db, desc } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { keepWritingTasks } from "../../exams/essays/_utils/kept-writing-tasks";
import { listPracticeWritingTasks } from "../../exams/essays/_utils/practice-writing-tasks";
import { getDaysToExam } from "../../exams/final-stretch/final-stretch-rules";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { type SavedPlan, loadSavedPlan } from "../../learner/facts/saved-plan";
import {
  type LearnerExamBlueprint,
  loadLearnerBlueprint,
  readLearnerExamContent,
} from "../../library/exams/words/learner-exam";
import { type PathItem } from "../../plans/path/path-item";
import { loadPathItems } from "../../plans/path/path-items";
import { hasSavedPath } from "../../plans/path/path-key";
import {
  type MockCadence,
  type PlanGraph,
  type PlanSettings,
  type WrittenCadence,
  parsePlanGraph,
  parsePlanSettings,
} from "../../plans/path/plan-state";
import { leaveOutCalls } from "../../plans/path/unit-calls";
import { getWrittenCadence } from "../../plans/path/written-practice";
import { findPlus } from "../../plus/find-plus";
import { type BlockPayload, readBlockPayload } from "../../sessions/block-payload";
import { type TurnState, isHeldForTurn, loadTurnStates } from "./dated-mocks";
import { type LongTaskRecord, getDueLongTask, getWritingStart } from "./due-long-task";
import { loadLongTaskRecords } from "./long-task-records";

export type StopClient = TransactionClient;

export type ActiveBlock = Pick<
  StudySessionBlock,
  "estimatedMinutes" | "id" | "kind" | "lessonId" | "sessionId" | "startedAt" | "status"
> & { payload: BlockPayload };

type LongTaskFacts = {
  daysToExam: number | null;
  /** Null for a goal that practises no written answer. */
  essayCadence: WrittenCadence | null;
  /**
   * The learner dated a mock of their own: until it's taken or skipped, no mock, essay or test comes
   * on its own before it.
   */
  heldForTurn: boolean;
  mockCadence: MockCadence;
  mocksAllowed: boolean;
  /** The plan's own long tasks and the sittings of the mocks the learner dated. */
  records: LongTaskRecord[];
  today: Date;
  writingFrom: Date | null;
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
  /** The units' calls a learner without calls is past; `items` leaves them out. */
  passedCallIds: string[];
  planId: string;
  settings: PlanSettings;
  subscribed: boolean;
  timeZone: string;
  /** The learner-local date, as a UTC-midnight label. */
  today: Date;
  /** The mocks the learner dated, on an exam goal, with where each stands today. */
  turns: TurnState[];
};

export type ReadBlueprint = () => Promise<LearnerExamBlueprint | null>;

/** Only the exam text is shared between planning and the reply. The locked start reads fresh. */
export function startBlueprint(goal: Goal): ReadBlueprint {
  const attempt: { blueprint?: ReturnType<typeof loadLearnerBlueprint> } = {};

  return () => {
    attempt.blueprint ??= loadLearnerBlueprint(goal);
    return attempt.blueprint;
  };
}

/** An essay is a long task only for an exam that asks a written answer the learner didn't skip. */
async function hasWritingTasks({
  client,
  goal,
  knownBlueprint,
  plan,
}: {
  client: StopClient;
  goal: Goal;
  knownBlueprint?: ReadBlueprint;
  plan: Pick<PathFacts, "graph" | "settings">;
}) {
  if (!goal.examBlueprintId) {
    return false;
  }

  const blueprint = await (knownBlueprint ? knownBlueprint() : loadLearnerBlueprint(goal, client));

  if (!blueprint || (blueprint.ownerId !== goal.userId && blueprint.visibility !== "public")) {
    return false;
  }

  const { structure } = readLearnerExamContent(blueprint);
  const tasks = listPracticeWritingTasks({ classTest: Boolean(blueprint.ownerId), structure });

  const kept = keepWritingTasks({
    graph: plan.graph,
    picks: plan.settings,
    skippedAreas: plan.settings.skippedAreas,
    structure,
    tasks,
  });

  return kept.length > 0;
}

/** Lessons of the plan the learner studied: the ones a test found known don't count. */
export function countStudied(items: readonly PathItem[]): number {
  return items.filter((item) => item.kind === "lesson" && item.status === "done").length;
}

async function loadLongTaskFacts({
  client,
  goal,
  graph,
  items,
  readBlueprint,
  settings,
  subscribed,
  timeZone,
  today,
  turns,
}: {
  client: StopClient;
  goal: Goal;
  graph: PlanGraph;
  items: readonly PathItem[];
  readBlueprint?: ReadBlueprint;
  settings: PlanSettings;
  subscribed: boolean;
  timeZone: string;
  today: Date;
  turns: readonly TurnState[];
}): Promise<LongTaskFacts | null> {
  if (goal.kind !== "exam") {
    return null;
  }

  const writingFrom = getWritingStart(goal);

  const facts = {
    daysToExam: getDaysToExam({ targetDate: goal.targetDate, today }),
    essayCadence: getWrittenCadence({ graph, settings }),
    heldForTurn: isHeldForTurn(turns),
    mockCadence: settings.mocks.cadence,
    mocksAllowed: subscribed,
    records: await loadLongTaskRecords({
      asksForWriting: writingFrom !== null && today >= writingFrom,
      client,
      goal,
      timeZone,
      today,
      turns,
    }),
    today,
    writingFrom,
  };

  // The exam's text is read only when an essay would come up now.
  return getDueLongTask({ ...facts, studied: countStudied(items) }) !== "essay" ||
    (await hasWritingTasks({
      client,
      goal,
      knownBlueprint: readBlueprint,
      plan: { graph, settings },
    }))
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
  const blocks = await client.query.studySessionBlocks.findMany({
    columns: {
      estimatedMinutes: true,
      id: true,
      kind: true,
      lessonId: true,
      payload: true,
      sessionId: true,
      startedAt: true,
      status: true,
    },
    orderBy: (row) => [desc(row.createdAt), desc(row.id)],
    where: { session: { goalId }, status: "active" },
  });

  return blocks.map((block) => ({ ...block, payload: readBlockPayload(block) }));
}

/**
 * Reads fresh, for a write, a worker or a read that already authorized the goal. Null until the
 * goal has a plan with items. Inside a transaction the plan's path must be saved already
 * (`loadSavedFacts`), since an unsaved one is worked out on connections of its own.
 */
export async function loadPathFacts({
  client = db,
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

  if (client !== db && !hasSavedPath(plan.inputsKey)) {
    return null;
  }

  const timeZone = getAnswerTimeZone({ goal, timeZone: requestTimeZone });
  const today = getDateInTimeZone({ date: now, timeZone });
  const settings = parsePlanSettings(plan.settings);
  const graph = parsePlanGraph(plan.graph);

  const [saved, active, subscribed, turns] = await Promise.all([
    known ? known.path : loadPathItems({ client, goalId: goal.id, saved: plan }),
    loadActiveBlocks({ client, goalId: goal.id }),
    known?.subscribed ??
      findPlus({ db: client, now, subject: { goalId: goal.id }, userId: goal.userId }).then(
        Boolean,
      ),
    goal.kind === "exam"
      ? loadTurnStates({ client, settings, targetDate: goal.targetDate, today })
      : [],
  ]);

  const calls = goal.kind === "language" && subscribed;

  const { items, passedIds } = leaveOutCalls({
    calls,
    items: saved ?? [],
    startedItemIds: new Set(
      active.flatMap(({ payload, startedAt }) => (startedAt && payload.planItemId) || []),
    ),
  });

  return {
    active,
    calls,
    graph,
    inputsKey: plan.inputsKey,
    items,
    lessonsAskedAt: plan.lessonsAskedAt,
    longTask: await loadLongTaskFacts({
      client,
      goal,
      graph,
      items,
      readBlueprint,
      settings,
      subscribed,
      timeZone,
      today,
      turns,
    }),
    passedCallIds: passedIds,
    planId: plan.id,
    settings,
    subscribed,
    timeZone,
    today,
    turns,
  };
}
