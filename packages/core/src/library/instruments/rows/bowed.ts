/* oxlint-disable no-magic-numbers -- Frets and fingers are the instrument's own data. */
import { type BowedInstrument } from "../contract";

export const bowedInstruments: readonly BowedInstrument[] = [
  {
    clef: "treble",
    family: "bowed",
    fingers: [null, 1, 1, 2, 2, 3, 3, 4],
    id: "violin",
    notes: ["A4", "E5", "B4", "C#5", "D5", "D4", "E4", "F#4", "G4", "F#5"],
    program: 40,
    range: ["G3", "B5"],
    soundsAt: 0,
    strings: ["G3", "D4", "A4", "E5"],
  },
];
