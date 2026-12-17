import "server-only";
import {
  type Goal,
  type GoalSet,
  type GoalSetStop,
  type TransactionClient,
  prisma,
} from "@zoonk/db";
import { getDateInTimeZone, getStartOfLocalDay } from "@zoonk/utils/time-zone";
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
  type PracticeAmount,
  parsePlanGraph,
  parsePlanPhases,
  parsePlanSettings,
} from "../../plans/path/plan-state";
import { readPracticeAmount } from "../../plans/path/study-choices";
import { isLearnItem } from "./cut-set";
import { type TurnState, isHeldForTurn, loadTurnStates } from "./dated-mocks";
import { type LongTaskFacts, type SetHistory, getLongTask } from "./planned-set";

export type SetClient = TransactionClient | typeof prisma;

export type OpenSet = GoalSet & { stops: GoalSetStop[] };

/** What a goal's sets are planned and read from, loaded once per read or write. */
export type SetFacts = {
  finishedFirstKey: string | null;
  graph: PlanGraph;
  items: PathItem[];
  /** When the learner asked for the plan's next lessons; null when no ask is open. */
  lessonsAskedAt: Date | null;
  longTask: LongTaskFacts | null;
  /** The set the goal has open, with its stops in order; null between sets. */
  openSet: OpenSet | null;
  /** True while the plan's items are the ones laid out on dates, before its path is saved. */
  oldLayout: boolean;
  /** True when such a plan was read inside a write that didn't bring its path: no set opens from it. */
  pathPending: boolean;
  phaseChallengesRequired: boolean;
  phaseNames: string[];
  /** The practice that closes sets today, as the learner's choice holds. */
  practice: PracticeAmount;
  planId: string;
  prerequisites: Map<string, string[]>;
  /** Every set the goal has had, oldest first, each with whether the learner studied a lesson in it. */
  sets: (GoalSet & { studied: boolean })[];
  settings: PlanSettings;
  subscribed: boolean;
  timeZone: string;
  /** The learner-local date, as a UTC-midnight label. */
  today: Date;
  /** The mocks the learner dated, on an exam goal, with where each stands today. */
  turns: TurnState[];
};

async function loadPrerequisites({
  client,
  items,
}: {
  client: SetClient;
  items: readonly PathItem[];
}): Promise<Map<string, string[]>> {
  const skillIds = [
    ...new Set(
      items.flatMap((item) =>
        isLearnItem(item) && item.status === "todo" && item.skillId ? [item.skillId] : [],
      ),
    ),
  ];

  const rows =
    skillIds.length > 1
      ? await client.skillPrerequisite.findMany({
          select: { prerequisiteId: true, skillId: true },
          where: { prerequisiteId: { in: skillIds }, skillId: { in: skillIds } },
        })
      : [];

  return new Map(
    [...Map.groupBy(rows, (row) => row.skillId)].map(([skillId, group]) => [
      skillId,
      group.map((row) => row.prerequisiteId),
    ]),
  );
}

export type ReadSetBlueprint = () => Promise<LearnerExamBlueprint | null>;

