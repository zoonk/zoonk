import { type Tune } from "./contract";
import { type PlayPart } from "./play-contract";
import { noteAtDegree, readTonality } from "./tonality";

/** A tune written for one instrument: its first degree is the key's tonic in `octave`. */
export function tuneSteps({
  octave,
  tonality,
  tune,
}: {
  octave: number;
  tonality: string;
  tune: Pick<Tune, "id" | "steps">;
}): PlayPart["steps"] {
  const key = readTonality(tonality);

  if (!key) {
    throw new Error(`The tune ${tune.id} can't be written in ${tonality}`);
  }

  return tune.steps.map((step) => ({
    beats: step.beats,
    sound:
      "rest" in step
        ? { kind: "rest" }
        : {
            kind: "note",
            note: noteAtDegree({ alter: step.alter, degree: step.degree, octave, tonality: key }),
          },
  }));
}
