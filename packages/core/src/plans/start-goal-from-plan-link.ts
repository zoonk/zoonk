import { db, foundRow } from "@zoonk/db";
import { getContentLocale } from "@zoonk/utils/locale";
import "server-only";
import { findActiveGoalId, loadGoalViews } from "../goals/_utils/goal-view";
import { type GoalRefusal, createPathGoals } from "../goals/create-goals";
import { type GoalDraft, type GoalPathView, type GoalView } from "../goals/goal-contract";
import { findInstrumentChoice } from "../goals/match-instrument";
import { instrumentIdSchema } from "../library/instruments/play-contract";
import { withOnboardingMissions } from "../onboarding-missions/with-onboarding-missions";
import { getSession } from "../users/get-session";
import { getLinkSubject, type loadLinkedPlan } from "./_utils/linked-plan";
import { copyLinkedPlan, loadWordedLinkedPlan } from "./copy-linked-plan";
import { type PathLinkStartInput, pathLinkStartInputSchema } from "./plan-link-contract";

type PlanLinkStartResult<View = GoalView> =
  | { goal: View; status: "created" | "existing" | "owner" }
  | { refusals: GoalRefusal[]; status: "refused" }
  | { status: "invalidReference" | "notFound" | "titleRequired" | "unauthorized" };

async function getOwnGoalView({ goalId, userId }: { goalId: string; userId: string }) {
  const [goal, activeGoalId] = await Promise.all([
    db.query.goals.findFirst({ where: { id: goalId } }).then(foundRow),
    findActiveGoalId(userId),
  ]);

  const [view] = await loadGoalViews({ activeGoalId, goals: [goal] });
  return view;
}

/**
 * Copies only the plan's structure: the owner's answers, dates, pace and progress stay theirs.
 * Guests can start one too.
 */
export type PathLinkStartResult = PlanLinkStartResult<GoalPathView> | { status: "notExam" };

function createLinkedGoal({
  input,
  planId,
  source,
  title,
}: {
  input: PathLinkStartInput;
  planId: string;
  source: NonNullable<Awaited<ReturnType<typeof loadLinkedPlan>>>;
  title: string;
}) {
  const { primaryCourse } = source.goal;
  const course = primaryCourse?.visibility === "public" ? primaryCourse : null;
  const instrument = instrumentIdSchema.safeParse(course?.instrument).data;
  const ownLanguage = instrument && input.language ? getContentLocale(input.language) : null;
  const language = ownLanguage ?? source.goal.language;
  const instrumentName = findInstrumentChoice({ id: instrument ?? null, language })?.name;
  const goalTitle = input.title ?? instrumentName ?? title;

  const draft: GoalDraft = {
    examBlueprintId:
      source.goal.examBlueprint?.visibility === "public" ? source.goal.examBlueprint.id : undefined,
    kind: source.goal.kind,
    language,
    ...(instrument ? { instrument } : { primaryCourseId: course?.id }),
    prompt: goalTitle,
    targetDate: input.targetDate,
    targetLanguage: source.goal.targetLanguage ?? undefined,
    title: goalTitle,
  };

  const origin = {
    keptReading: { subjectIsDiscipline: source.goal.subjectIsDiscipline },
    sourcePlanId: planId,
  };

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

  const created = await createLinkedGoal({ input, planId, source, title });

  if (created.status === "refused") {
    return { refusals: created.refused, status: "refused" };
  }

  if (created.status !== "created" && created.status !== "existing") {
    return { status: created.status };
  }

  const goalId = created.status === "existing" ? created.goalId : created.goals[0]?.id;

  if (!goalId) {
    return { status: "notFound" };
  }

  await copyLinkedPlan(goalId);

  const goal = await getOwnGoalView({ goalId, userId: session.user.id });
  return goal ? { goal, status: created.status } : { status: "notFound" };
}

export function startGoalFromPathLink({
  input,
  planId,
}: {
  input: PathLinkStartInput;
  planId: string;
}) {
  const parsed = pathLinkStartInputSchema.safeParse(input);

  return withOnboardingMissions({
    done: ["created", "existing", "owner"],
    write: (): Promise<PathLinkStartResult> =>
      parsed.success
        ? startLinkedGoal({ input: parsed.data, planId })
        : Promise.resolve({ status: "invalidReference" }),
  });
}
