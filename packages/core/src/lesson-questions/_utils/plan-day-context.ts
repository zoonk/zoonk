import "server-only";
import { type PlanScopeContext } from "@zoonk/ai/tasks/lessons/lesson-question-context";
import { type TutorLink } from "@zoonk/ai/tasks/tutor/goal-tutor-pages";
import { type Goal, type PlanItemKind } from "@zoonk/db";
import { getActivityDay } from "../../learner/_utils/activity-day";
import { toIsoDate } from "../../plans/path/plan-date";
import { type PlanPathView } from "../../plans/plan-path-view-contract";
import { loadGoalNext } from "../../sets/_utils/load-goal-next";
import { type GoalStop } from "../../sets/set-contract";

export type LinkScope = { activeGoal: boolean };

export function toChallengeLink(item: { id: string | null; kind: PlanItemKind }): TutorLink | null {
  return item.id && (item.kind === "boss" || item.kind === "checkpoint")
    ? { kind: "challenge", planItemId: item.id }
    : null;
}

const STOP_STATES = {
  active: "active",
  done: "completed",
  known: "skipped",
  later: "pending",
  skipped: "skipped",
  todo: "pending",
} as const;

function toPlanStop({ scope, stop }: { scope: LinkScope; stop: GoalStop }) {
  return {
    canDo: null,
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
}): Promise<Pick<PlanScopeContext, "challenges" | "today">> {
  const now = new Date();
  const next = await loadGoalNext({ goal, now });
  const checkpoint = plan.phases.find((phase) => phase.state === "current")?.checkpoint;

  return {
    challenges:
      checkpoint?.state === "upcoming"
        ? [
            {
              link: toChallengeLink({ id: checkpoint.planItemId, kind: "boss" }),
              locked: checkpoint.locked,
            },
          ]
        : [],
    today:
      next?.status === "set"
        ? {
            date: toIsoDate(getActivityDay({ finishedAt: now, goal })),
            items: [...next.set.stops, ...(next.review ? [next.review] : [])].map((stop) =>
              toPlanStop({ scope, stop }),
            ),
          }
        : null,
  };
}
