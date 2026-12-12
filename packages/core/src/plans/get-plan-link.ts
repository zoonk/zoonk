import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag } from "../cache/tags";
import { getSession } from "../users/get-session";
import {
  getLinkSubject,
  getLinkedCourseSize,
  keepPublicGraph,
  loadLinkedPlan,
} from "./_utils/linked-plan";
import { type PlanGraph, parsePlanGraph } from "./path/plan-state";
import { type PathLinkOutline } from "./plan-link-contract";

function countLessons({ graph, phase }: { graph: PlanGraph; phase?: number }): number {
  return graph.skills
    .filter((skill) => phase === undefined || skill.phase === phase)
    .reduce((total, skill) => total + skill.lessons, 0);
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

  if (session) {
    cacheTag(getGoalsCacheTag(session.user.id));
  }

  const [size, graph, subject, copy] = await Promise.all([
    getLinkedCourseSize(plan.goal),
    keepPublicGraph(parsePlanGraph(plan.graph)),
    getLinkSubject(plan.goal),
    session && !isOwner
      ? prisma.goal.findFirst({
          select: { id: true },
          where: { sourcePlanId: planId, status: "active", userId: session.user.id },
        })
      : null,
  ]);

  return {
    copyGoalId: copy?.id,
    outline: {
      estimatedMinutes: size?.estimatedMinutes ?? null,
      goalKind: plan.goal.kind,
      language: plan.goal.language,
      lessons: size?.lessonCount ?? countLessons({ graph }),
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

export async function getPathLink(
  planId: string,
): Promise<
  | {
      copyGoalId?: string;
      outline: PathLinkOutline;
      owner: { goalId: string } | null;
      status: "ready";
    }
  | { status: "notFound" }
> {
  "use cache: private";

  const link = await readLink(planId);
  return link.outline ? link : { status: "notFound" };
}
