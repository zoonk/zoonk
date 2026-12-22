"use client";

import {
  type PlayScore,
  type PlayScoreStep,
} from "@zoonk/core/library/instruments/play-score-contract";
import { StatusRegion } from "@zoonk/learn/_components/status-region";
import { useExtracted, useFormatter } from "next-intl";
import { usePositionWords } from "../_components/instruments/use-position-words";
import { useNoteNames } from "../_utils/use-music-labels";
import { type PlaySnapshot } from "./play-context";
import { partSequence } from "./play-sequence";
import { useSpokenStepName } from "./use-step-name";

function isSame(first: PlayScoreStep, second: PlayScoreStep): boolean {
  return JSON.stringify({ ...first, beats: 0 }) === JSON.stringify({ ...second, beats: 0 });
}

function useStepWords({ score, snapshot }: { score: PlayScore; snapshot: PlaySnapshot }) {
  const part = score.parts[snapshot.part] ?? { steps: [], times: 1 };
  const nameOf = useSpokenStepName(part);
  const positionOf = usePositionWords(score.instrument.drawing);
  const format = useFormatter();
  const steps = partSequence(part);

  // On the beat there's no time to say each note as it comes.
  if (snapshot.timeline) {
    return format.list(part.steps.flatMap((step) => (step.kind === "rest" ? [] : [nameOf(step)])));
  }

  const step = steps[snapshot.step];

  if (!step || step.kind === "rest") {
    return "";
  }

  const before = [
    ...score.parts.slice(0, snapshot.part).flatMap((item) => item.steps),
    ...steps.slice(0, snapshot.step),
  ];

  // The microphone hears a screen reader, so a shape is described only the first time.
  return before.some((item) => isSame(item, step))
    ? nameOf(step)
    : [nameOf(step), positionOf(step.position)].filter(Boolean).join(". ");
}

/** Says each step to a learner who can't look at the screen. */
export function PlayAnnouncer({ score, snapshot }: { score: PlayScore; snapshot: PlaySnapshot }) {
  const t = useExtracted();
  const { spoken } = useNoteNames();
  const step = useStepWords({ score, snapshot });
  const { drawing } = score.instrument;
  const { stage, tuning } = snapshot;

  function words(): string {
    if (stage === "paused") {
      return t("Paused");
    }

    if (tuning && "strings" in drawing) {
      const note = spoken(drawing.strings[tuning.current]?.written ?? "");
      return t("Tune the {note} string", { note });
    }

    return stage === "playing" ? step : "";
  }

  return <StatusRegion className="sr-only">{words()}</StatusRegion>;
}
