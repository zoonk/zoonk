"use client";

import { type PlayScore } from "@zoonk/core/library/instruments/play-score-contract";
import { StatusRegion } from "@zoonk/learn/_components/status-region";
import { useExtracted, useFormatter } from "next-intl";
import { usePositionWords } from "../_components/instruments/use-position-words";
import { useStringName } from "../_utils/use-music-labels";
import { type PlaySnapshot } from "./play-context";
import { isSameStep, partSequence } from "./play-sequence";
import { useSpokenStepName } from "./use-step-name";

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
  return before.some((item) => isSameStep(item, step))
    ? nameOf(step)
    : [nameOf(step), positionOf(step)].filter(Boolean).join(". ");
}

/** Says each step to a learner who can't look at the screen. */
export function PlayAnnouncer({ score, snapshot }: { score: PlayScore; snapshot: PlaySnapshot }) {
  const t = useExtracted();
  const stringName = useStringName();
  const step = useStepWords({ score, snapshot });
  const { drawing } = score.instrument;
  const { stage, tuning } = snapshot;

  function words(): string {
    if (stage === "paused") {
      return t({
        description: "[playing] Said when a set played on an instrument stops for a while.",
        id: "playPaused",
        message: "Paused",
      });
    }

    if (tuning && "strings" in drawing) {
      const note = stringName(drawing.strings[tuning.current]?.written ?? "");

      if (tuning.direction === "higher") {
        return t({
          description: "Said by a screen reader: the string sounds too low, so tighten it.",
          message: "Tune the {note} string higher",
          values: { note },
        });
      }

      return tuning.direction === "lower"
        ? t({
            description: "Said by a screen reader: the string sounds too high, so loosen it.",
            message: "Tune the {note} string lower",
            values: { note },
          })
        : t("Tune the {note} string", { note });
    }

    return stage === "playing" ? step : "";
  }

  return <StatusRegion className="sr-only">{words()}</StatusRegion>;
}
