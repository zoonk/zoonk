import { CENTS, TUNER } from "./listening-constants";

export type StringReading = {
  /** Below zero is flat, above is sharp. */
  cents: number;
  isInTune: boolean;
  stringIndex: number;
};

/** Which string a steady pitch belongs to, and how far off it is. */
export function readString({
  midi,
  strings,
}: {
  midi: number;
  strings: readonly number[];
}): StringReading | null {
  const nearest = strings
    .map((open, stringIndex) => ({ distance: midi - open, stringIndex }))
    .toSorted((a, b) => Math.abs(a.distance) - Math.abs(b.distance))[0];

  if (!nearest) {
    return null;
  }

  const cents = Math.round(nearest.distance * CENTS);

  return {
    cents,
    isInTune: Math.abs(cents) <= TUNER.inTuneCents,
    stringIndex: nearest.stringIndex,
  };
}
