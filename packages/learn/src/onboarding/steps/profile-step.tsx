"use client";

import { type ProfileQuestionView } from "@zoonk/core/profile/questions/profile-question-contract";
import { type PathOnboardingView } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { getString } from "@zoonk/utils/json";
import { useState } from "react";
import { useExclusiveLabels } from "../../profile-questions/profile-body-parts";
import {
  type ProfileDraft,
  declineProfileQuestion,
  getPrecheckedSupports,
  getProfileJobPrefill,
  toProfileDraft,
  toProfileInput,
  withPrecheckedSupports,
} from "../../profile-questions/profile-draft";
import { ProfileQuestionBody } from "../../profile-questions/profile-question-body";
import {
  useProfileQuestionDescription,
  useProfileQuestionTitle,
} from "../../profile-questions/profile-question-copy";
import { type FlowState } from "../_utils/answered-step";
import { getProfileProgress } from "../_utils/setup-progress";
import { type OnboardingAnswer } from "../onboarding-actions";
import { StepForm } from "./step-form";

function initialDraft({
  jobPrefill,
  precheck,
  question,
}: {
  jobPrefill: string | null;
  precheck: readonly string[];
  question: ProfileQuestionView;
}): ProfileDraft {
  const draft = toProfileDraft(question);

  if (question.status !== null) {
    return draft;
  }

  if (question.id === "work" && jobPrefill) {
    return { ...draft, text: jobPrefill };
  }

  if (question.id === "learningSupport" && precheck.length > 0) {
    return withPrecheckedSupports({ conditions: precheck, draft });
  }

  return draft;
}

function ProfileStep({
  jobPrefill,
  memoryEnabled,
  onAnswer,
  onConditions,
  pending,
  precheck,
  question,
}: {
  jobPrefill: string | null;
  memoryEnabled: boolean;
  onAnswer: (input: OnboardingAnswer) => Promise<boolean>;
  /** The picks stay on the device, only to check rows on the supports screen that follows. */
  onConditions: (picks: string[]) => void;
  pending: boolean;
  precheck: readonly string[];
  question: ProfileQuestionView;
}) {
  const exclusiveLabels = useExclusiveLabels();
  const title = useProfileQuestionTitle(question.id);
  const description = useProfileQuestionDescription(question.id, "onboarding");

  const [draft, setDraft] = useState(() => initialDraft({ jobPrefill, precheck, question }));
  const input = toProfileInput({ draft, from: "onboarding", memoryEnabled, question });

  const send = () => {
    if (!input) {
      return Promise.resolve(false);
    }

    if (question.id === "conditions") {
      onConditions(draft.picks);
    }

    return onAnswer(input);
  };

  return (
    <StepForm
      canContinue={input !== null}
      description={description}
      onContinue={() => void send()}
      onSkip={() => {
        onConditions([]);

        void onAnswer(declineProfileQuestion(question.id));
      }}
      pending={pending}
      skipLabel={question.id === "addressForm" ? exclusiveLabels.ratherNot : undefined}
      title={title}
    >
      <ProfileQuestionBody
        draft={draft}
        from="onboarding"
        jobPrefill={jobPrefill}
        label={title}
        memoryEnabled={memoryEnabled}
        onChange={setDraft}
        prechecked={question.status === null && getPrecheckedSupports(precheck).length > 0}
        question={question}
        readOnly={pending}
      />
    </StepForm>
  );
}

export type ProfileStepState = {
  onConditions: (picks: string[]) => void;
  precheck: readonly string[];
  progress: ReturnType<typeof getProfileProgress>;
};

/** The conditions' picks stay in this run's state only, to check rows on the supports screen next. */
export function useProfileStepState(state: FlowState): ProfileStepState {
  const [conditionPicks, setConditionPicks] = useState<string[]>([]);

  return {
    onConditions: setConditionPicks,
    precheck:
      state.current === "learningSupport" && state.history.at(-1) === "conditions"
        ? conditionPicks
        : [],
    progress: getProfileProgress(state),
  };
}

export function ProfileStepScreen({
  onAnswer,
  onConditions,
  pending,
  precheck,
  progress,
  step,
  view,
}: ProfileStepState & {
  onAnswer: (input: OnboardingAnswer) => Promise<boolean>;
  pending: boolean;
  step: ProfileQuestionView["id"];
  view: PathOnboardingView;
}) {
  const question = view.profile.questions.find((item) => item.id === step);

  return (
    question &&
    progress && (
      <ProfileStep
        jobPrefill={getProfileJobPrefill(getString(view.goal.details, "role"))}
        memoryEnabled={view.profile.memoryEnabled}
        onAnswer={onAnswer}
        onConditions={onConditions}
        pending={pending}
        precheck={precheck}
        question={question}
      />
    )
  );
}
