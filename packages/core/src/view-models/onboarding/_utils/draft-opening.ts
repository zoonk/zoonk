import "server-only";
import { type OnboardingDraft, and, countRows, listOf, prisma } from "@zoonk/db";
import { getContentLocale } from "@zoonk/utils/locale";
import { getCountryDetails } from "../../../goals/_utils/goal-content-country";
import { findOpening } from "../../../goals/find-opening";
import { NO_PLACEMENT } from "../../../goals/instrument-level";
import { readLearningProfile } from "../../../learner/facts/learning-profile";
import { readProfileQuestionState } from "../../../learner/facts/profile-questions";
import { buildInstrumentCourse } from "../../../library/instruments/instrument-course-content";
import { type InstrumentId } from "../../../library/instruments/play-contract";
import { findLearningProfileView } from "../../../profile/_utils/learning-profile-view";
import { getStateProfileSteps } from "../../../profile/questions/_utils/profile-question-state";
import { type DraftOpening } from "../draft-opening-contract";
import { type GoalUnderstandingView, type UnderstoodGoalView } from "../onboarding-contract";
import { type OnboardingGuide, toOnboardingGuide } from "../onboarding-guide-contract";
import { getPathOnboardingSteps, isRequiredStep } from "../onboarding-steps";
import { readLevelTestMinutes } from "./level-test-minutes";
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

/**
 * An instrument's lesson 1 is ready before anyone starts it: confirming the card writes a course
 * nobody has started in this language yet, so only its row can be missing here.
 */
async function readInstrumentStart({
  instrument,
  language,
}: Pick<UnderstoodGoalView["draft"], "language"> & { instrument: InstrumentId }) {
  const locale = getContentLocale(language);
  const content = locale && buildInstrumentCourse({ instrument, language: locale });

  const course =
    locale &&
    (await prisma.orm.public.Course.where({ instrument, language: locale }).select("id").first());

  return {
    courseId: course?.id ?? null,
    firstLesson: content?.chapters[0]?.lessons[0]?.title ?? null,
  };
}

async function readDraftGuide({
  details,
  draft,
  found,
  instrumentLesson,
  userId,
}: {
  details: Record<string, unknown>;
  draft: UnderstoodGoalView["draft"];
  found: Awaited<ReturnType<typeof findOpening>>;
  instrumentLesson: string | null;
  userId: string;
}): Promise<OnboardingGuide> {
  const [profile, profileState, earlierGoals] = await Promise.all([
    findLearningProfileView({ knownProfile: readLearningProfile(userId), userId }),
    readProfileQuestionState(userId),
    countRows(
      prisma.orm.public.Goal.where((row) => and(row.kind.neq("explain"), row.userId.eq(userId))),
    ),
  ]);

  const created = { details, kind: draft.kind, planRevealedAt: null, replacesGoalId: null };
  const goal = { ...created, targetDate: draft.targetDate ?? null };

  const steps = getPathOnboardingSteps({
    goal,
    profile: { hasBuddy: profile.buddy.picked, hasEarlierGoals: earlierGoals > 0 },
    profileSteps: draft.instrument
      ? []
      : getStateProfileSteps({
          goal: { ...created, details: draft.details ?? {}, language: draft.language },
          state: profileState,
        }),
  });

  const required = steps.filter((step) => isRequiredStep({ goal, step }));
  const counts = countGuideQuestions({ required, steps });
  const ready = found?.ready === true || instrumentLesson !== null;

  return toOnboardingGuide({
    ...counts,
    firstGoal: earlierGoals === 0,
    goalAnswers: [],
    lesson: {
      preparationMinutes: ready ? null : getPreparationMinutes(draft),
      state: ready ? "ready" : "writing",
      title: found?.lesson.title ?? instrumentLesson,
    },
    personalized: counts.planQuestions + counts.aboutYouQuestions === 0,
    planRevealed: false,
    questionsLater: false,
    requiredLeft: required.length > 0,
    testMinutes: readLevelTestMinutes({ goal: draft, steps }),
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

  const start = draft.instrument
    ? await readInstrumentStart({ instrument: draft.instrument, language: draft.language })
    : null;

  const details = {
    ...toCreatedDetails(goal),
    ...(start && { courseStart: { chapterId: null }, ...NO_PLACEMENT }),
  };

  const found = await findOpening({
    audience: null,
    contentCountry: goal.contentCountry?.code ?? draft.contentCountry ?? null,
    details,
    hasMaterial: listOf(sourceIds).length > 0,
    kind: draft.kind,
    language: draft.language,
    primaryCourseId: start?.courseId ?? null,
    productId: null,
    targetLanguage: draft.targetLanguage ?? null,
    title: draft.title,
    userId,
  });

  const guide = await readDraftGuide({
    details,
    draft,
    found,
    instrumentLesson: start?.firstLesson ?? null,
    userId,
  });

  if (!found?.ready) {
    return { guide, opening: null };
  }

  const { id, minutes, title } = found.lesson;

  return { guide, opening: { lessonId: id, minutes, title } };
}
