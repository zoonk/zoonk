import { type TuneStep } from "./contract";
import { type PlayPart } from "./play-contract";
import { noteAtDegree, readTonality } from "./tonality";

const TOKEN = /^(?<degree>z|-?\d+)(?<low>,?)(?::(?<beats>[\d.]+))?$/u;
const SCALE_DEGREES = 7;

/**
 * Reads `5,:.5 1:2 z`: degrees of the scale, with a comma for the octave below and beats after a
 * colon (one when left out). `z` is a rest, and `|` only helps the eye find the bars.
 */
export function line(text: string): TuneStep[] {
  return text
    .split(" ")
    .filter((token) => token !== "|")
    .map((token) => {
      const { beats = "1", degree = "", low } = TOKEN.exec(token)?.groups ?? {};

      if (degree === "") {
        throw new Error(`"${token}" isn't a step`);
      }

      return degree === "z"
        ? { beats: Number(beats), rest: true }
        : { beats: Number(beats), degree: Number(degree) - (low ? SCALE_DEGREES : 0) };
    });
}

/** Steps of a scale as an instrument's music writes them: degree 1 is the key's tonic in `octave`. */
export function tuneSteps({
  octave,
  steps,
  tonality,
}: {
  octave: number;
  steps: readonly TuneStep[];
  tonality: string;
}): PlayPart["steps"] {
  const key = readTonality(tonality);

  if (!key) {
    throw new Error(`No key signature writes ${tonality}`);
  }

  return steps.map((step) => ({
    beats: step.beats,
    sound:
      "rest" in step
        ? { kind: "rest" }
        : { kind: "note", note: noteAtDegree({ degree: step.degree, octave, tonality: key }) },
  }));
}
