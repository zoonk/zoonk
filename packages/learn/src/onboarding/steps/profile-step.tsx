"use client";

import { type ProfileQuestionView } from "@zoonk/core/profile/questions/profile-question-contract";
import { type PathOnboardingView } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { getString } from "@zoonk/utils/json";
import { ChevronRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { LearnLink } from "../../learn-link";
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

export type LessonOpening = { busy: boolean; open: (href: string) => void };

/** The answer on screen joins the others, and the lesson opens once they're saved. */
function LessonOffer({
  answer,
  href,
  opening,
}: {
  answer: (() => void) | null;
  href: string;
  opening: LessonOpening;
}) {
  const t = useExtracted();

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <p className="text-muted-foreground text-sm">{t("Lesson 1 is ready.")}</p>
      <LearnLink
        className={cn(
          buttonVariants({ variant: "link" }),
          "inline-flex min-h-11 items-center gap-1",
        )}
        busy={opening.busy}
        href={href}
        lessonWritten
        onNavigate={(event) => {
          event.preventDefault();
          answer?.();
          opening.open(href);
        }}
      >
        {t({
          description: "[start-button] Button that starts a learning activity.",
          message: "Start",
        })}
        <ChevronRightIcon aria-hidden="true" data-icon="inline-end" />
      </LearnLink>
    </div>
  );
}

function ProfileStep({
  jobPrefill,
  lessonHref,
  lessonOpening,
  memoryEnabled,
  onAnswer,
  onConditions,
  pending,
  precheck,
  question,
}: {
  jobPrefill: string | null;
  /** Set while the first lesson is ready to open. */
  lessonHref: string | null;
  lessonOpening: LessonOpening;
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
      notice={
        lessonHref && (
          <LessonOffer
            answer={input ? () => void send() : null}
            href={lessonHref}
            opening={lessonOpening}
          />
        )
      }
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
  lessonHref,
  lessonOpening,
  onAnswer,
  onConditions,
  pending,
  precheck,
  progress,
  step,
  view,
}: ProfileStepState & {
  lessonHref: string | null;
  lessonOpening: LessonOpening;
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
        lessonHref={lessonHref}
        lessonOpening={lessonOpening}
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
