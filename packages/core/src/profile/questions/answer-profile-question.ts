import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { after } from "next/server";
import { trackLearnerEvents } from "../../analytics/track-learner-event";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import {
  getAllowanceCacheTag,
  getGoalsCacheTag,
  getLearnerModelCacheTag,
  getLearningProfileCacheTag,
  getMemoryCacheTag,
} from "../../cache/tags";
import { getEntitlementViewer } from "../../entitlements/_utils/entitlement-viewer";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { type OnboardingMissionsView } from "../../onboarding-missions/onboarding-missions-contract";
import { loadOnboardingMissionsView } from "../../onboarding-missions/onboarding-missions-view";
import {
  settleOnboardingMissions,
  trackFinishedMissions,
} from "../../onboarding-missions/settle-onboarding-missions";
import { getSession } from "../../users/get-session";
import { toProfileQuestionSavedEvent } from "./_utils/profile-question-event";
import { getProfileQuestionOptions } from "./_utils/profile-question-options";
import {
  loadProfileQuestionState,
  savedProfileAnswer,
  toProfileQuestionView,
} from "./_utils/profile-question-state";
import { writeProfileAnswer } from "./_utils/write-profile-answer";
import { parseProfileAnswer, reconcileToolAnswer } from "./profile-answer-normalization";
import { type ProfileAnswerInput, type ProfileQuestionView } from "./profile-question-contract";
import { PROFILE_QUESTION_VERSIONS, isBiographyQuestion } from "./profile-question-rules";

export type ProfileAnswerResult =
  | {
      changed: boolean;
      onboardingMissions: OnboardingMissionsView | null;
      question: ProfileQuestionView;
      status: "saved";
    }
  | { status: "unauthorized" | "invalid" | "memoryOff" | "consentRequired" };

function comparable(input: ProfileAnswerInput, soundsEnabled: boolean, memoryEnabled: boolean) {
  if (input.question === "conditions") {
    return { ...input.answer, consented: undefined };
  }

  if (input.question === "learningSupport") {
    return {
      ...input.answer,
      soundEffects: input.answer.soundEffects ?? soundsEnabled,
      ...(memoryEnabled ? {} : { note: null }),
    };
  }

  return input.answer;
}

export async function answerProfileQuestion({
  input: unparsed,
  locale,
  onboardingGoalId,
}: {
  input: ProfileAnswerInput;
  locale: SupportedLocale;
  onboardingGoalId?: string;
}): Promise<ProfileAnswerResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const submitted = parseProfileAnswer(unparsed);

  if (!submitted) {
    return { status: "invalid" };
  }

  if (
    submitted.question === "conditions" &&
    !submitted.answer.declined &&
    !submitted.answer.consented
  ) {
    return { status: "consentRequired" };
  }

  const userId = session.user.id;
  const viewer = await getEntitlementViewer();

  const { finished, result: saved } = await trackFinishedMissions(() =>
    writeLearnerChange<
      | { status: "memoryOff" | "invalid" }
      | { status: "saved"; changed: boolean; checked: boolean; question: ProfileQuestionView }
    >({ userId }, async (tx) => {
      const state = await loadProfileQuestionState({ client: tx, userId });
      const memoryEnabled = state.profile?.memoryEnabled ?? true;

      const permitted =
        !memoryEnabled && submitted.question === "learningSupport"
          ? parseProfileAnswer({ ...submitted, answer: { ...submitted.answer, note: null } })
          : submitted;

      if (!permitted) {
        return unchanged({ status: "invalid" as const });
      }

      if (!memoryEnabled && isBiographyQuestion(permitted.question)) {
        return unchanged({ status: "memoryOff" as const });
      }

      const existing = savedProfileAnswer({ question: permitted.question, state });

      const input =
        permitted.question === "tools" && existing.question === "tools"
          ? reconcileToolAnswer({
              input: permitted,
              locale,
              options: getProfileQuestionOptions({
                locale,
                picks: existing.answer.picks,
                question: "tools",
                suggestedTools: state.profile?.suggestedTools,
              }),
            })
          : permitted;

      const row = state.answers.find((answer) => answer.question === input.question);
      const sounds = state.profile?.soundsEnabled ?? true;

      if (
        row?.version === PROFILE_QUESTION_VERSIONS[input.question] &&
        isDeepStrictEqual(
          comparable(existing, sounds, memoryEnabled),
          comparable(input, sounds, memoryEnabled),
        )
      ) {
        return unchanged({
          changed: false,
          checked: false,
          question: toProfileQuestionView({ locale, question: input.question, state }),
          status: "saved" as const,
        });
      }

      const checked = await writeProfileAnswer({
        input,
        locale,
        memoryEnabled,
        state,
        tx,
        userId,
        viewer,
      });

      const current = await loadProfileQuestionState({ client: tx, userId });
      await settleOnboardingMissions(tx, { userId });

      return {
        changed: true,
        checked,
        question: toProfileQuestionView({ locale, question: input.question, state: current }),
        status: "saved" as const,
      };
    }),
  );

  if (saved.status !== "saved") {
    return saved;
  }

  if (saved.changed) {
    after(() =>
      trackLearnerEvents({
        events: [
          toProfileQuestionSavedEvent({
            from: onboardingGoalId ? "onboarding" : "settings",
            input: submitted,
          }),
        ],
        goalId: onboardingGoalId,
        locale,
        userId,
      }),
    );

    revalidateCacheTags([
      getMemoryCacheTag(userId),
      getLearningProfileCacheTag(userId),
      getGoalsCacheTag(userId),
      getLearnerModelCacheTag(userId),
      ...(saved.checked ? [getAllowanceCacheTag(userId)] : []),
    ]);
  }

  return {
    changed: saved.changed,
    onboardingMissions: await loadOnboardingMissionsView({
      finished,
      goalId: onboardingGoalId,
      userId,
    }),
    question: saved.question,
    status: "saved",
  };
}
