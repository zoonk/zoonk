import "server-only";
import { cacheTag } from "next/cache";
import { getLearnerModelCacheTag, getUserSubscriptionCacheTag } from "../../cache/tags";
import { readExamPicks, toChosenStructure } from "../../exams/choices/exam-choices";
import { loadGoalScoreEstimate } from "../../exams/estimates/load-goal-estimate";
import { loadGoalWrittenProjection } from "../../exams/estimates/load-goal-written-projection";
import { type OwnedGoal } from "../../learner/_utils/owned-goal";
import { readPreparationInputs } from "../../learner/facts/preparation-inputs";
import { readSavedPlan } from "../../learner/facts/saved-plan";
import { getOwnedGoal } from "../../learner/get-owned-goal";
import { countSkillStates } from "../../learner/mastery-state";
import { readLearnerExamBlueprint } from "../../library/exams/read-exam-blueprint";
import { readLearnerExamContent } from "../../library/exams/words/learner-exam";
import { getRequestProgressDateContext } from "../../progress/get-request-date-context";
import { getAreaPreparations } from "../area-preparation";
import { type PathGoalPreparationResult } from "../get-goal-preparation";
import { measurePreparation } from "../section-preparation";

const PREPARATION_ACTIVITY = {
  fullReviews: "fullReview",
  mockExams: "mockExam",
  weeklyChallenges: "trickster",
} as const;

export async function loadGoalPreparation({
  goalId,
}: {
  goalId: string;
}): Promise<PathGoalPreparationResult> {
  const [owned, dateContext] = await Promise.all([
    getOwnedGoal(goalId),
    getRequestProgressDateContext(),
  ]);

  if (owned.status !== "ready") {
    return owned;
  }

  return loadOwnedGoalPreparation({ dateContext, owned });
}

export async function loadOwnedGoalPreparation({
  dateContext: { currentInstant: now },
  owned,
}: {
  dateContext: Awaited<ReturnType<typeof getRequestProgressDateContext>>;
  owned: Extract<OwnedGoal, { status: "ready" }>;
}): Promise<PathGoalPreparationResult> {
  if (owned.goal.kind === "explain") {
    return { status: "notFound" };
  }

  cacheTag(getLearnerModelCacheTag(owned.userId), getUserSubscriptionCacheTag(owned.userId));

  const { goal, userId } = owned;
  const goalId = goal.id;

  const [inputs, savedPlan, blueprint] = await Promise.all([
    readPreparationInputs(userId, goalId),
    readSavedPlan(userId, goalId),
    goal.examBlueprintId
      ? readLearnerExamBlueprint({ blueprintId: goal.examBlueprintId, language: goal.language })
      : null,
  ]);

  const { components, sections, stage, value } = measurePreparation({ ...inputs, asOf: now });
  const areas = getAreaPreparations({ ...inputs, now });

  const structure = blueprint
    ? toChosenStructure({
        includePendingWriting: true,
        picks: readExamPicks(savedPlan?.settings),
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

  return {
    preparation: {
      ...preparation,
      areas: areas.areas.map(({ weekGain: _weekGain, ...area }) => area),
    },
    status: "ready",
  };
}
