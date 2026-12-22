import { noteToMidi } from "../activities/templates/_utils/music";
import { type NoteName } from "./contract";

const FIFTHS = "FCGDAEB";
const LETTERS = "CDEFGAB";
const FIFTHS_TO_C = 1;
const MINOR_FIFTHS = 3;
const MAX_FIFTHS = 7;
const OCTAVE = 12;

const SIGNS = { "#": 1, b: -1 } as const;

export function signOf(note: string): "" | "#" | "b" {
  const sign = note.charAt(1);
  return sign === "#" || sign === "b" ? sign : "";
}

type Sign = ReturnType<typeof signOf>;

export type Tonality = {
  /** The accidental each letter takes in the key signature. */
  signature: Readonly<Record<string, Sign>>;
  tonic: string;
};

function signKey({ flats, sharps }: { flats: string; sharps: string }): Record<string, Sign> {
  return Object.fromEntries([
    ...Array.from(LETTERS, (letter) => [letter, ""] as const),
    ...Array.from(sharps, (letter) => [letter, "#"] as const),
    ...Array.from(flats, (letter) => [letter, "b"] as const),
  ]);
}

/** Null for a key no signature writes, such as G# major. */
export function readTonality(tonality: string): Tonality | null {
  const isMinor = tonality.endsWith("m");
  const tonic = isMinor ? tonality.slice(0, -1) : tonality;
  const sign = signOf(tonic);

  const fifths =
    FIFTHS.indexOf(tonic.charAt(0)) -
    FIFTHS_TO_C +
    (sign === "" ? 0 : SIGNS[sign] * FIFTHS.length) -
    (isMinor ? MINOR_FIFTHS : 0);

  if (Math.abs(fifths) > MAX_FIFTHS) {
    return null;
  }

  const sharps = fifths > 0 ? FIFTHS.slice(0, fifths) : "";
  const flats = fifths < 0 ? FIFTHS.slice(fifths) : "";

  return { signature: signKey({ flats, sharps }), tonic };
}

/** The scale's step a note stands on from 1, whatever its octave; null when the key alters it. */
export function scaleDegree(note: NoteName, { signature, tonic }: Tonality): number | null {
  const letter = note.charAt(0);
  const steps = LETTERS.indexOf(letter) - LETTERS.indexOf(tonic.charAt(0));

  return signOf(note) === signature[letter]
    ? ((steps + LETTERS.length) % LETTERS.length) + 1
    : null;
}

/** The tonic nearest the middle of the written notes, as MIDI. */
export function nearestTonic(midis: readonly number[], { tonic }: Tonality): number {
  const base = noteToMidi(tonic) ?? 0;

  if (midis.length === 0) {
    return base;
  }

  const middle = (Math.min(...midis) + Math.max(...midis)) / 2;
  return base + Math.ceil((middle - base) / OCTAVE - 1 / 2) * OCTAVE;
}

function staffPlace(name: string, octave: number): number {
  return octave * LETTERS.length + LETTERS.indexOf(name.charAt(0));
}

/** Spells a degree of a key, with degree 1 at `octave`, 8 the tonic above and 0 the seventh below. */
export function noteAtDegree({
  degree,
  octave,
  tonality: { signature, tonic },
}: {
  degree: number;
  octave: number;
  tonality: Tonality;
}): NoteName {
  const place = staffPlace(tonic, octave) + degree - 1;
  const letter = LETTERS.charAt(place % LETTERS.length);

  return `${letter}${signature[letter] ?? ""}${Math.floor(place / LETTERS.length)}`;
}

/** The degree a note of the key stands on, counted from the tonic in `octave`. */
export function degreeAtNote({
  note,
  octave,
  tonality: { tonic },
}: {
  note: NoteName;
  octave: number;
  tonality: Tonality;
}): number {
  return staffPlace(note, Number(note.slice(-1))) - staffPlace(tonic, octave) + 1;
}
