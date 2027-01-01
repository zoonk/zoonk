import "server-only";
import { type PlanScopeContext } from "@zoonk/ai/tasks/lessons/lesson-question-context";
import { type TutorLink } from "@zoonk/ai/tasks/tutor/goal-tutor-pages";
import { type Goal, db } from "@zoonk/db";
import { getActivityDay } from "../../learner/_utils/activity-day";
import {
  NO_CONNECTIONS,
  findGoalConnection,
  readGoalConnections,
} from "../../plans/goal-connections";
import { toIsoDate } from "../../plans/path/plan-date";
import { type PlanGraph } from "../../plans/path/plan-state";
import { type PlanPathView } from "../../plans/plan-path-view-contract";
import { buildGoalNext } from "../../stops/_utils/goal-agenda";
import { loadPathFacts } from "../../stops/_utils/path-facts";
import { type GoalStop } from "../../stops/goal-next-contract";

export type LinkScope = { activeGoal: boolean };

export function toChallengeLink(planItemId: string | null): TutorLink | null {
  return planItemId ? { kind: "challenge", planItemId } : null;
}

const STOP_STATES = {
  active: "active",
  done: "completed",
  known: "skipped",
  later: "pending",
  skipped: "skipped",
  todo: "pending",
} as const;

type LessonFacts = { canDo: string | null; goalConnection: string | null };

async function loadLessonFacts({
  goal,
  graph,
  stops,
}: {
  goal: Goal;
  graph: PlanGraph | null;
  stops: readonly GoalStop[];
}): Promise<ReadonlyMap<string, LessonFacts>> {
  const lessonIds = stops.flatMap((stop) =>
    stop.kind === "lesson" && stop.lessonId ? [stop.lessonId] : [],
  );

  if (lessonIds.length === 0) {
    return new Map();
  }

  const lessons = await db.query.lessons.findMany({
    columns: { canDo: true, id: true },
    where: { id: { in: [...lessonIds] } },
    with: { skills: { columns: { skillId: true }, orderBy: { createdAt: "asc" } } },
  });

  const connections = goal.kind === "learn" && graph ? readGoalConnections(graph) : NO_CONNECTIONS;

  return new Map(
    lessons.map((lesson) => [
      lesson.id,
      {
        canDo: lesson.canDo,
        goalConnection: findGoalConnection({
          connections,
          skillIds: lesson.skills.map((skill) => skill.skillId),
        }),
      },
    ]),
  );
}

function toPlanStop({
  lessons,
  scope,
  stop,
}: {
  lessons: ReadonlyMap<string, LessonFacts>;
  scope: LinkScope;
  stop: GoalStop;
}) {
  const lesson = stop.lessonId ? lessons.get(stop.lessonId) : undefined;

  return {
    canDo: lesson?.canDo ?? null,
    ...(lesson?.goalConnection && { goalConnection: lesson.goalConnection }),
    kind: stop.kind,
    link:
      scope.activeGoal && stop.status === "active" && stop.blockId
        ? { blockId: stop.blockId, kind: "block" as const }
        : null,
    minutes: stop.minutes,
    status: STOP_STATES[stop.status],
    title: stop.title,
  };
}

export async function loadPlanDayContext({
  goal,
  plan,
  scope,
}: {
  goal: Goal;
  plan: PlanPathView;
  scope: LinkScope;
}): Promise<Pick<PlanScopeContext, "challenges" | "mocksInPlan" | "today">> {
  const now = new Date();
  const facts = await loadPathFacts({ goal, now });
  const next = facts && (await buildGoalNext({ client: db, facts, goal, now }));
  const current = plan.stages.findIndex((stage) => stage.state === "current");

  // Most stages have no fight or call after them, so the next one can be a stage or two ahead.
  const end = plan.stages
    .slice(Math.max(0, current))
    .find((stage) => stage.end?.state === "todo" && stage.end.kind !== "practice")?.end;

  // A mock the learner dated comes first, and the day's mistakes never lead, block or not.
  const stops = [
    ...(next?.datedMock ? [next.datedMock] : []),
    ...(next?.status === "study"
      ? [...next.block.stops, ...(next.review ? [next.review] : [])]
      : []),
    ...(next?.mistakes ? [next.mistakes] : []),
  ];

  const lessons = await loadLessonFacts({ goal, graph: facts?.graph ?? null, stops });

  return {
    ...(facts?.longTask && { mocksInPlan: facts.longTask.mocksAllowed }),
    challenges: current !== -1 && end ? [{ link: toChallengeLink(end.planItemId) }] : [],
    today:
      stops.length > 0
        ? {
            date: toIsoDate(getActivityDay({ finishedAt: now, goal })),
            following: next?.status === "study" ? next.following : null,
            items: stops.map((stop) => toPlanStop({ lessons, scope, stop })),
          }
        : null,
  };
}
