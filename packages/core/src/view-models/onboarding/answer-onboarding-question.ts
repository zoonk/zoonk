import { type Goal, db, matching, tables } from "@zoonk/db";
import { type SupportedLocale } from "@zoonk/utils/locale";
import "server-only";
import { after } from "next/server";
import { trackLearnerEvents } from "../../analytics/track-learner-event";
import { trackOnboardingProgress } from "../../analytics/track-onboarding-progress";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import {
  getGoalsCacheTag,
  getLearnerModelCacheTag,
  getLearningProfileCacheTag,
} from "../../cache/tags";
import {
  type MoveLanguageGoalResult,
  moveLanguageGoalToExam,
} from "../../exams/move-language-goal";
import { oweGoalLessons } from "../../follow-ups/owe-goal-lessons";
import { type GoalPathView, type GoalView } from "../../goals/goal-contract";
import { findOwnedGoal } from "../../learner/_utils/owned-goal";
import { settleExamBackgroundPlacement } from "../../learner/placement/background-placement";
import { type OnboardingMissionsView } from "../../onboarding-missions/onboarding-missions-contract";
import { loadOnboardingMissionsView } from "../../onboarding-missions/onboarding-missions-view";
import { trackFinishedMissions } from "../../onboarding-missions/settle-onboarding-missions";
import { placeInstrumentLevel } from "../../plans/place-instrument-level";
import { refreshGoalPath } from "../../plans/refresh-goal-path";
import { updateLearningProfile } from "../../profile/update-learning-profile";
import { answerProfileOnboardingQuestion } from "./_utils/answer-profile-onboarding-question";
import { type GoalAnswerInput } from "./_utils/onboarding-answer-details";
import { readOnboardingPlacementEvent } from "./_utils/onboarding-placement-event";
import { saveAnswerInputs } from "./_utils/save-onboarding-answer";
import { type OnboardingAnswerInput } from "./onboarding-contract";
import { type PathOnboardingAnswerInput } from "./path-onboarding-contract";

/**
 * A saved answer says which goal onboarding goes on with: `movedTo` is the exam goal a language
 * goal moved to ("Pass a certificate" naming one it knows), null when the goal stays.
 */
export type OnboardingAnswerResult =
  | { movedTo: GoalView | null; status: "saved" }
  | { status: "invalid" }
  | { status: "memoryOff" }
  | { status: "consentRequired" }
  | { status: "notFound" }
  | { status: "unauthorized" };

function toMovedGoal(moved: MoveLanguageGoalResult) {
  return moved.status === "moved" || moved.status === "alreadyMoved" ? moved.goal : null;
}

function isCertificateAnswer(input: OnboardingAnswerInput): boolean {
  return input.question === "reason" && input.reason === "certificate";
}

/** The buddy belongs to the learner, not the goal, so it's saved on the profile. */
async function saveProfileAnswer(input: OnboardingAnswerInput): Promise<"invalid" | "saved"> {
  if (input.question !== "buddy") {
    return "saved";
  }

  const result = await updateLearningProfile({ buddy: input.buddy });
  return result.status === "updated" ? "saved" : "invalid";
}

function trackAnswer({
  goal,
  input,
  changed,
  previousGoal,
}: {
  goal: Goal;
  previousGoal?: Goal;
  input: OnboardingAnswerInput;
  changed: boolean;
}): void {
  if (changed && previousGoal && input.question === "placement") {
    after(async () => {
      const event = readOnboardingPlacementEvent({ goal: previousGoal, input });

      if (event) {
        await trackLearnerEvents({ events: [event], goalId: goal.id, userId: goal.userId });
      }
    });
  }

  if (changed) {
    trackOnboardingProgress({
      at: Date.now(),
      goalId: goal.id,
      question: input.question,
      stage: "question_answered",
    });
  }

  if (input.question === "buddy" && input.buddy) {
    const buddy = input.buddy;

    after(() =>
      trackLearnerEvents({
        events: [
          {
            name: "Buddy Chosen",
            properties: { buddy: buddy.kind, renamed: Boolean(buddy.name?.trim()) },
          },
        ],
        goalId: goal.id,
        userId: goal.userId,
      }),
    );
  }
}

/**
 * Re-plans a goal after the learner's answer was saved. Until the time answer, the plan isn't saved
 * again: the time answer re-plans from every answer. It settles every goal typed with this one, so
 * sending it again after a lost reply still settles a goal whose shared time the first send already
 * wrote.
 */
