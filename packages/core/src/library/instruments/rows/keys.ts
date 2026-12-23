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
      {
        hand: "left",
        keys: [
          { finger: 5, note: "C3" },
          { finger: 2, note: "F3" },
          { finger: 1, note: "A3" },
        ],
        quality: "major",
        root: "F",
      },
      {
        hand: "left",
        keys: [
          { finger: 5, note: "C3" },
          { finger: 3, note: "E3" },
          { finger: 1, note: "A3" },
        ],
        quality: "minor",
        root: "A",
      },
    ],
    clef: "treble",
    family: "keys",
    hands: [
      { hand: "right", lowest: "C4" },
      { hand: "left", lowest: "F3" },
      { hand: "left", lowest: "C3" },
    ],
    home: { octave: 4, tonality: "C" },
    id: "piano",
    notes: ["E4", "D4", "C4", "F4", "G4", "E3", "D3", "C3", "B3", "A3", "G3"],
    program: 0,
    range: ["C2", "B6"],
    soundsAt: 0,
  },
  {
    chords: [],
    clef: "treble",
    family: "keys",
    hands: [{ hand: "right", lowest: "C4" }],
    home: { octave: 4, tonality: "C" },
    id: "accordion",
    notes: ["E4", "D4", "C4", "F4", "G4", "A4", "Bb4", "C5"],
    program: 21,
    range: ["F3", "A6"],
    soundsAt: 0,
    wide: { octave: 4, tonality: "F" },
  },
];
