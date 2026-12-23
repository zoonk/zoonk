import { CHORD } from "./listening-constants";

export type ChordCheck = {
  /** Notes that sound and don't belong, strongest first. */
  foreign: number[];
  isRight: boolean;
  /** Notes asked for that don't sound. */
  missing: number[];
  sounding: number[];
};

/**
 * Checks the 12 notes' chances of sounding against the ones asked for. In time there's no second
 * strum to fix a doubt, so one note may go unheard when nothing foreign sounds.
 */
export function checkChord({
  asked,
  inTime = false,
  notes,
}: {
  asked: readonly number[];
  inTime?: boolean;
  notes: readonly number[];
}): ChordCheck {
  const chance = (note: number) => notes[note] ?? 0;
  const all = notes.map((_, note) => note);
  const missing = asked.filter((note) => chance(note) < CHORD.missingBelow);

  const foreign = all
    .filter((note) => !asked.includes(note) && chance(note) > CHORD.otherAbove)
    .toSorted((a, b) => chance(b) - chance(a));

  const sounding = all.filter((note) => chance(note) > CHORD.soundingAbove);

  const isHeard = inTime
    ? missing.length <= 1 &&
      sounding.filter((note) => asked.includes(note)).length >= CHORD.minSounding
    : missing.length === 0;

  return { foreign, isRight: isHeard && foreign.length === 0, missing, sounding };
}