async function settleGoalAnswer({
  goal,
  input,
}: {
  goal: Goal;
  input: GoalAnswerInput;
}): Promise<void> {
  revalidateCacheTags([
    getGoalsCacheTag(goal.userId),
    getLearningProfileCacheTag(goal.userId),
    getLearnerModelCacheTag(goal.userId),
  ]);

  await refreshGoalPath({
    extraWrites: (tx) => oweGoalLessons({ db: tx, goalId: goal.id, userId: goal.userId }),
    goalId: goal.id,
    keepsOpenUndo: input.question === "placement",
    onConflict: "yield",
    selectUpdate: input.question === "level" ? placeInstrumentLevel : undefined,
  });
}

function isPathAnswer({ goal, input }: { goal: Goal; input: OnboardingAnswerInput }) {
  return input.question !== "targetDate" || goal.kind === "exam";
}

/** Keeps the first time; ends the build's wait for the plan's questions. */
async function putQuestionsOff(goal: Goal): Promise<void> {
  const count =
    (
      await db
        .update(tables.goals)
        .set({ questionsLaterAt: new Date() })
        .where(
          matching.goals({ id: goal.id, questionsLaterAt: { isNull: true }, userId: goal.userId }),
        )
    ).rowCount ?? 0;

  if (count > 0) {
    revalidateCacheTags([getGoalsCacheTag(goal.userId)]);
  }
}

/** Remembers skipped answers too. A language goal whose reason is a certificate it knows moves to an exam goal for it. */
async function saveOwnedAnswer({
  goal,
  input,
  locale,
}: {
  goal: Goal;
  input: OnboardingAnswerInput;
  locale: SupportedLocale;
}): Promise<OnboardingAnswerResult> {
  const goalId = goal.id;

  if (!isPathAnswer({ goal, input })) {
    return { status: "invalid" };
  }

  if (input.question === "questionsLater") {
    await putQuestionsOff(goal);
    return { movedTo: null, status: "saved" };
  }

  if (input.question === "skipProfile" || "answer" in input) {
    return answerProfileOnboardingQuestion({ goalId, goalKind: goal.kind, input, locale });
  }

  // A stale tab's reason answer follows the exam goal without writing to the archived one,
  // even when the learner picked a different reason after the move.
  if (input.question === "reason" && goal.kind === "language" && goal.status !== "active") {
    const movedTo = toMovedGoal(await moveLanguageGoalToExam(goalId));

    if (movedTo) {
      return { movedTo, status: "saved" };
    }
  }

  if ((await saveProfileAnswer(input)) !== "saved") {
    return { status: "invalid" };
  }

  const saved = await saveAnswerInputs({ goal, input });

  if (saved.status !== "saved") {
    return { status: saved.status };
  }

  trackAnswer({
    changed: saved.goalIds.includes(goalId),
    goal,
    input,
    previousGoal: saved.previousGoal,
  });

  await settleGoalAnswer({ goal, input });

  if (goal.kind === "exam") {
    await settleExamBackgroundPlacement(goalId);
  }

  // "Pass a certificate" inside a language goal moves it to an exam goal for that certificate.
  if (isCertificateAnswer(input) && goal.kind === "language") {
    return { movedTo: toMovedGoal(await moveLanguageGoalToExam(goalId)), status: "saved" };
  }

  return { movedTo: null, status: "saved" };
}

type AnswerRequest = { goalId: string; input: OnboardingAnswerInput; locale?: SupportedLocale };

type SavedAnswer = Extract<OnboardingAnswerResult, { status: "saved" }> & {
  onboardingMissions: OnboardingMissionsView | null;
};

/** Requires an owned goal. The answer comes back with the missions it finished, a moved goal's included. */
async function saveOnboardingQuestion({
  goalId,
  input,
  locale = "en",
}: AnswerRequest): Promise<Exclude<OnboardingAnswerResult, { status: "saved" }> | SavedAnswer> {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const { finished, result } = await trackFinishedMissions(() =>
    saveOwnedAnswer({ goal: owned.goal, input, locale }),
  );

  if (result.status !== "saved") {
    return result;
  }

  const onboardingMissions = await loadOnboardingMissionsView({
    finished,
    goalId: result.movedTo?.id ?? goalId,
    userId: owned.userId,
  });

  return { ...result, onboardingMissions };
}

export type { PathOnboardingAnswerInput } from "./path-onboarding-contract";

export async function answerPathOnboardingQuestion({
  input,
  ...request
}: Omit<AnswerRequest, "input"> & { input: PathOnboardingAnswerInput }): Promise<
  | Exclude<OnboardingAnswerResult, { status: "saved" | "dayTooShort" }>
  | {
      movedTo: GoalPathView | null;
      onboardingMissions: OnboardingMissionsView | null;
      status: "saved";
    }
> {
  return saveOnboardingQuestion({ ...request, input });
}
