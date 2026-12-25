import "server-only";
import { cacheTag } from "next/cache";
import { getLearnerModelCacheTag, getUserSubscriptionCacheTag } from "../../cache/tags";
import { readExamPicks, toChosenStructure } from "../../exams/choices/exam-choices";
import { loadGoalEstimates } from "../../exams/estimates/load-goal-estimates";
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
  const [owned, { currentInstant: now }] = await Promise.all([
    getOwnedGoal(goalId),
    getRequestProgressDateContext(),
  ]);

  if (owned.status !== "ready") {
    return owned;
  }

  if (owned.goal.kind === "explain") {
    return { status: "notFound" };
  }

  cacheTag(getLearnerModelCacheTag(owned.userId), getUserSubscriptionCacheTag(owned.userId));

  const { goal, userId } = owned;

  const [inputs, savedPlan, blueprint] = await Promise.all([
    readPreparationInputs(userId, goal.id),
    readSavedPlan(userId, goal.id),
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

  const { estimatedScore, writtenProjection } =
    inputs.testKind === "weeklyChallenges"
      ? { estimatedScore: null, writtenProjection: null }
      : await loadGoalEstimates({
          blueprint,
          examPart: inputs.examPart,
          goal,
          ledgerMocks: inputs.mockResults,
          structure,
          userId,
        });

  return {
    preparation: {
      areas: areas.areas,
      components: {
        ...components,
        mocks: { ...components.mocks, activity: PREPARATION_ACTIVITY[components.mocks.kind] },
      },
      estimatedScore,
      estimatesScore: inputs.testKind !== "weeklyChallenges" && !inputs.examPart,
      goalId: goal.id,
      sections,
      skills: countSkillStates(inputs.skills),
      stage,
      value,
      weakestAreaId: areas.weakestAreaId,
      ...(writtenProjection && { writtenProjection }),
    },
    status: "ready",
  };
}
