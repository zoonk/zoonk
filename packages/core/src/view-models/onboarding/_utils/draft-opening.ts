import "server-only";
import { type OnboardingDraft, prisma } from "@zoonk/db";
import { getCountryDetails } from "../../../goals/_utils/goal-content-country";
import { findOpening } from "../../../goals/find-opening";
import { findBankRow, readBank } from "../../../language/level-test/_utils/level-test-bank";
import { LANGUAGE_LEVEL_TEST_OFFER } from "../../../language/level-test/level-test-contract";
import { readLearningProfile } from "../../../learner/facts/learning-profile";
import { readProfileQuestionState } from "../../../learner/facts/profile-questions";
import { findLearningProfileView } from "../../../profile/_utils/learning-profile-view";
import { getStateProfileSteps } from "../../../profile/questions/_utils/profile-question-state";
import { type DraftOpening } from "../draft-opening-contract";
import { type GoalUnderstandingView, type UnderstoodGoalView } from "../onboarding-contract";
import { type OnboardingGuide, toOnboardingGuide } from "../onboarding-guide-contract";
import { getPathOnboardingSteps, isRequiredStep } from "../onboarding-steps";
import { countGuideQuestions, getPreparationMinutes } from "./onboarding-guide";

const NO_OPENING: DraftOpening = { guide: null, opening: null };

function toCreatedDetails({
  breadth,
  contentCountry,
  countryDependent,
  draft,
}: UnderstoodGoalView) {
  const details = draft.details ?? {};

  return {
    ...details,
    ...getCountryDetails(
      {
        contentCountry: contentCountry?.code ?? null,
        countryDependent: countryDependent ?? null,
        source: contentCountry?.source ?? "default",
      },
      details,
    ),
    ...(breadth && { breadth }),
  };
}

async function readTestMinutes({
  language,
  targetLanguage,
}: UnderstoodGoalView["draft"]): Promise<number | null> {
  const bank = targetLanguage ? readBank(await findBankRow({ language, targetLanguage })) : null;
  return bank && LANGUAGE_LEVEL_TEST_OFFER.estimatedMinutes;
}

async function readDraftGuide({
  details,
  draft,
  found,
  userId,
}: {
  details: Record<string, unknown>;
  draft: UnderstoodGoalView["draft"];
  found: Awaited<ReturnType<typeof findOpening>>;
  userId: string;
}): Promise<OnboardingGuide> {
  const [profile, profileState, earlierGoals, testMinutes] = await Promise.all([
    findLearningProfileView({ knownProfile: readLearningProfile(userId), userId }),
    readProfileQuestionState(userId),
    prisma.goal.count({ where: { kind: { not: "explain" }, userId } }),
    draft.kind === "language" ? readTestMinutes(draft) : null,
  ]);

  const created = { details, kind: draft.kind, planRevealedAt: null, replacesGoalId: null };
  const goal = { ...created, targetDate: draft.targetDate ?? null };

  const steps = getPathOnboardingSteps({
    goal,
    profile: { hasBuddy: profile.buddy.picked, hasEarlierGoals: earlierGoals > 0 },
    profileSteps: getStateProfileSteps({
      goal: { ...created, details: draft.details ?? {}, language: draft.language },
      state: profileState,
    }),
  });

  const required = steps.filter((step) => isRequiredStep({ goal, step }));
  const counts = countGuideQuestions({ required, steps });
  const ready = found?.ready === true;

  return toOnboardingGuide({
    ...counts,
    firstGoal: earlierGoals === 0,
    goalAnswers: [],
    lesson: {
      preparationMinutes: ready ? null : getPreparationMinutes(draft),
      state: ready ? "ready" : "writing",
      title: found?.lesson.title ?? null,
    },
    personalized: counts.planQuestions + counts.aboutYouQuestions === 0,
    planRevealed: false,
    questionsLater: false,
    requiredLeft: required.length > 0,
    testMinutes: steps.includes("placement") ? testMinutes : null,
  });
}

/** Null for a card with several goals, and once the goal exists, whose own setup says it. */
export async function readDraftOpening({
  draft: { sourceIds, userId },
  goalId,
  understanding,
}: {
  draft: Pick<OnboardingDraft, "sourceIds" | "userId">;
  goalId: string | null;
  understanding: GoalUnderstandingView | null;
}): Promise<DraftOpening> {
  if (goalId || understanding?.status !== "goals" || understanding.goals.length > 1) {
    return NO_OPENING;
  }

  const [goal] = understanding.goals;

  if (!goal) {
    return NO_OPENING;
  }

  const { draft } = goal;
  const details = toCreatedDetails(goal);

  const found = await findOpening({
    audience: null,
    contentCountry: goal.contentCountry?.code ?? draft.contentCountry ?? null,
    details,
    hasMaterial: sourceIds.length > 0,
    kind: draft.kind,
    language: draft.language,
    primaryCourseId: null,
    productId: null,
    targetLanguage: draft.targetLanguage ?? null,
    title: draft.title,
    userId,
  });

  const guide = await readDraftGuide({ details, draft, found, userId });

  if (!found?.ready) {
    return { guide, opening: null };
  }

  const { id, minutes, title } = found.lesson;

  return { guide, opening: { lessonId: id, minutes, title } };
}
