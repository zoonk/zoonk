/**
 * Every sound the apps play, as notes. `pnpm sounds` renders it to the WAV files web, iOS and
 * Android ship, and writes the native apps' list of names and haptics, so this file imports nothing
 * and the script reads it as it is. Times are in seconds; `decay` is how long a note takes to fade
 * out; `level` is the sound's loudness in dB against today's right-answer chime.
 */

type Voice = "bell" | "crack" | "knock" | "mallet" | "pluck" | "shards" | "tap" | "wood";

export type SoundNote = {
  at: number;
  decay: number;
  gain?: number;
  glide?: string;
  glideSeconds?: number;
  pitch?: string;
  vibrato?: boolean;
  voice: Voice;
};

export type SoundHaptic = "heavy" | "light" | "rigid" | "selection" | "soft" | "success";

export type Sound = {
  haptics: readonly { at: number; kind: SoundHaptic }[];
  level: number;
  notes: readonly SoundNote[];
  /** How much of the small room's reflection it keeps, from 0 to 1. */
  room: number;
  use: string;
  /** Each play shifts its pitch by up to this share, so a sound heard fifty times never wears. */
  variation?: number;
};

export const SOUND_SAMPLE_RATE = 44_100;

export const SOUNDS = {
  crack: {
    haptics: [{ at: 0, kind: "rigid" }],
    level: -0.5,
    notes: [
      { at: 0, decay: 0.03, voice: "crack" },
      {
        at: 0.045,
        decay: 0.22,
        gain: 0.8,
        glide: "B5",
        glideSeconds: 0.07,
        pitch: "E5",
        voice: "mallet",
      },
    ],
    room: 0.1,
    use: "A right answer in a duel",
  },
  day: {
    haptics: [{ at: 0, kind: "success" }],
    level: 0.5,
    notes: [
      { at: 0, decay: 1.1, gain: 0.6, pitch: "C4", voice: "mallet" },
      { at: 0.025, decay: 1.1, gain: 0.6, pitch: "G4", voice: "mallet" },
      { at: 0.05, decay: 1.1, gain: 0.7, pitch: "C5", voice: "mallet" },
      { at: 0.075, decay: 1.1, gain: 0.7, pitch: "E5", voice: "mallet" },
      { at: 0.1, decay: 1.1, gain: 0.8, pitch: "G5", voice: "mallet" },
      { at: 0.1, decay: 0.9, gain: 0.08, pitch: "E6", voice: "bell" },
    ],
    room: 0.22,
    use: "Done for today",
  },
  done: {
    haptics: [
      { at: 0, kind: "light" },
      { at: 0.18, kind: "success" },
    ],
    level: 0.5,
    notes: [
      { at: 0, decay: 0.22, gain: 0.8, pitch: "E5", voice: "mallet" },
      { at: 0.09, decay: 0.22, gain: 0.85, pitch: "G5", voice: "mallet" },
      { at: 0.18, decay: 0.8, pitch: "C6", voice: "mallet" },
      { at: 0.18, decay: 0.6, gain: 0.35, pitch: "E5", voice: "mallet" },
      { at: 0.18, decay: 0.6, gain: 0.35, pitch: "G5", voice: "mallet" },
      { at: 0.18, decay: 0.55, gain: 0.1, pitch: "C7", voice: "bell" },
      { at: 0.3, decay: 0.45, gain: 0.05, pitch: "G7", voice: "bell" },
    ],
    room: 0.16,
    use: "A task's Done",
  },
  encore: {
    haptics: [{ at: 0, kind: "soft" }],
    level: 0,
    notes: [
      { at: 0, decay: 0.1, pitch: "D#4", voice: "pluck" },
      { at: 0.08, decay: 0.1, pitch: "E4", voice: "pluck" },
      { at: 0.19, decay: 0.16, pitch: "B4", voice: "pluck" },
      { at: 0.34, decay: 0.09, gain: 0.7, pitch: "G#4", vibrato: true, voice: "pluck" },
      { at: 0.43, decay: 0.09, gain: 0.6, pitch: "G#4", vibrato: true, voice: "pluck" },
      { at: 0.58, decay: 0.45, pitch: "E5", voice: "pluck" },
      { at: 0.58, decay: 0.4, gain: 0.08, pitch: "E6", voice: "bell" },
    ],
    room: 0.14,
    use: "A duel lost: the Trickster wins",
  },
  fanfare: {
    haptics: [
      { at: 0, kind: "heavy" },
      { at: 0.46, kind: "light" },
    ],
    level: 1.5,
    notes: [
      { at: 0, decay: 0.3, pitch: "G4", voice: "mallet" },
      { at: 0.1, decay: 0.3, pitch: "C5", voice: "mallet" },
      { at: 0.2, decay: 0.3, pitch: "E5", voice: "mallet" },
      { at: 0.3, decay: 0.35, pitch: "G5", voice: "mallet" },
      { at: 0.46, decay: 1.1, pitch: "C6", voice: "mallet" },
      { at: 0.46, decay: 0.9, gain: 0.3, pitch: "E5", voice: "mallet" },
      { at: 0.46, decay: 0.9, gain: 0.3, pitch: "G5", voice: "mallet" },
      { at: 0.46, decay: 0.8, gain: 0.12, pitch: "C7", voice: "bell" },
    ],
    room: 0.2,
    use: "A milestone and a certificate",
  },
  knock: {
    haptics: [{ at: 0, kind: "soft" }],
    level: -5,
    notes: [{ at: 0, decay: 0.08, pitch: "D4", voice: "knock" }],
    room: 0.08,
    use: "A wrong answer in a duel",
  },
  level: {
    haptics: [
      { at: 0, kind: "light" },
      { at: 0.26, kind: "success" },
    ],
    level: 1,
    notes: [
      { at: 0, decay: 0.3, gain: 0.8, pitch: "C5", voice: "mallet" },
      { at: 0.08, decay: 0.3, gain: 0.85, pitch: "E5", voice: "mallet" },
      { at: 0.16, decay: 0.35, gain: 0.9, pitch: "G5", voice: "mallet" },
      { at: 0.26, decay: 1, pitch: "C6", voice: "mallet" },
      { at: 0.26, decay: 0.8, gain: 0.35, pitch: "E5", voice: "mallet" },
      { at: 0.26, decay: 0.8, gain: 0.35, pitch: "G5", voice: "mallet" },
      { at: 0.26, decay: 0.7, gain: 0.12, pitch: "C7", voice: "bell" },
      { at: 0.38, decay: 0.55, gain: 0.07, pitch: "E7", voice: "bell" },
      { at: 0.48, decay: 0.5, gain: 0.05, pitch: "G7", voice: "bell" },
    ],
    room: 0.18,
    use: "A level, today's missions all done, and a chapter",
  },
  miss: {
    haptics: [{ at: 0, kind: "soft" }],
    level: -5,
    notes: [{ at: 0, decay: 0.11, pitch: "A4", voice: "wood" }],
    room: 0.08,
    use: "A wrong or part-right answer, and a first miss before Try again",
  },
  mission: {
    haptics: [
      { at: 0, kind: "light" },
      { at: 0.12, kind: "light" },
    ],
    level: -0.5,
    notes: [
      { at: 0, decay: 0.18, gain: 0.75, pitch: "G5", voice: "mallet" },
      { at: 0.06, decay: 0.18, gain: 0.8, pitch: "C6", voice: "mallet" },
      { at: 0.12, decay: 0.55, pitch: "E6", voice: "mallet" },
      { at: 0.12, decay: 0.6, gain: 0.14, pitch: "E7", voice: "bell" },
      { at: 0.2, decay: 0.45, gain: 0.07, pitch: "C7", voice: "bell" },
    ],
    room: 0.16,
    use: "A mission done, and a tenth of Energy",
  },
  right: {
    haptics: [
      { at: 0, kind: "light" },
      { at: 0.075, kind: "light" },
    ],
    level: 0,
    notes: [
      { at: 0, decay: 0.32, pitch: "E5", voice: "mallet" },
      { at: 0.075, decay: 0.42, pitch: "A5", voice: "mallet" },
      { at: 0.075, decay: 0.32, gain: 0.16, pitch: "A6", voice: "bell" },
    ],
    room: 0.12,
    use: "A right answer",
  },
  select: {
    haptics: [{ at: 0, kind: "selection" }],
    level: -10,
    notes: [{ at: 0, decay: 0.06, pitch: "G5", voice: "tap" }],
    room: 0.05,
    use: "A pick: an option, a word, a card",
    variation: 0.03,
  },
  shatter: {
    haptics: [
      { at: 0, kind: "heavy" },
      { at: 0.78, kind: "success" },
    ],
    level: 1.5,
    notes: [
      { at: 0, decay: 0.03, voice: "crack" },
      { at: 0.05, decay: 0.4, gain: 0.7, voice: "shards" },
      { at: 0.5, decay: 0.35, gain: 0.55, pitch: "G4", voice: "mallet" },
      { at: 0.5, decay: 0.35, gain: 0.55, pitch: "B4", voice: "mallet" },
      { at: 0.5, decay: 0.35, gain: 0.55, pitch: "D5", voice: "mallet" },
      { at: 0.78, decay: 0.9, gain: 0.5, pitch: "C5", voice: "mallet" },
      { at: 0.78, decay: 0.9, gain: 0.5, pitch: "E5", voice: "mallet" },
      { at: 0.78, decay: 0.9, gain: 0.6, pitch: "G5", voice: "mallet" },
      { at: 0.78, decay: 1, gain: 0.8, pitch: "C6", voice: "mallet" },
      { at: 0.78, decay: 0.8, gain: 0.1, pitch: "C7", voice: "bell" },
    ],
    room: 0.2,
    use: "A duel won: his shield breaks",
  },
  theme: {
    haptics: [],
    level: -0.5,
    notes: [
      { at: 0, decay: 0.12, pitch: "D#4", voice: "pluck" },
      { at: 0.1, decay: 0.12, pitch: "E4", voice: "pluck" },
      { at: 0.24, decay: 0.42, pitch: "B4", voice: "pluck" },
    ],
    room: 0.12,
    use: "The Trickster's intro",
  },
} as const satisfies Record<string, Sound>;

export type SoundName = keyof typeof SOUNDS;
