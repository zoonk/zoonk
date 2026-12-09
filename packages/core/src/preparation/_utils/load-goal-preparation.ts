import "server-only";
import { MS_PER_WEEK } from "@zoonk/utils/date";
import { getDateInTimeZone, isValidTimeZone } from "@zoonk/utils/time-zone";
import { cacheTag } from "next/cache";
import { getLearnerModelCacheTag, getUserSubscriptionCacheTag } from "../../cache/tags";
import { arePhaseChallengesRequired } from "../../checkpoints/_utils/phase-challenge-access";
import { readExamPicks, toChosenStructure } from "../../exams/choices/exam-choices";
import { loadGoalScoreEstimate } from "../../exams/estimates/load-goal-estimate";
import { loadGoalWrittenProjection } from "../../exams/estimates/load-goal-written-projection";
import { getStartOfLocalDay } from "../../learner/_utils/local-time";
import { type OwnedGoal } from "../../learner/_utils/owned-goal";
import { readCatchUpItems } from "../../learner/facts/catch-up-items";
import { readPreparationInputs } from "../../learner/facts/preparation-inputs";
import { type SavedPlan, readSavedPlan } from "../../learner/facts/saved-plan";
import { readActiveSubscription } from "../../learner/facts/subscription";
import { getOwnedGoal } from "../../learner/get-owned-goal";
import { countSkillStates } from "../../learner/mastery-state";
import { readLearnerExamBlueprint } from "../../library/exams/read-exam-blueprint";
import { readLearnerExamContent } from "../../library/exams/words/learner-exam";
import { type PlanReadContext } from "../../plans/_utils/plan-read-projection";
import { getStartOfWeek } from "../../plans/planner/plan-calendar";
import { parsePlanPhases } from "../../plans/planner/plan-state";
import { getRequestProgressDateContext } from "../../progress/get-request-date-context";
import { getAreaPreparations } from "../area-preparation";
import {
  type GoalPreparationResult,
  type PathGoalPreparationResult,
} from "../get-goal-preparation";
import { getMinutesPerItem, getPlanStatus } from "../plan-status";
import { measurePreparation } from "../section-preparation";

const PREPARATION_ACTIVITY = {
  fullReviews: "fullReview",
  mockExams: "mockExam",
  weeklyChallenges: "trickster",
} as const;

type SelectedPreparationPlan = Pick<
  PlanReadContext,
  "items" | "phases" | "plan" | "state" | "today"
> & { catchUp?: number };

function getStatusSchedule({
  savedPlan,
  selectedPlan,
}: {
  savedPlan: SavedPlan | null;
  selectedPlan?: SelectedPreparationPlan;
}) {
  if (selectedPlan) {
    const { items, phases, plan } = selectedPlan;
    return { estimateHours: plan.estimateHours, items, phases };
  }

  return {
    estimateHours: savedPlan?.estimateHours ?? null,
    items: savedPlan?.items ?? [],
    phases: parsePlanPhases(savedPlan?.phases),
  };
}

export function loadGoalPreparation(input: {
  goalId: string;
  ordered: true;
}): Promise<PathGoalPreparationResult>;
export function loadGoalPreparation(input: {
  goalId: string;
  ordered?: false;
  selectedPlan?: SelectedPreparationPlan;
}): Promise<GoalPreparationResult>;
export async function loadGoalPreparation({
  goalId,
  ordered = false,
  selectedPlan,
}: {
  goalId: string;
  ordered?: boolean;
  selectedPlan?: SelectedPreparationPlan;
}): Promise<GoalPreparationResult | PathGoalPreparationResult> {
  const [owned, dateContext] = await Promise.all([
    getOwnedGoal(goalId),
    getRequestProgressDateContext(),
  ]);

  if (owned.status !== "ready") {
    return owned;
  }

  return ordered
    ? loadOwnedGoalPreparation({ dateContext, ordered: true, owned })
    : loadOwnedGoalPreparation({ dateContext, owned, selectedPlan });
}

type OwnedPreparation = {
  dateContext: Awaited<ReturnType<typeof getRequestProgressDateContext>>;
  owned: Extract<OwnedGoal, { status: "ready" }>;
  selectedPlan?: SelectedPreparationPlan;
};

