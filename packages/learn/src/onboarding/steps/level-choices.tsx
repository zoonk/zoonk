"use client";

import { type InstrumentChoice } from "@zoonk/core/goals/instrument-choice-contract";
import { type StatedLevel } from "@zoonk/core/learner/placement/placement-contract";
import { useExtracted } from "next-intl";
import { useFormatDuration } from "../../_utils/time-format";
import { readOwnLevel } from "../_utils/setup-level";
import { type Choice, ChoiceList } from "../choice-list";

const QUICK_TEST = "test";

export type LevelChoice = StatedLevel | typeof QUICK_TEST;

/** A learner who isn't sure asks for the test, so it opens without being offered again. */
export function toLevelAnswer(
  choice: LevelChoice,
): { level: StatedLevel } | { level: null; requestPlacement: true } {
  return choice === QUICK_TEST ? { level: null, requestPlacement: true } : { level: choice };
}

export function toLevelChoice(answer: {
  level: StatedLevel | null;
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

type PlayedLevel = Exclude<StatedLevel, "advanced" | "conversational">;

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

type KnownLevel = Exclude<StatedLevel, "conversational">;

export function useOwnLevelLabels(): Record<KnownLevel, string> {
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

/** What a language asks in their place: what the learner can do with it, which says where to start. */
function useSpokenChoices(): Choice<LevelChoice>[] {
  const t = useExtracted();
  const labels = useOwnLevelLabels();

  return [
    { label: labels.none, value: "none" },
    {
      label: t({
        description:
          "[spoken-level] An answer to how much of a language the learner already knows: a few of its words, no conversation yet.",
        message: "A few words",
      }),
      value: "basic",
    },
    {
      label: t({
        description:
          "[spoken-level] An answer to how much of a language the learner already knows. More than a few words, less than talking about most things.",
        message: "I can have a simple conversation",
      }),
      value: "conversational",
    },
    {
      label: t({
        description:
          "[spoken-level] An answer to how much of a language the learner already knows.",
        message: "I can talk about most things",
      }),
      value: "intermediate",
    },
    {
      label: t({
        description:
          "[spoken-level] An answer to how much of a language the learner already knows: the highest one.",
        message: "I speak it well",
      }),
      value: "advanced",
    },
  ];
}

function useKnownChoices(): Choice<LevelChoice>[] {
  const t = useExtracted();
  const labels = useOwnLevelLabels();

  return [
    { description: t("Start at the beginning of the topic"), label: labels.none, value: "none" },
    { description: t("I know a few things"), label: labels.basic, value: "basic" },
    {
      description: t("Skip what I already know"),
      label: labels.intermediate,
      value: "intermediate",
    },
    { description: t("Only what’s new or hard"), label: labels.advanced, value: "advanced" },
  ];
}

export function LevelChoiceList({
  instrument = null,
  isLanguage = false,
  onChange,
  readOnly,
  testMinutes,
  value,
}: {
  instrument?: PlayedInstrument;
  isLanguage?: boolean;
  onChange: (value: LevelChoice) => void;
  readOnly?: boolean;
  testMinutes: number;
  value: LevelChoice | null;
}) {
  const t = useExtracted();
  const formatDuration = useFormatDuration();
  const known = useKnownChoices();
  const played = usePlayedChoices(instrument);
  const spoken = useSpokenChoices();

  const choices: Choice<LevelChoice>[] = [
    ...(isLanguage ? spoken : known),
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
