"use client";

import { SkipForwardIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { usePendingSender } from "../../_utils/use-pending-sender";
import {
  OnboardingActions,
  OnboardingColumn,
  OnboardingDescription,
  OnboardingHeading,
  OnboardingPrimaryButton,
  OnboardingSecondaryButton,
  OnboardingSubject,
  OnboardingTitle,
} from "../onboarding-frame";
import { QuestionTouchProvider } from "../question-touch";
import { QuestionWaitActions, QuestionWaitStrip, useQuestionWaitKind } from "../question-wait";

/**
 * One of the question's own controls, as opposed to its words. A click on it counts however it came:
 * a pointer, Enter or Space, or a screen reader's activation all fire one.
 */
const CONTROL_SELECTOR = "button, input, label, select, textarea, [role=checkbox], [role=radio]";

export function StepForm({
  canContinue = true,
  children,
  continueLabel,
  description,
  lead,
  notice,
  onContinue,
  onSkip,
  pending,
  rail,
  skipIcon,
  skipLabel,
  subject,
  title,
}: {
  canContinue?: boolean;
  children?: React.ReactNode;
  continueLabel?: string;
  description?: React.ReactNode;
  /** What comes before the question, such as the words it answers. */
  lead?: React.ReactNode;
  /** A quiet line over the buttons, so it never moves the choices. */
  notice?: React.ReactNode;
  onContinue: () => void;
  onSkip?: () => void;
  pending: boolean;
  rail?: React.ReactNode;
  /** The second action's glyph, for one that isn't a skip. */
  skipIcon?: React.ReactNode;
  skipLabel?: string;
  subject?: string;
  title: string;
}) {
  const t = useExtracted();
  const formId = useId();
  const [sender, setSender] = usePendingSender<"continue" | "skip">(pending);
  // Lesson 1 getting ready brings Start back, even over an answer picked before it was ready.
  const waitKind = useQuestionWaitKind();
  const [touchedOn, setTouchedOn] = useState<typeof waitKind | undefined>();
  const touched = touchedOn === waitKind;
  const touch = () => setTouchedOn(waitKind);

  const send = (by: "continue" | "skip", action: () => void) => {
    setSender(by);
    action();
  };

  return (
    <OnboardingColumn
      bar={
        <QuestionWaitActions touched={touched}>
          <OnboardingActions note={notice}>
            {onSkip && (
              <OnboardingSecondaryButton
                busy={sender === "skip"}
                disabled={pending}
                icon={skipIcon ?? (skipLabel && <SkipForwardIcon aria-hidden="true" />)}
                onClick={() => send("skip", onSkip)}
                quiet={!skipLabel}
              >
                {skipLabel ?? t("Skip")}
              </OnboardingSecondaryButton>
            )}

            <OnboardingPrimaryButton
              busy={sender === "continue"}
              disabled={!canContinue || pending}
              form={formId}
              type="submit"
            >
              {continueLabel ?? t("Continue")}
            </OnboardingPrimaryButton>
          </OnboardingActions>
        </QuestionWaitActions>
      }
      rail={rail}
    >
      <QuestionWaitStrip />
      <form
        className="flex flex-1 flex-col gap-6"
        id={formId}
        inert={pending}
        onInput={touch}
        onClickCapture={(event) => {
          if (event.target instanceof Element && event.target.closest(CONTROL_SELECTOR)) {
            touch();
          }
        }}
        onSubmit={(event) => {
          event.preventDefault();

          if (canContinue && !pending) {
            send("continue", onContinue);
          }
        }}
      >
        {lead}
        <OnboardingHeading>
          {subject && <OnboardingSubject>{subject}</OnboardingSubject>}
          <OnboardingTitle>{title}</OnboardingTitle>
          {description && <OnboardingDescription>{description}</OnboardingDescription>}
        </OnboardingHeading>

        <QuestionTouchProvider onTouch={touch}>{children}</QuestionTouchProvider>
      </form>
    </OnboardingColumn>
  );
}
