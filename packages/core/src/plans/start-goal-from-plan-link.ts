import { prisma } from "@zoonk/db";
import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { findActiveGoalId, loadGoalViews } from "../goals/_utils/goal-view";
import { type GoalRefusal, createPathGoals } from "../goals/create-goals";
import { type GoalDraft, type GoalPathView, type GoalView } from "../goals/goal-contract";
import { toExamOutline } from "../library/curriculum/exam-curriculum-outline";
import { prunePlanNoticeGraph } from "../library/curriculum/prune-plan-notice-graph";
import { ensureGoalExamWords } from "../library/exams/words/ensure-exam-words";
import { loadLearnerBlueprint } from "../library/exams/words/learner-exam";
import { getSession } from "../users/get-session";
import { getLinkSubject, keepPublicGraph, loadLinkedPlan } from "./_utils/linked-plan";
import { createGoalPath } from "./create-goal-plan";
import { joinOptionSkills } from "./path/option-skills";
import { parsePlanGraph } from "./path/plan-state";
import { type PathLinkStartInput, pathLinkStartInputSchema } from "./plan-link-contract";

type PlanLinkStartResult<View = GoalView> =
  | { goal: View; status: "created" | "owner" }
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

async function readLinkedGraph(source: NonNullable<Awaited<ReturnType<typeof loadLinkedPlan>>>) {
  const [graph, blueprint] = await Promise.all([
    keepPublicGraph(joinOptionSkills(parsePlanGraph(source.graph))),
    source.goal.examBlueprint?.visibility === "public"
      ? loadLearnerBlueprint({
          examBlueprintId: source.goal.examBlueprint.id,
          language: source.goal.language,
          wording: "store",
        })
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

async function loadWordedLinkedPlan(planId: string, userId: string) {
  if (!isUuid(planId)) {
    return null;
  }

  // A rebuild can publish a new graph and audience while the link is being opened.
  const read = () =>
    prisma.$transaction((db) => loadLinkedPlan({ db, planId }), {
      isolationLevel: "RepeatableRead",
    });

  const source = await read();
  const exam = source?.goal.examBlueprint;

  if (!source || source.goal.userId === userId || exam?.visibility !== "public") {
    return source;
  }

  await ensureGoalExamWords({ examBlueprintId: exam.id, language: source.goal.language });
  return read();
}

/**
 * Copies only the plan's structure: the owner's answers, dates, pace and progress stay theirs.
 * Guests can start one too.
 */
export type PathLinkStartResult = PlanLinkStartResult<GoalPathView> | { status: "notExam" };

function createLinkedGoal({
  input,
  source,
  title,
}: {
  input: PathLinkStartInput;
  source: NonNullable<Awaited<ReturnType<typeof loadLinkedPlan>>>;
  title: string;
}) {
  const draft: GoalDraft = {
    examBlueprintId:
      source.goal.examBlueprint?.visibility === "public" ? source.goal.examBlueprint.id : undefined,
    kind: source.goal.kind,
    language: source.goal.language,
    primaryCourseId:
      source.goal.primaryCourse?.visibility === "public" ? source.goal.primaryCourse.id : undefined,
    prompt: title,
    targetDate: input.targetDate,
    targetLanguage: source.goal.targetLanguage ?? undefined,
    title,
  };

  const origin = { keptReading: { subjectIsDiscipline: source.goal.subjectIsDiscipline } };
  return createPathGoals({ goals: [draft], timeZone: input.timeZone }, origin);
}

async function startLinkedGoal({
  input,
  planId,
}: {
  input: PathLinkStartInput;
  planId: string;
}): Promise<PathLinkStartResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const source = await loadWordedLinkedPlan(planId, session.user.id);

  if (!source) {
    return { status: "notFound" };
  }

  if (source.goal.userId === session.user.id) {
    const goal = await getOwnGoalView({ goalId: source.goal.id, userId: session.user.id });

    return goal ? { goal, status: "owner" } : { status: "notFound" };
  }

  const subject = await getLinkSubject(source.goal);
  const title = input.title ?? subject?.title;

  if (!title) {
    return { status: "titleRequired" };
  }

  if (input.targetDate !== undefined && source.goal.kind !== "exam") {
    return { status: "notExam" };
  }

  const created = await createLinkedGoal({ input, source, title });

  if (created.status === "refused") {
    return { refusals: created.refused, status: "refused" };
  }

  if (created.status !== "created" || !created.goals[0]) {
    return { status: created.status === "created" ? "notFound" : created.status };
  }

  const [goal] = created.goals;

  // The learner goes from the link straight to this plan's page, so no reveal is owed.
  await prisma.goal.update({ data: { planRevealedAt: new Date() }, where: { id: goal.id } });

  await createGoalPath({
    fromPlanLink: { audience: source.goal.audience },
    goalId: goal.id,
    graph: await readLinkedGraph(source),
  });

  const view = await getOwnGoalView({ goalId: goal.id, userId: session.user.id });
  const resolved = view ?? goal;

  return { goal: resolved, status: "created" };
}

export function startGoalFromPathLink({
  input,
  planId,
}: {
  input: PathLinkStartInput;
  planId: string;
}): Promise<PathLinkStartResult> {
  const parsed = pathLinkStartInputSchema.safeParse(input);

  return parsed.success
    ? startLinkedGoal({ input: parsed.data, planId })
    : Promise.resolve({ status: "invalidReference" });
}
