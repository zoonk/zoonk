import { type ListenTarget } from "../listener";

export type TestItem = {
  chord?: { quality: "major" | "minor"; root: string };
  /** What the player reads: some wind instruments write a note higher than it sounds. */
  shownMidi?: number;
  target: Extract<ListenTarget, { kind: "chord" | "note" }>;
};

export type TestInstrument = {
  chords?: string;
  drawing?: "guitar" | "piano";
  kind: "clap" | "instrument" | "sing";
  name: string;
  /** Names split by spaces, as are the chords and the open strings. */
  notes: string;
  strings?: string;
  writtenAbove?: number;
};

export const TEST_INSTRUMENTS: readonly TestInstrument[] = [
  {
    chords: "Em Am E C G D A Dm",
    drawing: "guitar",
    kind: "instrument",
    name: "Guitar",
    notes: "E2 A2 D3 G3 B3 E4 C3 E3 C4 G4",
    strings: "E2 A2 D3 G3 B3 E4",
  },
  {
    chords: "C F G Am Dm Em D Bb",
    drawing: "piano",
    kind: "instrument",
    name: "Piano",
    notes: "C4 E4 G4 D4 F4 A4 C5 B3 F#4 C3",
  },
  {
    chords: "C Am F G Em D A Dm",
    kind: "instrument",
    name: "Ukulele",
    notes: "G4 C4 E4 A4 D4 F4 B4 C5 D5 F#4",
    strings: "G4 C4 E4 A4",
  },
  {
    kind: "instrument",
    name: "Bass",
    notes: "E1 A1 D2 G2 F1 C2 E2 B1 G1 A2",
    strings: "E1 A1 D2 G2",
  },
  {
    chords: "G C D Em Am A F Dm",
    kind: "instrument",
    name: "Mandolin",
    notes: "G3 D4 A4 E5 A3 E4 B4 B3 G4 D5",
    strings: "G3 D4 A4 E5",
  },
  {
    kind: "instrument",
    name: "Violin",
    notes: "G3 D4 A4 E5 B3 E4 F#4 B4 D5 G5",
    strings: "G3 D4 A4 E5",
  },
  {
    kind: "instrument",
    name: "Cello",
    notes: "C2 G2 D3 A3 E2 A2 B2 E3 G3 C4",
    strings: "C2 G2 D3 A3",
  },
  { kind: "instrument", name: "Flute", notes: "G4 A4 B4 C5 D5 E5 F5 G5 A5 F4" },
  {
    kind: "instrument",
    name: "Clarinet",
    notes: "Bb3 C4 D4 Eb4 F4 G3 F3 G4 Bb4 C5",
    writtenAbove: 2,
  },
  {
    kind: "instrument",
    name: "Trumpet",
    notes: "Bb3 C4 D4 Eb4 F4 G4 A4 Bb4 C5 F4",
    writtenAbove: 2,
  },
  {
    kind: "instrument",
    name: "Alto sax",
    notes: "Bb3 C4 D4 Eb4 F4 G4 A4 Bb4 G3 F3",
    writtenAbove: 9,
  },
  { kind: "sing", name: "Your voice", notes: "" },
  { kind: "clap", name: "Clapping", notes: "" },
];
