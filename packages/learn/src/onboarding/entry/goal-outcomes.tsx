"use client";

import { type InstrumentChoice } from "@zoonk/core/goals/instrument-choice-contract";
import { Button } from "@zoonk/ui/components/button";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { BellIcon, GuitarIcon, HandHeartIcon, LightbulbIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ChangeSaveError } from "../../_components/save-error";
import { useSentenceSpace } from "../../_utils/locale";
import { type GoalError } from "../goal-errors";
import { InstrumentMark } from "../instrument-mark";
import { type WaitlistOutcome } from "../onboarding-actions";
import {
  OnboardingActions,
  OnboardingColumn,
  OnboardingDescription,
  OnboardingHeading,
  OnboardingPrimaryButton,
  OnboardingSecondaryButton,
  OnboardingTitle,
} from "../onboarding-frame";
import { GoalActions, GoalErrorMessage } from "./goal-error";
import { TypedGoal } from "./typed-goal";

const OUTCOME_ICON_CLASS = "text-muted-foreground flex [&_svg]:size-6";

/**
 * Right after sending it opens by itself (`isStarting`); coming back later it waits for a tap,
 * since writing it is new work.
 */
export function ExplainGoal({
  error,
  goal,
  isStarting,
  onStart,
  question,
  signUpHref,
}: {
  error: GoalError | null;
  goal: string;
  isStarting: boolean;
  onStart: () => void;
  question: string;
  signUpHref: string;
}) {
  const t = useExtracted();

  return (
    <OnboardingColumn
      bar={
        <GoalActions error={error} signUpHref={signUpHref}>
          <OnboardingPrimaryButton busy={isStarting} onClick={onStart}>
            {t("Explain it")}
          </OnboardingPrimaryButton>
        </GoalActions>
      }
    >
      <TypedGoal goal={goal} />
      <span aria-hidden="true" className={OUTCOME_ICON_CLASS}>
        <LightbulbIcon />
      </span>
      <OnboardingHeading>
        <OnboardingTitle>{question}</OnboardingTitle>
        <OnboardingDescription>
          {t({
            description:
              "Offers a quick explanation of the learner's question, written once they tap Explain it",
            message: "We’ll write you a short explanation that takes about 5 minutes to read.",
          })}
        </OnboardingDescription>
      </OnboardingHeading>

      <GoalErrorMessage error={error} />
    </OnboardingColumn>
  );
}

export function DeclinedGoal({ goal, onRetry }: { goal: string; onRetry: () => void }) {
  const t = useExtracted();

  return (
    <OnboardingColumn
      bar={
        <OnboardingActions>
          <OnboardingPrimaryButton onClick={onRetry}>{t("New goal")}</OnboardingPrimaryButton>
        </OnboardingActions>
      }
    >
      <TypedGoal goal={goal} />
      <span aria-hidden="true" className={OUTCOME_ICON_CLASS}>
        <HandHeartIcon />
      </span>
      <OnboardingHeading>
        <OnboardingTitle>{t("We can’t help with this goal")}</OnboardingTitle>
        <OnboardingDescription>
          {t(
            "Zoonk doesn’t teach anything that could hurt you or others, gambling or ways to cheat. Is there something else you’d like to learn?",
          )}
        </OnboardingDescription>
      </OnboardingHeading>
    </OnboardingColumn>
  );
}

function WaitlistNote({
  outcome,
  signUpHref,
}: {
  outcome: WaitlistOutcome | null;
  signUpHref: string;
}) {
  const t = useExtracted();
  const space = useSentenceSpace();

  if (outcome === "joined") {
    return (
      <p className="text-success-text text-sm font-medium" role="status">
        {t("You’re on the list. We’ll let you know when lessons for playing are ready.")}
      </p>
    );
  }

  if (outcome === "signInRequired") {
    return (
      <p className="text-muted-foreground text-sm" role="status">
        {t("Create an account so we can let you know.")}
        {space}
        <PendingLink className="text-foreground soft-link font-medium" href={signUpHref}>
          {t("Create a free account")}
        </PendingLink>
      </p>
    );
  }

  return outcome === "failed" ? <ChangeSaveError /> : null;
}

/** Enough to find a neighbor of what they asked for; any other is one they can type. */
const OFFERED_INSTRUMENTS = 8;

function InstrumentPicks({
  choices,
  disabled,
  onPick,
}: {
  choices: readonly InstrumentChoice[];
  disabled: boolean;
  onPick: (instrument: InstrumentChoice) => void;
}) {
  const t = useExtracted();

  return (
    <div aria-label={t("Instruments")} className="flex flex-wrap gap-2" role="group">
      {choices.slice(0, OFFERED_INSTRUMENTS).map((choice) => (
        <Button
          disabled={disabled}
          focusableWhenDisabled
          key={choice.id}
          onClick={() => onPick(choice)}
          variant="outline"
        >
          <InstrumentMark className="size-5" instrument={choice} />
          {choice.name}
        </Button>
      ))}
    </div>
  );
}

export function InstrumentGoal({
  error,
  goal,
  instrument,
  instrumentChoices,
  isJoining,
  isStarting,
  onJoinWaitlist,
  onPick,
  onStartMusicianship,
  signUpHref,
  waitlist,
}: {
  error: GoalError | null;
  goal: string;
  instrument: string;
  instrumentChoices: readonly InstrumentChoice[];
  isJoining: boolean;
  isStarting: boolean;
  onJoinWaitlist: () => void;
  onPick: (instrument: InstrumentChoice) => void;
  onStartMusicianship: () => void;
  signUpHref: string;
  waitlist: WaitlistOutcome | null;
}) {
  const t = useExtracted();

  return (
    <OnboardingColumn
      bar={
        <GoalActions error={error} signUpHref={signUpHref}>
          <OnboardingSecondaryButton
            busy={isJoining}
            disabled={waitlist === "joined"}
            icon={<BellIcon aria-hidden="true" />}
            onClick={onJoinWaitlist}
          >
            {t("Join waitlist")}
          </OnboardingSecondaryButton>
          <OnboardingPrimaryButton busy={isStarting} onClick={onStartMusicianship}>
            {t({
              description: "[start-button] Button that starts a learning activity.",
              message: "Start",
            })}
          </OnboardingPrimaryButton>
        </GoalActions>
      }
    >
      <TypedGoal goal={goal} />

      <span aria-hidden="true" className={OUTCOME_ICON_CLASS}>
        <GuitarIcon />
      </span>

      <OnboardingHeading>
        <OnboardingTitle>
          {t({
            description:
              '{instrument} names what the learner wants to play, or singing, like "guitar".',
            message: "We can’t teach {instrument} yet",
            values: { instrument },
          })}
        </OnboardingTitle>
        <OnboardingDescription>
          {t(
            "You can start with the basics of music today: reading notes, rhythm and training your ear.",
          )}
        </OnboardingDescription>
      </OnboardingHeading>

      <InstrumentPicks choices={instrumentChoices} disabled={isStarting} onPick={onPick} />

      <WaitlistNote outcome={waitlist} signUpHref={signUpHref} />
      <GoalErrorMessage error={error} />
    </OnboardingColumn>
  );
}
