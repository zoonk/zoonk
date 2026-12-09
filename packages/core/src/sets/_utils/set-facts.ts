import "server-only";
import {
  type Goal,
  type GoalSet,
  type GoalSetStop,
  type TransactionClient,
  prisma,
} from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { findActiveSubscriptionForUser } from "../../auth/subscription";
import { getDaysToExam } from "../../exams/final-stretch/final-stretch-rules";
import { getStartOfLocalDay } from "../../learner/_utils/local-time";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { hasSavedPath } from "../../plans/path/compute-path";
import { type PathItem, loadPathItems, toPathItems } from "../../plans/path/path-items";
import { getStartOfWeek } from "../../plans/planner/plan-calendar";
import {
  type PlanGraph,
  type PlanSettings,
  parsePlanGraph,
  parsePlanPhases,
  parsePlanSettings,
} from "../../plans/planner/plan-state";
import { isLearnItem } from "./cut-set";
import { type LongTaskFacts } from "./planned-set";

export type SetClient = TransactionClient | typeof prisma;

export type OpenSet = GoalSet & { stops: GoalSetStop[] };

/** What a goal's sets are planned and read from, loaded once per read or write. */
export type SetFacts = {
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
  planId: string;
  prerequisites: Map<string, string[]>;
  sets: GoalSet[];
  settings: PlanSettings;
  subscribed: boolean;
  timeZone: string;
  /** The learner-local date, as a UTC-midnight label. */
  today: Date;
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

async function loadWithdrawnLessonIds({
  client,
  items,
}: {
  client: SetClient;
  items: readonly { lessonId: string | null; status: string }[];
}): Promise<Set<string>> {
  const skipped = items.flatMap(({ lessonId, status }) =>
    status === "skipped" && lessonId ? [lessonId] : [],
  );

  const withdrawn =
    skipped.length > 0
      ? await client.lesson.findMany({
          select: { id: true },
          where: { id: { in: skipped }, setAsideAt: { not: null } },
        })
      : [];

  return new Set(withdrawn.map((lesson) => lesson.id));
}

function getLongTaskFacts({
  goal,
  settings,
  subscribed,
  timeZone,
  today,
}: {
  goal: Pick<Goal, "kind" | "targetDate">;
  settings: PlanSettings;
  subscribed: boolean;
  timeZone: string;
  today: Date;
}): LongTaskFacts | null {
  if (goal.kind !== "exam") {
    return null;
  }

  return {
    daysToExam: getDaysToExam({ targetDate: goal.targetDate, today }),
    essayCadence: (settings.writtenSkillIds ?? []).length > 0 ? settings.writtenCadence : null,
    mocksAllowed: subscribed,
    weekStart: getStartOfLocalDay({ localDate: getStartOfWeek(today), timeZone }),
  };
}

/**
 * Reads fresh, for a write, a worker or a read that already authorized the goal. Null until the
 * goal has a plan with items.
 */
export async function loadSetFacts({
  client = prisma,
  goal,
  now,
  projected,
  timeZone: requestTimeZone,
}: {
  client?: SetClient;
  goal: Goal;
  now: Date;
  /**
   * A write passes the path it read for a plan still laid out on dates, since the path is worked
   * out on connections of its own, which a transaction can't wait for.
   */
  projected?: readonly PathItem[] | null;
  /** The request's zone, used only by a goal that has none stored. */
  timeZone?: string;
}): Promise<SetFacts | null> {
  const plan = await client.plan.findUnique({
    select: {
      graph: true,
      id: true,
      inputsKey: true,
      items: {
        omit: { createdAt: true, planId: true, updatedAt: true },
        orderBy: { position: "asc" },
      },
      lessonsAskedAt: true,
      phases: true,
      settings: true,
    },
    where: { goalId: goal.id },
  });

  if (!plan || plan.items.length === 0) {
    return null;
  }

  const timeZone = getAnswerTimeZone({ goal, timeZone: requestTimeZone });
  const today = getDateInTimeZone({ date: now, timeZone });
  const settings = parsePlanSettings(plan.settings);

  const oldLayout = !hasSavedPath(plan.inputsKey);

  // A plan laid out on dates is read through the path it will become, which saves nothing.
  const path =
    oldLayout && client === prisma ? await loadPathItems({ goalId: goal.id }) : projected;

  const items =
    oldLayout && path
      ? [...path]
      : toPathItems({
          items: plan.items,
          withdrawnLessonIds: await loadWithdrawnLessonIds({ client, items: plan.items }),
        });

  const sets = await client.goalSet.findMany({
    orderBy: { openedAt: "asc" },
    where: { goalId: goal.id },
  });

  const open = sets.find((set) => set.finishedAt === null);

  const stops = open
    ? await client.goalSetStop.findMany({ orderBy: { position: "asc" }, where: { setId: open.id } })
    : [];

  const subscription = await findActiveSubscriptionForUser({ client, now, userId: goal.userId });
  const subscribed = subscription !== null;

  return {
    graph: parsePlanGraph(plan.graph),
    items,
    lessonsAskedAt: plan.lessonsAskedAt,
    longTask: getLongTaskFacts({ goal, settings, subscribed, timeZone, today }),
    oldLayout,
    openSet: open ? { ...open, stops } : null,
    pathPending: oldLayout && !path,
    phaseChallengesRequired: goal.kind !== "language" || subscribed,
    phaseNames: parsePlanPhases(plan.phases).map((phase) => phase.name),
    planId: plan.id,
    prerequisites: await loadPrerequisites({ client, items }),
    sets,
    settings,
    subscribed,
    timeZone,
    today,
  };
}
