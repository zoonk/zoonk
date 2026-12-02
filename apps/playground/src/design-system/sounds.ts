import { type SoundName } from "@zoonk/ui/lib/sounds";

/**
 * The notes live in `@zoonk/ui/lib/sound-score`, `pnpm sounds` renders them for every app, and
 * `/design/sounds` plays each one.
 */

export const SOUND_GROUPS: readonly { names: readonly SoundName[]; title: string }[] = [
  { names: ["select", "right", "miss", "done"], title: "Every lesson" },
  { names: ["mission", "level", "fanfare", "day"], title: "Progress" },
  { names: ["theme", "crack", "knock", "shatter", "encore"], title: "The Trickster" },
];

export const SOUND_RULES: readonly string[] = [
  "One family: short notes on a soft mallet, a wooden tap and a small bell, in one warm room, never louder than today's right-answer chime and well under speech.",
  "A sound marks what just happened, once: never on a reload, a revisit or the way back, and never over itself.",
  "A sound never holds anything up: the next press works from its first millisecond, and a sound that isn't ready in time is dropped, never played late.",
  "Sounds play only with the learner's Sounds setting on (on by default). The haptic follows the device's own setting, so it still plays with Sounds off.",
  "The app's own audio wins: while a word is spoken or the microphone listens, effects are dropped.",
  "Nothing is said only by a sound: with Sounds off, every fact is still on the screen.",
];

export const HAPTIC_LABELS = {
  heavy: "Heavy tap",
  light: "Light tap",
  rigid: "Sharp tap",
  selection: "Tick",
  soft: "Soft tap",
  success: "Success",
} as const;
