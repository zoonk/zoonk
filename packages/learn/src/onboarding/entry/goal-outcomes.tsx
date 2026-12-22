"use client";

import { type InstrumentChoice } from "@zoonk/core/goals/instrument-choice-contract";
import { Button } from "@zoonk/ui/components/button";
import { HandHeartIcon, LightbulbIcon, MusicIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type GoalError } from "../goal-errors";
import { InstrumentMark } from "../instrument-mark";
import {
  OnboardingActions,
  OnboardingColumn,
  OnboardingDescription,
  OnboardingHeading,
  OnboardingPrimaryButton,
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
  isStarting,
  onPick,
  onStartMusicianship,
  signUpHref,
}: {
  error: GoalError | null;
  goal: string;
  instrument: string;
  instrumentChoices: readonly InstrumentChoice[];
  isStarting: boolean;
  onPick: (instrument: InstrumentChoice) => void;
  onStartMusicianship: () => void;
  signUpHref: string;
}) {
  const t = useExtracted();

  return (
    <OnboardingColumn
      bar={
        <GoalActions
          error={error}
          note={
            <p className="text-muted-foreground lg:text-end">
              {t(
                "You can start with the basics of music today: reading notes, rhythm and training your ear.",
              )}
            </p>
          }
          signUpHref={signUpHref}
        >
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
        <MusicIcon />
      </span>

      <OnboardingHeading>
        <OnboardingTitle>
          {t({
            description:
              '{instrument} names the instrument the learner wants to play, like "drums".',
            message: "We can’t teach {instrument} yet",
            values: { instrument },
          })}
        </OnboardingTitle>
      </OnboardingHeading>

      <InstrumentPicks choices={instrumentChoices} disabled={isStarting} onPick={onPick} />

      <GoalErrorMessage error={error} />
    </OnboardingColumn>
  );
}
