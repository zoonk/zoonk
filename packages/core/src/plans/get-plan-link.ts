import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag } from "../cache/tags";
import { getSession } from "../users/get-session";
import { cutLinkStages } from "./_utils/link-stages";
import {
  getLinkSubject,
  getLinkedCourseSize,
  keepPublicGraph,
  loadLinkedPlan,
} from "./_utils/linked-plan";
import { parsePlanGraph } from "./path/plan-state";
import { type PathLinkOutline } from "./plan-link-contract";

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

  const [size, graph, subject] = await Promise.all([
    getLinkedCourseSize(plan.goal),
    keepPublicGraph(parsePlanGraph(plan.graph)),
    getLinkSubject(plan.goal),
  ]);

  return {
    outline: {
      estimatedMinutes: size?.estimatedMinutes ?? null,
      goalKind: plan.goal.kind,
      language: plan.goal.language,
      lessons: size?.lessonCount ?? graph.skills.reduce((total, skill) => total + skill.lessons, 0),
      skillCount: graph.skills.length,
      stages: cutLinkStages(graph.skills),
      subject,
      targetLanguage: plan.goal.targetLanguage,
      topics: graph.skills.map(({ lessons, name }) => ({ lessons, name })),
    },
    owner: isOwner ? { goalId: plan.goal.id } : null,
    status: "ready" as const,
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
