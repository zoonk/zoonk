/* oxlint-disable no-magic-numbers -- Frets and fingers are the instrument's own data. */
import { type FrettedInstrument } from "../contract";

export const frettedInstruments: readonly FrettedInstrument[] = [
  {
    chords: [
      {
        fingers: [null, 2, 3, null, null, null],
        frets: [0, 2, 2, 0, 0, 0],
        quality: "minor",
        root: "E",
      },
      {
        fingers: [null, null, null, 1, 3, 2],
        frets: [null, null, 0, 2, 3, 2],
        quality: "major",
        root: "D",
      },
      {
        fingers: [null, 3, 2, null, 1, null],
        frets: [null, 3, 2, 0, 1, 0],
        quality: "major",
        root: "C",
      },
    ],
    clef: "treble",
    family: "frets",
    fingers: [null, 1, 2, 3, 4, 4],
    id: "guitar",
    notes: ["E5", "D5", "C5", "F5", "G5", "B4", "G4", "A4"],
    program: 24,
    range: ["E3", "E6"],
    soundsAt: -12,
    strings: ["E2", "A2", "D3", "G3", "B3", "E4"],
  },
];
