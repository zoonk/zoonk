import { prisma } from "@zoonk/db";
import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { findActiveGoalId, loadGoalViews, toGoalPathView } from "../goals/_utils/goal-view";
import { type GoalRefusal, createGoals, createPathGoals } from "../goals/create-goals";
import { type GoalDraft, type GoalPathView, type GoalView } from "../goals/goal-contract";
import { toExamOutline } from "../library/curriculum/exam-curriculum-outline";
import { prunePlanNoticeGraph } from "../library/curriculum/prune-plan-notice-graph";
import { ensureGoalExamWords } from "../library/exams/words/ensure-exam-words";
import { loadLearnerBlueprint } from "../library/exams/words/learner-exam";
import { getSession } from "../users/get-session";
import { getLinkSubject, keepPublicGraph, loadLinkedPlan } from "./_utils/linked-plan";
import { createGoalPath, createGoalPlan } from "./create-goal-plan";
import { DEFAULT_DAILY_MINUTES } from "./daily-minutes";
import {
  type PathLinkStartInput,
  type PlanLinkStartInput,
  pathLinkStartInputSchema,
} from "./plan-link-contract";
import { joinOptionSkills } from "./planner/option-skills";
import { parsePlanGraph } from "./planner/plan-state";

export type PlanLinkStartResult<View = GoalView> =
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
  ordered,
  source,
  title,
}: {
  input: PlanLinkStartInput;
  ordered: boolean;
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
  const time = ordered ? null : readStartTime(input.dailyMinutes);

  return time
    ? createGoals(
        {
          dailyMinutes: time.dailyMinutes,
          goals: [{ ...draft, details: time.details }],
          studyDays: input.studyDays,
          studyTime: input.studyTime,
          timeZone: input.timeZone,
        },
        origin,
      )
    : createPathGoals({ goals: [draft], timeZone: input.timeZone }, origin);
}

function forLayout(goal: GoalView, ordered: boolean) {
  return ordered ? toGoalPathView(goal) : goal;
}

function startLinkedGoal(request: {
  input: PlanLinkStartInput;
  ordered: false;
  planId: string;
}): Promise<PlanLinkStartResult>;

function startLinkedGoal(request: {
  input: PathLinkStartInput;
  ordered: true;
  planId: string;
}): Promise<PathLinkStartResult>;

async function startLinkedGoal({
  input,
  ordered,
  planId,
}: {
  input: PlanLinkStartInput;
  ordered: boolean;
  planId: string;
}): Promise<PlanLinkStartResult<GoalView | GoalPathView> | { status: "notExam" }> {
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

    return goal ? { goal: forLayout(goal, ordered), status: "owner" } : { status: "notFound" };
  }

  const subject = await getLinkSubject(source.goal);
  const title = input.title ?? subject?.title;

  if (!title) {
    return { status: "titleRequired" };
  }

  if (ordered && input.targetDate !== undefined && source.goal.kind !== "exam") {
    return { status: "notExam" };
  }

  const created = await createLinkedGoal({ input, ordered, source, title });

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

  const create = ordered ? createGoalPath : createGoalPlan;

  await create({
    fromPlanLink: { audience: source.goal.audience },
    goalId: goal.id,
    graph: await readLinkedGraph(source),
  });

  const view = await getOwnGoalView({ goalId: goal.id, userId: session.user.id });
  const resolved = view ? forLayout(view, ordered) : goal;

  return { goal: resolved, status: "created" };
}

export function startGoalFromPlanLink(request: {
  input: PlanLinkStartInput;
  planId: string;
}): Promise<PlanLinkStartResult> {
  return startLinkedGoal({ ...request, ordered: false });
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
    ? startLinkedGoal({ input: parsed.data, ordered: true, planId })
    : Promise.resolve({ status: "invalidReference" });
}
