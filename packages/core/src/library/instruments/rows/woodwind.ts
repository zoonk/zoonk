import { type KeyPlace, type WoodwindInstrument } from "../contract";
import { type InstrumentHole } from "../play-position-contract";

const LEFT = ["left1", "left2", "left3"];
const BOTH_HANDS = [...LEFT, "right1", "right2", "right3"];

const IN_G = {
  home: { octave: 4, tonality: "G" },
  notes: ["B4", "A4", "G4", "C5", "D5", "E5", "F#4", "E4", "D4"],
} satisfies { home: KeyPlace; notes: readonly string[] };

/** The six holes under the first three fingers of each hand, which every woodwind has. */
const mainHoles: readonly InstrumentHole[] = [
  { finger: "index", hand: "left", id: "left1", shape: "hole", x: 0, y: 0 },
  { finger: "middle", hand: "left", id: "left2", shape: "hole", x: 0, y: 1.2 },
  { finger: "ring", hand: "left", id: "left3", shape: "hole", x: 0, y: 2.4 },
  { finger: "index", hand: "right", id: "right1", shape: "hole", x: 0, y: 4.2 },
  { finger: "middle", hand: "right", id: "right2", shape: "hole", x: 0, y: 5.4 },
  { finger: "ring", hand: "right", id: "right3", shape: "hole", x: 0, y: 6.6 },
];

const flute = {
  ...IN_G,
  charts: [
    "https://www.wfg.woodwind.org/flute/fl_bas_1.html",
    "https://www.yamaha.com/en/musical_instrument_guide/common/images/flute/fingering.pdf",
  ],
  clef: "treble",
  family: "woodwind",
  fingerings: {
    A4: ["thumb", "left1", "left2", "e-flat"],
    B4: ["thumb", "left1", "e-flat"],
    C5: ["left1", "e-flat"],
    D4: ["thumb", ...BOTH_HANDS],
    D5: ["thumb", "left2", "left3", "right1", "right2", "right3"],
    E4: ["thumb", ...LEFT, "right1", "right2", "e-flat"],
    E5: ["thumb", ...LEFT, "right1", "right2", "e-flat"],
    "F#4": ["thumb", ...LEFT, "right3", "e-flat"],
    G4: ["thumb", ...LEFT, "e-flat"],
  },
  holes: [
    { finger: "thumb", hand: "left", id: "thumb", shape: "key", x: -1.2, y: 0.5 },
    ...mainHoles,
    { finger: "little", hand: "right", id: "e-flat", shape: "key", x: 0, y: 7.8 },
  ],
} satisfies Omit<WoodwindInstrument, "id" | "program" | "range" | "soundsAt">;

const saxophone = {
  ...IN_G,
  charts: [
    "https://www.wfg.woodwind.org/sax/sax_bas_1.html",
    "https://www.yamaha.com/en/musical_instrument_guide/saxophone/play/play002.html",
  ],
  clef: "treble",
  family: "woodwind",
  fingerings: {
    A4: ["left1", "left2"],
    B4: ["left1"],
    C5: ["left2"],
    D4: BOTH_HANDS,
    D5: ["octave", ...BOTH_HANDS],
    E4: [...LEFT, "right1", "right2"],
    E5: ["octave", ...LEFT, "right1", "right2"],
    "F#4": [...LEFT, "right2"],
    G4: LEFT,
  },
  holes: [
    { finger: "thumb", hand: "left", id: "octave", shape: "key", x: -1.2, y: 0 },
    ...mainHoles,
  ],
  range: ["Bb3", "F6"],
} satisfies Omit<WoodwindInstrument, "id" | "program" | "soundsAt">;

