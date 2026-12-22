import { type BrassInstrument } from "../contract";

export const brassInstruments: readonly BrassInstrument[] = [
  {
    clef: "treble",
    family: "brass",
    fundamental: "C3",
    id: "trumpet",
    mechanism: "valves",
    notes: ["C4", "D4", "E4", "G4", "F4", "A4"],
    program: 56,
    range: ["F#3", "C6"],
    soundsAt: -2,
  },
  {
    clef: "bass",
    family: "brass",
    fundamental: "Bb1",
    id: "trombone",
    mechanism: "slide",
    notes: ["Bb3", "C4", "D4", "F3", "Eb3", "G3", "A3"],
    program: 57,
    range: ["E2", "F4"],
    soundsAt: 0,
  },
];
