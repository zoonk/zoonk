import { type WoodwindInstrument } from "../contract";

export const woodwindInstruments: readonly WoodwindInstrument[] = [
  {
    charts: [
      "https://www.wfg.woodwind.org/flute/fl_bas_1.html",
      "https://www.flutetunes.com/fingerings/basic-fingerings.php",
    ],
    clef: "treble",
    family: "woodwind",
    fingerings: {
      A4: ["thumb", "left1", "left2", "e-flat"],
      B4: ["thumb", "left1", "e-flat"],
      C5: ["left1", "e-flat"],
      D5: ["thumb", "left2", "left3", "right1", "right2", "right3"],
      E4: ["thumb", "left1", "left2", "left3", "right1", "right2", "e-flat"],
      F4: ["thumb", "left1", "left2", "left3", "right1", "e-flat"],
      G4: ["thumb", "left1", "left2", "left3", "e-flat"],
    },
    holes: [
      { finger: "thumb", hand: "left", id: "thumb", shape: "key", x: -1.2, y: 0.5 },
      { finger: "index", hand: "left", id: "left1", shape: "hole", x: 0, y: 0 },
      { finger: "middle", hand: "left", id: "left2", shape: "hole", x: 0, y: 1.2 },
      { finger: "ring", hand: "left", id: "left3", shape: "hole", x: 0, y: 2.4 },
      { finger: "index", hand: "right", id: "right1", shape: "hole", x: 0, y: 4.2 },
      { finger: "middle", hand: "right", id: "right2", shape: "hole", x: 0, y: 5.4 },
      { finger: "ring", hand: "right", id: "right3", shape: "hole", x: 0, y: 6.6 },
      { finger: "little", hand: "right", id: "e-flat", shape: "key", x: 0, y: 7.8 },
    ],
    id: "flute",
    notes: ["B4", "A4", "G4", "C5", "D5", "F4", "E4"],
    program: 73,
    range: ["C4", "C7"],
    soundsAt: 0,
  },
];
