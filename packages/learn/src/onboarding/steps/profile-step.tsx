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
  onSent,
  pending,
  precheck,
  question,
  sent,
}: {
  jobPrefill: string | null;
  memoryEnabled: boolean;
  onAnswer: (input: OnboardingAnswer) => Promise<boolean>;
  onSent: (draft: ProfileDraft | null) => void;
  /** What the learner sent from this question this visit, saved or not. */
  sent: ProfileDraft | null;
  /** The picks stay on the device, only to check rows on the supports screen that follows. */
  onConditions: (picks: string[]) => void;
  pending: boolean;
  precheck: readonly string[];
  question: ProfileQuestionView;
}) {
  const exclusiveLabels = useExclusiveLabels();
  const title = useProfileQuestionTitle(question.id);
  const description = useProfileQuestionDescription(question.id, "onboarding");

  const [draft, setDraft] = useState(
    () => sent ?? initialDraft({ jobPrefill, precheck, question }),
  );

  const input = toProfileInput({ draft, from: "onboarding", memoryEnabled, question });

  const send = () => {
    if (!input) {
      return Promise.resolve(false);
    }

    if (question.id === "conditions") {
      onConditions(draft.picks);
    }

    onSent(draft);
    return onAnswer(input);
  };

  return (
    <StepForm
      canContinue={input !== null}
      description={description}
      onContinue={() => void send()}
      onSkip={() => {
        onConditions([]);
        onSent(null);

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

type SentDrafts = Partial<Record<ProfileQuestionView["id"], ProfileDraft>>;

export type ProfileStepState = {
  onConditions: (picks: string[]) => void;
  onSent: (question: ProfileQuestionView["id"], draft: ProfileDraft | null) => void;
  precheck: readonly string[];
  progress: ReturnType<typeof getProfileProgress>;
  sent: SentDrafts;
};

/**
 * The conditions' picks stay in this run's state only, to check rows on the supports screen next.
 * A question Back reopens shows what was sent from it, while this visit's answers still list it.
 */
export function useProfileStepState(state: FlowState): ProfileStepState {
  const [conditionPicks, setConditionPicks] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<SentDrafts>({});
  const given = new Set<string>(state.queue.given.map((answer) => answer.question));

  return {
    onConditions: setConditionPicks,
    onSent: (question, draft) =>
      setDrafts((current) => ({ ...current, [question]: draft ?? undefined })),
    precheck:
      state.current === "learningSupport" && state.history.at(-1) === "conditions"
        ? conditionPicks
        : [],
    progress: getProfileProgress(state),
    sent: Object.fromEntries(Object.entries(drafts).filter(([question]) => given.has(question))),
  };
}

export function ProfileStepScreen({
  onAnswer,
  onConditions,
  onSent,
  pending,
  precheck,
  progress,
  sent,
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
        onSent={(draft) => onSent(step, draft)}
        pending={pending}
        precheck={precheck}
        question={question}
        sent={sent[step] ?? null}
      />
    )
  );
}
