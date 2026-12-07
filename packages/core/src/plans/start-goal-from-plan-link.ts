import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { findActiveGoalId, loadGoalViews } from "../goals/_utils/goal-view";
import { type GoalRefusal, createGoals } from "../goals/create-goals";
import { type GoalView } from "../goals/goal-contract";
import { toExamOutline } from "../library/curriculum/exam-curriculum-outline";
import { prunePlanNoticeGraph } from "../library/curriculum/prune-plan-notice-graph";
import { getSession } from "../users/get-session";
import { getLinkSubject, keepPublicGraph, loadLinkedPlan } from "./_utils/linked-plan";
import { createGoalPlan } from "./create-goal-plan";
import { DEFAULT_DAILY_MINUTES } from "./daily-minutes";
import { type PlanLinkStartInput } from "./plan-link-contract";
import { joinOptionSkills } from "./planner/option-skills";
import { parsePlanGraph } from "./planner/plan-state";

export type PlanLinkStartResult =
  | { goal: GoalView; status: "created" | "owner" }
  | { refusals: GoalRefusal[]; status: "refused" }
  | { status: "invalidReference" | "notFound" | "titleRequired" | "unauthorized" };

async function getOwnGoalView({ goalId, userId }: { goalId: string; userId: string }) {
  const [goal, activeGoalId] = await Promise.all([
    prisma.goal.findUniqueOrThrow({ where: { id: goalId } }),
    findActiveGoalId(userId),
  ]);

  const [view] = await loadGoalViews({ activeGoalId, goals: [goal] });
  return view;
}

/** A time the learner chose answers setup's time question; without one, setup asks it. */
function readStartTime(dailyMinutes: number | undefined): {
  dailyMinutes: number;
  details: Record<string, string[]>;
} {
  return dailyMinutes === undefined
    ? { dailyMinutes: DEFAULT_DAILY_MINUTES, details: {} }
    : { dailyMinutes, details: { answered: ["schedule"] } };
}

async function readLinkedGraph(source: NonNullable<Awaited<ReturnType<typeof loadLinkedPlan>>>) {
  const [graph, blueprint] = await Promise.all([
    keepPublicGraph(joinOptionSkills(parsePlanGraph(source.graph))),
    source.goal.examBlueprint?.visibility === "public"
      ? prisma.examBlueprint.findUnique({ where: { id: source.goal.examBlueprint.id } })
      : null,
  ]);

  if (!blueprint) {
    return graph;
  }

  const { graph: pruned } = await prunePlanNoticeGraph({
    graph,
    subjects: toExamOutline(blueprint).subjects,
  });

  return pruned;
}

/**
 * Copies only the plan's structure: the owner's answers, dates, pace and progress stay theirs.
 * Guests can start one too.
 */
export async function startGoalFromPlanLink({
  input,
  planId,
}: {
  input: PlanLinkStartInput;
  planId: string;
}): Promise<PlanLinkStartResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  // A rebuild can publish a new graph and audience while the link is being opened.
  const source = isUuid(planId)
    ? await prisma.$transaction((db) => loadLinkedPlan({ db, planId }), {
        isolationLevel: "RepeatableRead",
      })
    : null;

  if (!source) {
    return { status: "notFound" };
  }

  if (source.goal.userId === session.user.id) {
    const goal = await getOwnGoalView({ goalId: source.goal.id, userId: session.user.id });
    return goal ? { goal, status: "owner" } : { status: "notFound" };
  }

  const subject = getLinkSubject(source.goal);
  const title = input.title ?? subject?.title;

  if (!title) {
    return { status: "titleRequired" };
  }

  const time = readStartTime(input.dailyMinutes);

  const created = await createGoals(
    {
      dailyMinutes: time.dailyMinutes,
      goals: [
        {
          details: time.details,
          examBlueprintId:
            source.goal.examBlueprint?.visibility === "public"
              ? source.goal.examBlueprint.id
              : undefined,
          kind: source.goal.kind,
          language: source.goal.language,
          primaryCourseId:
            source.goal.primaryCourse?.visibility === "public"
              ? source.goal.primaryCourse.id
              : undefined,
          prompt: title,
          targetDate: input.targetDate,
          targetLanguage: source.goal.targetLanguage ?? undefined,
          title,
        },
      ],
      studyDays: input.studyDays,
      studyTime: input.studyTime,
      timeZone: input.timeZone,
    },
    { keptReading: { subjectIsDiscipline: source.goal.subjectIsDiscipline } },
  );

  if (created.status === "refused") {
    return { refusals: created.refused, status: "refused" };
  }

  if (created.status !== "created" || !created.goals[0]) {
    return {
      status:
        created.status === "created" || created.status === "dayTooShort"
          ? "notFound"
          : created.status,
    };
  }

  const [goal] = created.goals;

  // The learner goes from the link straight to this plan's page, so no reveal is owed.
  await prisma.goal.update({ data: { planRevealedAt: new Date() }, where: { id: goal.id } });

  await createGoalPlan({
    fromPlanLink: { audience: source.goal.audience },
    goalId: goal.id,
    graph: await readLinkedGraph(source),
  });

  return {
    goal: (await getOwnGoalView({ goalId: goal.id, userId: session.user.id })) ?? goal,
    status: "created",
  };
}
