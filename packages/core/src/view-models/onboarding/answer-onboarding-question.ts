import { type Goal } from "@zoonk/db";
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
import { toGoalPathView } from "../../goals/_utils/goal-view";
import { type GoalPathView, type GoalView } from "../../goals/goal-contract";
import { findOwnedGoal } from "../../learner/_utils/owned-goal";
import { settleExamBackgroundPlacement } from "../../learner/placement/background-placement";
import { followPlanToday } from "../../plans/_utils/follow-plan-today";
import { loadPlanAtToken } from "../../plans/_utils/plan-token";
import { settleNewPlan } from "../../plans/_utils/recommended-bases";
import { unlessPlanConflict } from "../../plans/plan-conflict";
import { refreshGoalPath } from "../../plans/refresh-goal-path";
import { refreshGoalPlan } from "../../plans/refresh-goal-plan";
import { saveWorkAnswerFromGoals } from "../../profile/questions/infer-work-answer";
import { updateLearningProfile } from "../../profile/update-learning-profile";
import { answerProfileOnboardingQuestion } from "./_utils/answer-profile-onboarding-question";
import { type GoalAnswerInput } from "./_utils/onboarding-answer-details";
import { findOnboardingGoalIds } from "./_utils/onboarding-goals";
import { readOnboardingPlacementEvent } from "./_utils/onboarding-placement-event";
import { saveAnswerInputs } from "./_utils/save-onboarding-answer";
import { type OnboardingAnswerInput } from "./onboarding-contract";

/**
 * A saved answer says which goal onboarding goes on with: `movedTo` is the exam goal a language
 * goal moved to ("Pass a certificate" naming one it knows), null when the goal stays. `created` is true
 * only for the request that created it, whose caller starts its research and curriculum. A schedule
 * whose day or weekend is shorter than `minutes`, the least the `goals` typed together need, isn't
 * saved.
 */
export type OnboardingAnswerResult =
  | { movedTo: { created: boolean; goal: GoalView } | null; status: "saved" }
  | { goals: number; minutes: number; status: "dayTooShort" }
  | { status: "invalid" }
  | { status: "memoryOff" }
  | { status: "consentRequired" }
  | { status: "notFound" }
  | { status: "unauthorized" };

