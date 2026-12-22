import {
  type PlayLimits,
  type PlayScoreStep,
} from "@zoonk/core/library/instruments/play-score-contract";
import { type ListenTarget, type ListenerEvent } from "../../listening/listener";

export function isMatch(
  verdict: Exclude<ListenerEvent, { kind: "start" }>,
  { anyOctave }: Pick<PlayLimits, "anyOctave">,
): boolean {
  return verdict.kind === "chord"
    ? verdict.isRight
    : verdict.match === "right" || (anyOctave && verdict.match === "octave");
}

export function targetOf(
  step: PlayScoreStep | undefined,
  transpose: number | null,
): ListenTarget | null {
  if (!step || step.kind === "rest") {
    return null;
  }

  return step.kind === "note"
    ? { kind: "note", midi: step.midi + (transpose ?? 0) }
    : { kind: "chord", pitchClasses: step.pitchClasses };
}
