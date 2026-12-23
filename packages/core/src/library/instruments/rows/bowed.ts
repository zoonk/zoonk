/* oxlint-disable no-magic-numbers -- Frets and fingers are the instrument's own data. */
import { type BowedInstrument } from "../contract";

const VIOLIN_FINGERS = [null, 1, 1, 2, 2, 3, 3, 4];

const VIOLIN_PLACES = {
  home: { octave: 4, tonality: "D" },
  notes: ["D4", "E4", "F#4", "G4", "A4", "B4", "C5", "D5"],
  wide: { octave: 4, tonality: "G" },
};

export const bowedInstruments: readonly BowedInstrument[] = [
  {
    ...VIOLIN_PLACES,
    clef: "treble",
    family: "bowed",
    fingers: VIOLIN_FINGERS,
    id: "violin",
    program: 40,
    range: ["G3", "B5"],
    soundsAt: 0,
    strings: ["G3", "D4", "A4", "E5"],
  },
  {
    ...VIOLIN_PLACES,
    clef: "alto",
    family: "bowed",
    fingers: VIOLIN_FINGERS,
    id: "viola",
    program: 41,
    range: ["C3", "E5"],
    soundsAt: 0,
    strings: ["C3", "G3", "D4", "A4"],
  },
  {
    clef: "bass",
    family: "bowed",
    fingers: [null, 1, 1, 2, 3, 4],
    home: { octave: 3, tonality: "D" },
    id: "cello",
    notes: ["D3", "E3", "F#3", "G3", "A3", "B3", "C4", "D4"],
    program: 42,
    range: ["C2", "D4"],
    soundsAt: 0,
    strings: ["C2", "G2", "D3", "A3"],
    wide: { octave: 3, tonality: "G" },
  },
  {
    clef: "bass",
    family: "bowed",
    fingers: [null, 1, 1, 2, 4],
    home: { octave: 3, tonality: "D" },
    id: "doubleBass",
    notes: ["D3", "E3", "F#3", "G3", "A3", "B3", "C#3", "B2", "A2"],
    program: 43,
    range: ["E2", "B3"],
    soundsAt: -12,
    strings: ["E1", "A1", "D2", "G2"],
  },
];