/** The exam goal a move gave, and whether this request created it. */
function toMovedGoal(moved: MoveLanguageGoalResult) {
  return moved.status === "moved" || moved.status === "alreadyMoved"
    ? { created: moved.status === "moved", goal: moved.goal }
    : null;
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

async function followSavedPlan(goalId: string): Promise<void> {
  await unlessPlanConflict(async () => {
    const context = await loadPlanAtToken(goalId);

    if (context) {
      await followPlanToday({ context });
    }
  });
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
  if (
    changed &&
    previousGoal &&
    (input.question === "placement" || input.question === "schedule")
  ) {
    after(async () => {
      const event = await readOnboardingPlacementEvent({ goal: previousGoal, input });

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
 * Re-plans a goal after its answer was saved: the learner's answer, or staff filling one the
 * learner's words already gave. Until the time answer, the plan isn't saved again: the time answer
 * re-plans from every answer. It settles every goal typed with this one, so sending it again after
 * a lost reply still settles a goal whose shared time the first send already wrote.
 */
export async function settleGoalAnswer({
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

  // Schedule is last: personalization can read every answer before the first lessons.
  if (input.question === "schedule") {
    await settleNewPlan({ goalId: goal.id });

    const goalIds = await findOnboardingGoalIds(goal);

    await Promise.all(
      goalIds
        .filter((id) => id !== goal.id)
        .map(async (id) => {
          await refreshGoalPlan({ goalId: id, mode: "forced", onConflict: "yield" });

          await followSavedPlan(id);
        }),
    );
  } else {
    await refreshGoalPlan({
      goalId: goal.id,
      keepsOpenUndo: input.question === "placement",
      mode: input.question === "targetDate" ? "forced" : "automatic",
      onConflict: "yield",
      whenSetup: "skip",
    });
  }

  if (input.question === "schedule" || input.question === "targetDate") {
    await followSavedPlan(goal.id);
  }

  // The time a day re-plans the first days, so their lessons start being written before Today needs them.
  if (input.question === "schedule") {
    await oweGoalLessons({
      also: [{ input: { goalId: goal.id }, kind: "rememberOnboarding" }],
      goalId: goal.id,
      userId: goal.userId,
    });
  }
}

/** Requires an owned goal; remembers skipped answers too, and schedule answers settle its plan and shared time. A language goal whose reason is a certificate it knows moves to an exam goal for it. */
function isPathAnswer({ goal, input }: { goal: Goal; input: OnboardingAnswerInput }) {
  return (
    input.question !== "schedule" &&
    (input.question !== "targetDate" || (goal.kind === "exam" && input.targetDate !== null))
  );
}

async function settleSavedOnboardingAnswer({
  goal,
  input,
  ordered,
}: {
  goal: Goal;
  input: GoalAnswerInput;
  ordered: boolean;
}) {
  const goalId = goal.id;

  if (ordered) {
    revalidateCacheTags([
      getGoalsCacheTag(goal.userId),
      getLearningProfileCacheTag(goal.userId),
      getLearnerModelCacheTag(goal.userId),
    ]);

    await refreshGoalPath({
      extraWrites: (tx) => oweGoalLessons({ db: tx, goalId, userId: goal.userId }),
      goalId,
      keepsOpenUndo: input.question === "placement",
      onConflict: "yield",
    });
  } else {
    await settleGoalAnswer({ goal, input });
  }
}

async function saveOnboardingQuestion({
  goalId,
  input,
  locale = "en",
  ordered = false,
}: {
  locale?: SupportedLocale;
  goalId: string;
  input: OnboardingAnswerInput;
  ordered?: boolean;
}): Promise<OnboardingAnswerResult> {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const { goal } = owned;

  if (ordered && !isPathAnswer({ goal, input })) {
    return { status: "invalid" };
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

  if (saved.status === "dayTooShort") {
    return saved;
  }

  if (saved.status !== "saved") {
    return { status: saved.status };
  }

  trackAnswer({
    changed: saved.goalIds.includes(goalId),
    goal,
    input,
    previousGoal: saved.previousGoal,
  });

  await settleSavedOnboardingAnswer({ goal, input, ordered });

  if (input.question === "role" || input.question === "purpose") {
    await saveWorkAnswerFromGoals({ goalIds: [goalId], userId: goal.userId });
  }

  if (goal.kind === "exam") {
    await settleExamBackgroundPlacement(goalId);
  }

  // "Pass a certificate" inside a language goal moves it to an exam goal for that certificate.
  if (isCertificateAnswer(input) && goal.kind === "language") {
    return { movedTo: toMovedGoal(await moveLanguageGoalToExam(goalId)), status: "saved" };
  }

  return { movedTo: null, status: "saved" };
}

type AnswerRequest = Omit<Parameters<typeof saveOnboardingQuestion>[0], "ordered">;

export function answerOnboardingQuestion(request: AnswerRequest): Promise<OnboardingAnswerResult> {
  return saveOnboardingQuestion(request);
}

export type PathOnboardingAnswerInput =
  | Exclude<OnboardingAnswerInput, { question: "schedule" | "targetDate" }>
  | { question: "targetDate"; targetDate: string };

export async function answerPathOnboardingQuestion({
  input,
  ...request
}: Omit<AnswerRequest, "input"> & { input: PathOnboardingAnswerInput }): Promise<
  | Exclude<OnboardingAnswerResult, { status: "saved" | "dayTooShort" }>
  | { movedTo: { created: boolean; goal: GoalPathView } | null; status: "saved" }
> {
  const saved = await saveOnboardingQuestion({ ...request, input, ordered: true });

  if (saved.status === "dayTooShort") {
    return { status: "invalid" };
  }

  if (saved.status !== "saved") {
    return saved;
  }

  return {
    movedTo: saved.movedTo ? { ...saved.movedTo, goal: toGoalPathView(saved.movedTo.goal) } : null,
    status: "saved",
  };
}
