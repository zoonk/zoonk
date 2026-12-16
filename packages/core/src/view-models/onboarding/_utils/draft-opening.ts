import "server-only";
import { type GoalKind, type OnboardingDraft, prisma } from "@zoonk/db";
import { MS_PER_MINUTE, MS_PER_SECOND } from "@zoonk/utils/date";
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
import { getPathOnboardingSteps } from "../onboarding-steps";

const NO_OPENING: DraftOpening = { opening: null, preparationMinutes: null, tailor: null };

/** Production medians from confirming a goal to starting its first lesson (December 2026). */
const PREPARATION_MINUTES = { language: 1, learn: 2 } as const;
const EXAM_PREPARATION_MINUTES = { noticeRead: 3, noticeUnread: 4 } as const;

/** Production's median answer takes 6 to 12 seconds, by question. */
const SECONDS_PER_QUESTION = 10;

function getPreparationMinutes({
  examBlueprintId,
  kind,
}: {
  examBlueprintId?: string;
  kind: GoalKind;
}): number | null {
  switch (kind) {
    case "exam":
      return examBlueprintId
        ? EXAM_PREPARATION_MINUTES.noticeRead
        : EXAM_PREPARATION_MINUTES.noticeUnread;
    case "language":
    case "learn":
      return PREPARATION_MINUTES[kind];
    case "explain":
      return null;
    default:
      return kind satisfies never;
  }
}

/** The details creating the card's goal saves, which decide its start and its questions. */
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

async function readTailor({
  details,
  draft,
  userId,
}: {
  details: Record<string, unknown>;
  draft: UnderstoodGoalView["draft"];
  userId: string;
}): Promise<DraftOpening["tailor"]> {
  const [profile, profileState, earlierGoals, testMinutes] = await Promise.all([
    findLearningProfileView({ knownProfile: readLearningProfile(userId), userId }),
    readProfileQuestionState(userId),
    prisma.goal.count({ where: { userId } }),
    draft.kind === "language" ? readTestMinutes(draft) : null,
  ]);

  const created = { details, kind: draft.kind, planRevealedAt: null, replacesGoalId: null };

  const steps = getPathOnboardingSteps({
    goal: { ...created, targetDate: draft.targetDate ?? null },
    profile: { hasBuddy: profile.buddy.picked, hasEarlierGoals: earlierGoals > 0 },
    profileSteps: getStateProfileSteps({
      goal: { ...created, details: draft.details ?? {}, language: draft.language },
      state: profileState,
    }),
  });

  const offeredMinutes = steps.includes("placement") ? testMinutes : null;
  const questions = steps.filter((step) => step !== "placement" && step !== "plan").length;

  const answering = Math.ceil((questions * SECONDS_PER_QUESTION * MS_PER_SECOND) / MS_PER_MINUTE);

  return { minutes: answering + (offeredMinutes ?? 0), questions, testMinutes: offeredMinutes };
}

/**
 * How a card's goal can start. Null for a card with several goals, whose main goal leads as before,
 * and once the goal exists, whose own setup says it.
 */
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

  const preparationMinutes = getPreparationMinutes(draft);

  if (!found?.ready) {
    return { ...NO_OPENING, preparationMinutes };
  }

  const { id, minutes, title } = found.lesson;

  return {
    opening: { lessonId: id, minutes, title },
    preparationMinutes,
    tailor: await readTailor({ details, draft, userId }),
  };
}
