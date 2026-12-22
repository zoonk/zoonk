import { CHORD } from "./listening-constants";

export type ChordCheck = {
  /** Notes that sound and don't belong, strongest first. */
  foreign: number[];
  isRight: boolean;
  /** Notes asked for that don't sound. */
  missing: number[];
  sounding: number[];
};

/** Checks the 12 notes' chances of sounding against the ones asked for. */
export function checkChord({
  asked,
  notes,
}: {
  asked: readonly number[];
  notes: readonly number[];
}): ChordCheck {
  const chance = (note: number) => notes[note] ?? 0;
  const all = notes.map((_, note) => note);
  const missing = asked.filter((note) => chance(note) < CHORD.missingBelow);

  const foreign = all
    .filter((note) => !asked.includes(note) && chance(note) > CHORD.otherAbove)
    .toSorted((a, b) => chance(b) - chance(a));

  return {
    foreign,
    isRight: missing.length === 0 && foreign.length === 0,
    missing,
    sounding: all.filter((note) => chance(note) > CHORD.soundingAbove),
  };
}
