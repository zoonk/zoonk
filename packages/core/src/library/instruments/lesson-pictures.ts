import { type LessonKey } from "./method/lesson-keys";
import { type InstrumentId } from "./play-contract";

/** The icon library has a drawing of these. No lesson shows another instrument than its own. */
const OWN_PICTURES: Partial<Record<InstrumentId, string>> = {
  accordion: "accordion",
  guitar: "guitar",
  piano: "piano",
  trumpet: "trumpet",
  violin: "violin",
  voice: "microphone",
};

/** The thing each lesson shows, by its name in the icon library. No two are alike on one path. */
const LESSON_PICTURES: Record<LessonKey, string> = {
  "amazing-grace": "dove",
  "bass-line": "headphones",
  "change-in-time": "stopwatch",
  "chord-song": "microphone",
  concert: "stage",
  "fifth-note": "hand",
  "first-chord": "wind chime",
  "first-notes": "music note",
  "first-sound": "sound wave",
  "four-chords": "headphones",
  "fourth-chord": "stepping stones",
  "fourth-note": "staircase",
  "happy-birthday": "birthday cake",
  "hold-and-rest": "pause button",
  "jingle-bells": "bell",
  jump: "bouncing ball",
  leaps: "stepping stones",
  "left-hand": "open hands",
  "long-and-short": "sustained note",
  "mary-had-a-little-lamb": "songbird",
  "more-notes": "tuning fork",
  "next-notes": "party balloon",
  "ode-in-time": "conductor baton",
  "ode-to-joy": "sun",
  "on-the-beat": "metronome",
  saints: "parade float",
  "second-chord": "domino pair",
  "second-note": "seesaw",
  "sixth-note": "ladder",
  steady: "sound wave",
  strum: "metronome",
  "strum-twice": "seesaw",
  "third-chord": "stack",
  "third-note": "stack",
  twinkle: "star",
  "twinkle-in-time": "rocket",
  "two-per-beat": "domino",
  "wide-leaps": "mountain",
};

const FIRST_LESSONS = new Set<LessonKey>(["first-notes", "first-sound"]);

/** Best first: a lesson shows the first one that's drawn. */
export function listLessonPictures({
  instrument,
  key,
}: {
  instrument: InstrumentId;
  key: LessonKey;
}): string[] {
  const own = FIRST_LESSONS.has(key) && OWN_PICTURES[instrument];
  return own ? [own, LESSON_PICTURES[key]] : [LESSON_PICTURES[key]];
}
