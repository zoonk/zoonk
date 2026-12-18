import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag } from "../cache/tags";
import { getSession } from "../users/get-session";
import { cutLinkStages } from "./_utils/link-stages";
import { getLinkSubject, keepPublicGraph, loadLinkedPlan } from "./_utils/linked-plan";
import { parsePlanGraph } from "./path/plan-state";
import { DEFAULT_LESSON_MINUTES } from "./path/plan-units";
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

  const [graph, subject] = await Promise.all([
    keepPublicGraph(parsePlanGraph(plan.graph)),
    getLinkSubject(plan.goal),
  ]);

  // The count, the time and the stages all describe the plan a newcomer gets from this graph.
  const stages = cutLinkStages(graph.skills);
  const lessons = stages.reduce((total, stage) => total + stage.lessons, 0);

  return {
    outline: {
      estimatedMinutes: lessons * DEFAULT_LESSON_MINUTES,
      goalKind: plan.goal.kind,
      language: plan.goal.language,
      lessons,
      stages,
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
  | { outline: PathLinkOutline; owner: { goalId: string } | null; status: "ready" }
  | { status: "notFound" }
> {
  "use cache: private";

  const link = await readLink(planId);
  return link.outline ? link : { status: "notFound" };
}
