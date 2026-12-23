import { type Instrument } from "./contract";
import { type PlayPart } from "./play-contract";
import { type Tonality, signOf } from "./tonality";

/** `L:1/8`: a beat is a quarter note, so half a beat is one unit. */
const UNITS_PER_BEAT = 2;
const MIDDLE_OCTAVE = 4;
const ACCIDENTALS = { "": "=", "#": "^", b: "_" } as const;

type AbcStep = { beats: number; notes: readonly string[] };
type BarStep = AbcStep & { startsAt: number };

function abcOctave(letter: string, octave: number): string {
  return octave > MIDDLE_OCTAVE
    ? letter.toLowerCase() + "'".repeat(octave - MIDDLE_OCTAVE - 1)
    : letter + ",".repeat(MIDDLE_OCTAVE - octave);
}

function abcLength(beats: number): string {
  const units = beats * UNITS_PER_BEAT;
  return units === 1 ? "" : String(units);
}

/** The bar each step falls in, with where it starts in that bar. */
function toBars({
  beatsPerBar,
  pickup = 0,
  steps,
}: {
  beatsPerBar: number;
  pickup?: number;
  steps: readonly AbcStep[];
}): BarStep[][] {
  const offset = pickup > 0 ? beatsPerBar - pickup : 0;

  const starts = steps.map((_, index) =>
    steps.slice(0, index).reduce((sum, step) => sum + step.beats, offset),
  );

  const placed = steps.map((step, index) => ({ ...step, at: starts[index] ?? 0 }));
  const last = Math.floor((starts.at(-1) ?? 0) / beatsPerBar);

  return Array.from({ length: last + 1 }, (_, bar) =>
    placed.flatMap(({ at, ...step }) =>
      Math.floor(at / beatsPerBar) === bar ? [{ ...step, startsAt: at % beatsPerBar }] : [],
    ),
  );
}

function abcBar(steps: readonly BarStep[], { signature }: Tonality): string {
  /** An accidental lasts to the end of its bar on its own line of the staff. */
  const inForce = new Map<string, string>();
  const alteredLetters = new Set<string>();

  function abcNote(note: string): string {
    const letter = note.charAt(0);
    const octave = Number(note.slice(-1));
    const sign = signOf(note);
    const line = `${letter}${octave}`;
    const current = inForce.get(line) ?? signature[letter] ?? "";
    const isPlain = current === sign && (inForce.has(line) || !alteredLetters.has(letter));

    if (!isPlain) {
      inForce.set(line, sign);
      alteredLetters.add(letter);
    }

    return `${isPlain ? "" : ACCIDENTALS[sign]}${abcOctave(letter, octave)}`;
  }

  return steps
    .map(({ beats, notes, startsAt }, index) => {
      const written = notes.map((note) => abcNote(note)).join("");
      const sound = notes.length > 1 ? `[${written}]` : written || "z";
      const joinsBeam = index > 0 && beats < 1 && !Number.isInteger(startsAt);
      return `${index === 0 || joinsBeam ? "" : " "}${sound}${abcLength(beats)}`;
    })
    .join("");
}

export function partToAbc({
  clef,
  part: { beatsPerBar, pickup, tonality: written },
  steps,
  tonality,
}: {
  clef: Instrument["clef"];
  part: Pick<PlayPart, "beatsPerBar" | "pickup" | "tonality">;
  steps: readonly AbcStep[];
  tonality: Tonality;
}): string {
  const bars = toBars({ beatsPerBar, pickup, steps }).map((bar) => abcBar(bar, tonality));
  const key = clef === "treble" ? written : `${written} clef=${clef}`;

  return `X:1\nM:${beatsPerBar}/4\nL:1/8\nK:${key}\n${bars.join(" | ")} |]`;
}

/** A step that crosses a bar line has no single note to draw it with. */
export function crossesBar({
  beatsPerBar,
  pickup,
  steps,
}: Pick<PlayPart, "beatsPerBar" | "pickup"> & { steps: readonly { beats: number }[] }): boolean {
  return toBars({
    beatsPerBar,
    pickup,
    steps: steps.map(({ beats }) => ({ beats, notes: [] })),
  }).some((bar) => bar.some(({ beats, startsAt }) => startsAt + beats > beatsPerBar));
}
