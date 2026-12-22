"use client";

import { type InstrumentChoice } from "@zoonk/core/goals/instrument-choice-contract";
import { type OnboardingOwnLevel } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { useExtracted } from "next-intl";
import { useFormatDuration } from "../../_utils/time-format";
import { readOwnLevel } from "../_utils/setup-level";
import { type Choice, ChoiceList } from "../choice-list";

const QUICK_TEST = "test";

export type LevelChoice = OnboardingOwnLevel | typeof QUICK_TEST;

/** A learner who isn't sure asks for the test, so it opens without being offered again. */
export function toLevelAnswer(
  choice: LevelChoice,
): { level: OnboardingOwnLevel } | { level: null; requestPlacement: true } {
  return choice === QUICK_TEST ? { level: null, requestPlacement: true } : { level: choice };
}

export function toLevelChoice(answer: {
  level: OnboardingOwnLevel | null;
  requestPlacement?: true;
}): LevelChoice | null {
  return answer.requestPlacement ? QUICK_TEST : answer.level;
}

export function readLevelChoice(details: Record<string, unknown>): LevelChoice | null {
  const own = readOwnLevel(details);

  if (own) {
    return own;
  }

  return Array.isArray(details.answered) && details.answered.includes("level") ? QUICK_TEST : null;
}

/** What a goal to play an instrument, or to sing, asks in place of what the learner knows. */
export type PlayedInstrument = Pick<InstrumentChoice, "family"> | null;

type PlayedLevel = Exclude<OnboardingOwnLevel, "advanced">;

/** The three answers these goals take. A learner who knows it well plays whole songs. */
export function usePlayedLevelLabels(instrument: PlayedInstrument): Record<PlayedLevel, string> {
  const t = useExtracted();

  return {
    basic: t({
      description:
        "[played-level] An answer to “Have you played before?”, about an instrument or singing.",
      message: "A little",
    }),
    intermediate:
      instrument?.family === "voice"
        ? t({
            description: "[played-level] An answer to “Have you sung before?”.",
            message: "I sing whole songs",
          })
        : t({
            description: "[played-level] An answer to “Have you played before?”.",
            message: "I play whole songs",
          }),
    none: t({
      description:
        "[played-level] An answer to “Have you played before?”, about an instrument or singing.",
      message: "Never",
    }),
  };
}

function usePlayedChoices(instrument: PlayedInstrument): Choice<LevelChoice>[] {
  const labels = usePlayedLevelLabels(instrument);

  return [
    { label: labels.none, value: "none" },
    { label: labels.basic, value: "basic" },
    { label: labels.intermediate, value: "intermediate" },
  ];
}

export function useLevelTitle(instrument: PlayedInstrument): string {
  const t = useExtracted();

  if (!instrument) {
    return t("How much do you already know?");
  }

  return instrument.family === "voice" ? t("Have you sung before?") : t("Have you played before?");
}

export function useOwnLevelLabels(): Record<OnboardingOwnLevel, string> {
  const t = useExtracted();

  return {
    advanced: t("I know it well"),
    basic: t({
      description: "An answer to how much the learner already knows about the topic.",
      message: "The basics",
    }),
    intermediate: t("I studied it before"),
    none: t("Nothing, I’m just starting"),
  };
}

export function LevelChoiceList({
  instrument = null,
  onChange,
  readOnly,
  testMinutes,
  value,
}: {
  instrument?: PlayedInstrument;
  onChange: (value: LevelChoice) => void;
  readOnly?: boolean;
  testMinutes: number;
  value: LevelChoice | null;
}) {
  const t = useExtracted();
  const formatDuration = useFormatDuration();
  const labels = useOwnLevelLabels();
  const played = usePlayedChoices(instrument);

  const choices: Choice<LevelChoice>[] = [
    { description: t("Start at the beginning of the topic"), label: labels.none, value: "none" },
    { description: t("I know a few things"), label: labels.basic, value: "basic" },
    {
      description: t("Skip what I already know"),
      label: labels.intermediate,
      value: "intermediate",
    },
    { description: t("Only what’s new or hard"), label: labels.advanced, value: "advanced" },
    {
      description: t({
        description:
          "[duration] An approximate amount of time an activity takes, such as about two minutes.",
        message: "About {time}",
        values: { time: formatDuration(testMinutes) },
      }),
      label: t("Not sure, give me a short test"),
      value: QUICK_TEST,
    },
  ];

  return (
    <ChoiceList
      choices={instrument ? played : choices}
      label={t("Your level")}
      onChange={onChange}
      readOnly={readOnly}
      value={value}
    />
  );
}
