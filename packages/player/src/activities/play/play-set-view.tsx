"use client";

import { type PlayScore } from "@zoonk/core/library/instruments/play-score-contract";
import { HumView } from "./hum-view";
import { PlayAnnouncer } from "./play-announcer";
import { PlayBar } from "./play-bar";
import { usePlayMenu } from "./play-menu";
import { StepView } from "./step-view";
import { TunerView } from "./tuner-view";
import { useLeftHanded } from "./use-left-handed";
import { type PlaySet } from "./use-play-set";

function SetStage({
  isFlipped,
  score,
  set,
}: {
  isFlipped: boolean;
  score: PlayScore;
  set: PlaySet;
}) {
  const { hummed, part: index, stage, tuning } = set.snapshot;
  const { drawing } = score.instrument;
  const part = score.parts[index];

  if (tuning && "strings" in drawing) {
    return <TunerView strings={drawing.strings} tuning={tuning} />;
  }

  if (stage === "humming") {
    return <HumView share={hummed} />;
  }

  return part ? <StepView isFlipped={isFlipped} part={part} score={score} set={set} /> : null;
}

/** The set under way, hands-free: its stage and the bar that shows it's listening. */
export function PlaySetView({ score, set }: { score: PlayScore; set: PlaySet }) {
  const [isFlipped, setIsFlipped] = useLeftHanded();

  usePlayMenu({
    hasStrings: "strings" in score.instrument.drawing,
    isFlipped,
    onFlip: setIsFlipped,
    set,
  });

  return (
    <>
      <SetStage isFlipped={isFlipped} score={score} set={set} />
      <PlayAnnouncer score={score} snapshot={set.snapshot} />
      <PlayBar set={set} />
    </>
  );
}
