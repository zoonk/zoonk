import { type KeyedInstrument } from "../contract";

export const keyedInstruments: readonly KeyedInstrument[] = [
  {
    chords: [
      {
        hand: "left",
        keys: [
          { finger: 5, note: "C3" },
          { finger: 3, note: "E3" },
          { finger: 1, note: "G3" },
        ],
        quality: "major",
        root: "C",
      },
      {
        hand: "left",
        keys: [
          { finger: 5, note: "B2" },
          { finger: 2, note: "F3" },
          { finger: 1, note: "G3" },
        ],
        quality: "dominant7",
        root: "G",
      },
    ],
    clef: "treble",
    family: "keys",
    hands: [
      { hand: "left", lowest: "C3" },
      { hand: "right", lowest: "C4" },
    ],
    id: "piano",
    notes: ["E4", "D4", "C4", "F4", "G4", "C3", "D3", "E3", "F3", "G3"],
    program: 0,
    range: ["C2", "B6"],
    soundsAt: 0,
  },
];