export const woodwindInstruments: readonly WoodwindInstrument[] = [
  { ...flute, id: "flute", program: 73, range: ["C4", "C7"], soundsAt: 0 },
  { ...flute, id: "piccolo", program: 72, range: ["D4", "C7"], soundsAt: 12 },
  { ...saxophone, id: "sopranoSax", program: 64, soundsAt: -2 },
  { ...saxophone, id: "altoSax", program: 65, soundsAt: -9 },
  { ...saxophone, id: "tenorSax", program: 66, soundsAt: -14 },
  {
    ...IN_G,
    charts: [
      "https://www.wfg.woodwind.org/oboe/ob_bas_1.html",
      "https://www.yamaha.com/en/musical_instrument_guide/oboe/play/play004.html",
    ],
    clef: "treble",
    family: "woodwind",
    fingerings: {
      A4: ["left1", "left2"],
      B4: ["left1"],
      C5: ["left1", "right1"],
      D4: BOTH_HANDS,
      D5: ["half-hole", "left2", "left3", "right1", "right2", "right3"],
      E4: [...LEFT, "right1", "right2"],
      E5: ["octave", ...LEFT, "right1", "right2"],
      "F#4": [...LEFT, "right1"],
      G4: LEFT,
    },
    holes: [
      { finger: "thumb", hand: "left", id: "octave", shape: "key", x: -1.2, y: 0 },
      /** The first key's lower plate: the finger rolls onto it and leaves the small hole above open. */
      { finger: "index", hand: "left", id: "half-hole", shape: "key", x: 0.9, y: 0.4 },
      ...mainHoles,
    ],
    id: "oboe",
    program: 68,
    range: ["Bb3", "D6"],
    soundsAt: 0,
  },
  {
    charts: [
      "https://www.wfg.woodwind.org/clarinet/cl_bas_1.html",
      "https://www.yamaha.com/en/musical_instrument_guide/common/images/clarinet/fingering.pdf",
    ],
    clef: "treble",
    family: "woodwind",
    fingerings: {
      A3: ["thumb", ...LEFT, "right1", "right2"],
      A4: ["a-key"],
      B3: ["thumb", ...LEFT, "right2"],
      C4: ["thumb", ...LEFT],
      D4: ["thumb", "left1", "left2"],
      E4: ["thumb", "left1"],
      F4: ["thumb"],
      G3: ["thumb", ...BOTH_HANDS],
      G4: [],
    },
    holes: [
      { finger: "thumb", hand: "left", id: "thumb", shape: "hole", x: -1.4, y: 0 },
      { finger: "index", hand: "left", id: "a-key", shape: "key", x: 0, y: -1.2 },
      ...mainHoles,
    ],
    home: { octave: 4, tonality: "C" },
    id: "clarinet",
    notes: ["E4", "D4", "C4", "F4", "G4", "A4", "B3", "A3", "G3"],
    program: 71,
    range: ["E3", "C6"],
    soundsAt: -2,
  },
  {
    charts: [
      "https://www.wfg.woodwind.org/bassoon/basn_bas_1.html",
      "https://www.yamaha.com/en/musical_instrument_guide/common/images/bassoon/fingering.pdf",
    ],
    clef: "bass",
    family: "woodwind",
    fingerings: {
      A2: ["whisper", ...LEFT, "right1", "right2"],
      A3: [...LEFT, "right1", "right2"],
      B2: ["whisper", ...LEFT, "right1"],
      C3: ["whisper", ...LEFT],
      D3: ["whisper", "left1", "left2"],
      E3: ["whisper", "left1"],
      F3: ["whisper"],
      G2: ["whisper", ...BOTH_HANDS],
      G3: ["whisper", "half-hole", "left2", "left3", "e-flat", "right1", "right2", "right3"],
    },
    holes: [
      { finger: "thumb", hand: "left", id: "whisper", shape: "key", x: -1.4, y: 1.2 },
      /** The lower half of the first hole: the finger rolls down and leaves the upper half open. */
      { finger: "index", hand: "left", id: "half-hole", shape: "key", x: 0.9, y: 0.4 },
      ...mainHoles,
      { finger: "little", hand: "left", id: "e-flat", shape: "key", x: 1.2, y: 2.8 },
    ],
    home: { octave: 3, tonality: "C" },
    id: "bassoon",
    notes: ["E3", "D3", "C3", "F3", "G3", "A3", "B2", "A2", "G2"],
    program: 70,
    range: ["Bb1", "G4"],
    soundsAt: 0,
  },
];
