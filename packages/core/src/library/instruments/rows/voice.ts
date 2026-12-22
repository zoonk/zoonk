import { type VoiceInstrument } from "../contract";

export const voiceInstruments: readonly VoiceInstrument[] = [
  {
    clef: "treble",
    family: "voice",
    home: { octave: 4, tonality: "C" },
    id: "voice",
    notes: ["E4", "D4", "C4", "F4", "G4", "A4", "B3", "A3", "G3"],
    program: 52,
    range: ["G3", "E5"],
    soundsAt: 0,
  },
];
