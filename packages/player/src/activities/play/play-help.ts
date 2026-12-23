import { type PlayScoreStep } from "@zoonk/core/library/instruments/play-score-contract";

const OCTAVE = 12;
const MISSED_TWICE = 2;

/** The string or key to ring: `midi` is null when nothing says which one it is. */
export type PlayHint = { midi: number | null };

function soundingAt({ position }: Extract<PlayScoreStep, { kind: "chord" }>): number[] {
  if (position.kind === "frets") {
    return position.strings.flatMap((string) => (string ? [string.midi] : []));
  }

  return position.kind === "keys" ? position.keys.map((key) => key.midi) : [];
}

/** The one string or key that carries a note missing from two tries. Two that share it can't be told apart. */
export function findHint({
  missing,
  step,
}: {
  missing: readonly (readonly number[])[];
  step: PlayScoreStep;
}): PlayHint {
  if (step.kind !== "chord") {
    return { midi: null };
  }

  const note = step.pitchClasses.find(
    (pitch) => missing.filter((tried) => tried.includes(pitch)).length >= MISSED_TWICE,
  );

  const carriers = soundingAt(step).filter((midi) => midi % OCTAVE === note);
  return { midi: carriers.length === 1 ? (carriers[0] ?? null) : null };
}