/** Only the exam text is shared between planning and the reply. The locked start reads fresh. */
export function startBlueprint({ examBlueprintId, language }: Goal): ReadSetBlueprint {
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
  client: SetClient;
  goal: Goal;
  knownBlueprint?: ReadSetBlueprint;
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

async function loadLongTaskFacts({
  client,
  currentHistory,
  open,
  goal,
  knownBlueprint,
  settings,
  subscribed,
  timeZone,
  today,
  turns,
}: {
  client: SetClient;
  goal: Goal;
  knownBlueprint?: ReadSetBlueprint;
  currentHistory?: SetHistory;
  open?: GoalSet;
  settings: PlanSettings;
  subscribed: boolean;
  timeZone: string;
  today: Date;
  turns: readonly TurnState[];
}): Promise<LongTaskFacts | null> {
  if (goal.kind !== "exam" || (currentHistory && open && open.kind !== "mock")) {
    return null;
  }

  const facts = {
    daysToExam: getDaysToExam({ targetDate: goal.targetDate, today }),
    deferredAfter: settings.deferredMock?.afterSet,
    essayCadence: settings.writtenCadence,
    heldForTurn: isHeldForTurn(turns),
    mockCadence: settings.mocks.cadence,
    mocksAllowed: subscribed,
    turnSittings: turns.flatMap(({ afterSets, startedAt }) =>
      afterSets !== undefined && startedAt ? [{ afterSets, openedAt: startedAt }] : [],
    ),
    weekStart: getStartOfLocalDay({ localDate: getStartOfWeek(today), timeZone }),
  };

  if (currentHistory && getLongTask({ facts, sets: currentHistory }) !== "essay") {
    return { ...facts, essayCadence: null };
  }

  return (await hasWritingTasks({ client, goal, knownBlueprint }))
    ? facts
    : { ...facts, essayCadence: null };
}

function findFinishedFirst({
  goal,
  items,
  sets,
}: {
  goal: Goal;
  items: readonly PathItem[];
  sets: readonly GoalSet[];
}) {
  if (sets.length > 0) {
    return null;
  }

  const first = items.find(
    (item) =>
      item.lessonId !== null && item.lessonId === goal.openingLessonId && item.status === "done",
  );

  return first?.key ?? null;
}

/**
 * Reads fresh, for a write, a worker or a read that already authorized the goal. Null until the
 * goal has a plan with items.
 */
export async function loadSetFacts({
  client = prisma,
  currentOnly = false,
  readBlueprint,
  goal,
  now,
  projected,
  known,
  timeZone: requestTimeZone,
}: {
  client?: SetClient;
  /** Starts and reads need only the current set. Settlement and replay plan beyond it. */
  currentOnly?: boolean;
  readBlueprint?: ReadSetBlueprint;
  goal: Goal;
  known?: { path: readonly PathItem[] | null; plan: SavedPlan; subscribed: boolean };
  now: Date;
  /**
   * A write passes the path it read for a plan still laid out on dates, since the path is worked
   * out on connections of its own, which a transaction can't wait for.
   */
  projected?: readonly PathItem[] | null;
  /** The request's zone, used only by a goal that has none stored. */
  timeZone?: string;
}): Promise<SetFacts | null> {
  const plan = known?.plan ?? (await loadSavedPlan(goal.id, client));

  if (!plan || plan.items.length === 0) {
    return null;
  }

  const timeZone = getAnswerTimeZone({ goal, timeZone: requestTimeZone });
  const today = getDateInTimeZone({ date: now, timeZone });
  const settings = parsePlanSettings(plan.settings);

  const oldLayout = !hasSavedPath(plan.inputsKey);

  // A plan laid out on dates is read through the path it will become, which saves nothing. That
  // path is worked out on connections of its own, so a write brings the one it read beforehand.
  const knownPath = known ? known.path : projected;

  const path =
    known || (oldLayout && client !== prisma)
      ? knownPath
      : await loadPathItems({ client, goalId: goal.id, saved: plan });

  const items = path ? [...path] : [];

  const [rows, studied, subscribed, prerequisites, turns] = await Promise.all([
    client.goalSet.findMany({ orderBy: { openedAt: "asc" }, where: { goalId: goal.id } }),
    client.goalSetStop.findMany({
      distinct: ["setId"],
      select: { setId: true },
      where: { kind: "lesson", set: { goalId: goal.id }, status: "done" },
    }),
    known?.subscribed ??
      findActiveSubscriptionForUser({ client, now, userId: goal.userId }).then(
        (subscription) => subscription !== null,
      ),
    loadPrerequisites({ client, items }),
    goal.kind === "exam"
      ? loadTurnStates({ client, settings, targetDate: goal.targetDate, today })
      : [],
  ]);

  const studiedIds = new Set(studied.map((stop) => stop.setId));
  const sets = rows.map((set) => ({ ...set, studied: studiedIds.has(set.id) }));
  const open = rows.find((set) => set.finishedAt === null);

  const [stops, longTask] = await Promise.all([
    open
      ? client.goalSetStop.findMany({ orderBy: { position: "asc" }, where: { setId: open.id } })
      : [],
    loadLongTaskFacts({
      client,
      currentHistory: currentOnly ? sets : undefined,
      goal,
      knownBlueprint: readBlueprint,
      open,
      settings,
      subscribed,
      timeZone,
      today,
      turns,
    }),
  ]);

  return {
    finishedFirstKey: findFinishedFirst({ goal, items, sets: rows }),
    graph: parsePlanGraph(plan.graph),
    items,
    lessonsAskedAt: plan.lessonsAskedAt,
    longTask,
    oldLayout,
    openSet: open ? { ...open, stops } : null,
    pathPending: oldLayout && !path,
    phaseChallengesRequired: goal.kind !== "language" || subscribed,
    phaseNames: parsePlanPhases(plan.phases).map((phase) => phase.name),
    planId: plan.id,
    practice: readPracticeAmount({ settings, today }),
    prerequisites,
    sets,
    settings,
    subscribed,
    timeZone,
    today,
    turns,
  };
}
