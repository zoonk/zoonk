import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag } from "../cache/tags";
import { getSession } from "../users/get-session";
import { getLinkSubject, keepPublicGraph, loadLinkedPlan } from "./_utils/linked-plan";
import { DAILY_TIME_CHOICES } from "./daily-minutes";
import { type PathLinkOutline, type PlanLinkOutline } from "./plan-link-contract";
import { getLearningShare } from "./planner/plan-phases";
import { type PlanGraph, parsePlanGraph } from "./planner/plan-state";
import { DEFAULT_LESSON_MINUTES } from "./planner/plan-units";

export type PlanLinkResult =
  | {
      dailyTimes: number[];
      outline: PlanLinkOutline;
      owner: { goalId: string } | null;
      status: "ready";
    }
  | { status: "notFound" };

const MINUTES_PER_HOUR = 60;

function countLessons({ graph, phase }: { graph: PlanGraph; phase?: number }): number {
  return graph.skills
    .filter((skill) => phase === undefined || skill.phase === phase)
    .reduce((total, skill) => total + skill.lessons, 0);
}

function toHours(lessons: number) {
  const share = getLearningShare({ phaseKind: "learn", practiceBias: "balanced" });
  return Math.round(((lessons * DEFAULT_LESSON_MINUTES) / share / MINUTES_PER_HOUR) * 10) / 10;
}

/** Anyone with the link reads the subject and the plan's shape; `owner` is set only for its owner. */
async function readLink(planId: string) {
  if (!isUuid(planId)) {
    return { status: "notFound" };
  }

  const [plan, session] = await Promise.all([loadLinkedPlan({ planId }), getSession()]);

  if (!plan) {
    return { status: "notFound" };
  }

  const isOwner = session?.user.id === plan.goal.userId;

  cacheTag(getGoalsCacheTag(plan.goal.userId));

  const [graph, subject] = await Promise.all([
    keepPublicGraph(parsePlanGraph(plan.graph)),
    getLinkSubject(plan.goal),
  ]);

  return {
    outline: {
      goalKind: plan.goal.kind,
      language: plan.goal.language,
      lessons: countLessons({ graph }),
      phases: graph.phases.map((phase, index) => ({
        lessons: countLessons({ graph, phase: index }),
        milestone: phase.milestone,
        name: phase.name,
      })),
      skillCount: graph.skills.length,
      subject,
      targetLanguage: plan.goal.targetLanguage,
    },
    owner: isOwner ? { goalId: plan.goal.id } : null,
    status: "ready" as const,
  };
}

export async function getPlanLink(planId: string): Promise<PlanLinkResult> {
  "use cache: private";

  const link = await readLink(planId);

  if (!link.outline) {
    return { status: "notFound" };
  }

  const { lessons, phases, ...outline } = link.outline;

  return {
    ...link,
    dailyTimes: DAILY_TIME_CHOICES,
    outline: {
      ...outline,
      hours: toHours(lessons),
      phases: phases.map(({ lessons: count, ...phase }) => ({ ...phase, hours: toHours(count) })),
    },
  };
}

export async function getPathLink(
  planId: string,
): Promise<
  | { outline: PathLinkOutline; owner: { goalId: string } | null; status: "ready" }
  | { status: "notFound" }
> {
  "use cache: private";

  const link = await readLink(planId);
  return link.outline ? link : { status: "notFound" };
}