export function loadOwnedGoalPreparation(
  input: OwnedPreparation & { ordered: true },
): Promise<PathGoalPreparationResult>;
export function loadOwnedGoalPreparation(
  input: OwnedPreparation & { ordered?: false },
): Promise<GoalPreparationResult>;
export async function loadOwnedGoalPreparation({
  dateContext: { currentInstant: now, timeZone: requestTimeZone },
  ordered = false,
  owned,
  selectedPlan,
}: OwnedPreparation & { ordered?: boolean }): Promise<
  GoalPreparationResult | PathGoalPreparationResult
> {
  if (owned.goal.kind === "explain") {
    return { status: "notFound" };
  }

  cacheTag(getLearnerModelCacheTag(owned.userId), getUserSubscriptionCacheTag(owned.userId));

  const { goal, userId } = owned;
  const goalId = goal.id;

  const timeZone =
    goal.timezone && isValidTimeZone(goal.timezone) ? goal.timezone : requestTimeZone;

  const [inputs, savedPlan, blueprint] = await Promise.all([
    readPreparationInputs(userId, goalId),
    readSavedPlan(userId, goalId),
    goal.examBlueprintId
      ? readLearnerExamBlueprint({ blueprintId: goal.examBlueprintId, language: goal.language })
      : null,
  ]);

  const measure = (asOf: Date) => measurePreparation({ ...inputs, asOf });
  const { components, sections, stage, value } = measure(now);
  const weekAgo = ordered ? undefined : new Date(now.getTime() - MS_PER_WEEK);
  const areas = getAreaPreparations({ ...inputs, now, weekAgo });

  const structure = blueprint
    ? toChosenStructure({
        includePendingWriting: true,
        picks: readExamPicks(selectedPlan?.state.settings ?? savedPlan?.settings),
        structure: readLearnerExamContent(blueprint).structure,
      })
    : null;

  const [estimatedScore, writtenProjection] = await Promise.all([
    inputs.testKind === "weeklyChallenges"
      ? null
      : loadGoalScoreEstimate({
          blueprint,
          examPart: inputs.examPart,
          goal,
          ledgerMocks: inputs.mockResults,
        }),
    loadGoalWrittenProjection({ blueprint, examPart: inputs.examPart, goal, structure, userId }),
  ]);

  const preparation = {
    areas: areas.areas,
    components: {
      ...components,
      mocks: { ...components.mocks, activity: PREPARATION_ACTIVITY[components.mocks.kind] },
    },
    estimatedScore,
    goalId,
    sections,
    skills: countSkillStates(inputs.skills),
    stage,
    value,
    weakestAreaId: areas.weakestAreaId,
    ...(writtenProjection && { writtenProjection }),
  };

  if (ordered) {
    return {
      preparation: {
        ...preparation,
        areas: areas.areas.map(({ weekGain: _weekGain, ...area }) => area),
      },
      status: "ready",
    };
  }

  const today = selectedPlan?.today ?? getDateInTimeZone({ date: now, timeZone });
  const weekStart = getStartOfLocalDay({ localDate: getStartOfWeek(today), timeZone });

  const status = await loadCalendarStatus({
    goal,
    savedPlan,
    selectedPlan,
    studiesPastTarget: inputs.studiesPastTarget,
    today,
  });

  return {
    preparation: { ...preparation, status, weekGain: value - measure(weekStart).value },
    status: "ready",
  };
}

async function loadCalendarStatus({
  goal,
  savedPlan,
  selectedPlan,
  studiesPastTarget,
  today,
}: {
  goal: OwnedPreparation["owned"]["goal"];
  savedPlan: SavedPlan | null;
  selectedPlan?: SelectedPreparationPlan;
  studiesPastTarget: boolean;
  today: Date;
}) {
  const [catchUp, phaseChallengesRequired] = await Promise.all([
    selectedPlan?.catchUp === undefined ? readCatchUpItems(goal.userId, goal.id) : [],
    arePhaseChallengesRequired({
      goalKind: goal.kind,
      readSubscription: readActiveSubscription,
      userId: goal.userId,
    }),
  ]);

  const schedule = getStatusSchedule({ savedPlan, selectedPlan });

  return getPlanStatus({
    catchUp: selectedPlan?.catchUp ?? catchUp.length,

    goalKind: goal.kind,
    items: schedule.items,
    minutesPerItem: getMinutesPerItem({
      estimateHours: schedule.estimateHours,
      itemCount: schedule.items.length,
    }),
    phaseChallengesRequired,
    phases: schedule.phases,
    studiesPastTarget: selectedPlan
      ? goal.kind === "exam" && selectedPlan.state.settings.fullCourse
      : studiesPastTarget,
    targetDate: goal.targetDate,
    today,
  });
}
