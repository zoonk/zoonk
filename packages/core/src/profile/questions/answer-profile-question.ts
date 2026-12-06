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
import {
  changesAudienceAnswers,
  releaseGoalAudienceWaits,
} from "../../goals/_utils/release-goal-audience-waits";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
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
import {
  PROFILE_QUESTION_VERSIONS,
  type ProfileAnswerInput,
  type ProfileQuestionView,
  isBiographyQuestion,
} from "./profile-question-contract";

export type ProfileAnswerResult =
  | { status: "saved"; changed: boolean; question: ProfileQuestionView }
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

  const saved = await writeLearnerChange<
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
      const result = {
        changed: false,
        checked: false,
        question: toProfileQuestionView({ locale, question: input.question, state }),
        status: "saved" as const,
      };

      if (changesAudienceAnswers([input.question])) {
        await releaseGoalAudienceWaits({ tx, userId });
        return result;
      }

      return unchanged(result);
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

    return {
      changed: true,
      checked,
      question: toProfileQuestionView({ locale, question: input.question, state: current }),
      status: "saved" as const,
    };
  });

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

  return { changed: saved.changed, question: saved.question, status: "saved" };
}
