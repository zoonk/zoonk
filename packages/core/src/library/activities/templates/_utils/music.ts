import { MS_PER_MINUTE } from "@zoonk/utils/date";

const SOLFEGE: Partial<Record<string, string[]>> = {
  es: ["Do", "Re", "Mi", "Fa", "Sol", "La", "Si"],
  fr: ["Do", "Ré", "Mi", "Fa", "Sol", "La", "Si"],
  it: ["Do", "Re", "Mi", "Fa", "Sol", "La", "Si"],
  ja: ["ド", "レ", "ミ", "ファ", "ソ", "ラ", "シ"],
  ko: ["도", "레", "미", "파", "솔", "라", "시"],
  pt: ["Dó", "Ré", "Mi", "Fá", "Sol", "Lá", "Si"],
  tr: ["Do", "Re", "Mi", "Fa", "Sol", "La", "Si"],
};

const PITCH_CLASSES = 12;

/** Allow audio-device latency without excusing performances shifted onto the wrong beats. */
const MAX_EARLY_SHIFT_MS = 80;
const MAX_LATE_SHIFT_MS = 300;

const MAX_CALIBRATED_SHIFT_MS = 60;

export const MIN_DEVICE_DELAY_MS = -100;
export const MAX_DEVICE_DELAY_MS = 500;

const CHROMATIC_LETTERS = "C_D_EF_G_A_B";

export const CHORD_QUALITIES = [
  "augmented",
  "diminished",
  "dominant7",
  "major",
  "major7",
  "minor",
  "minor7",
] as const;

export type ChordQuality = (typeof CHORD_QUALITIES)[number];

const INTERVAL_NAMES = [
  "m2",
  "M2",
  "m3",
  "M3",
  "P4",
  "TT",
  "P5",
  "m6",
  "M6",
  "m7",
  "M7",
  "P8",
] as const;

export type IntervalName = (typeof INTERVAL_NAMES)[number];

const CHORD_INTERVALS = {
  augmented: ["M3", "m6"],
  diminished: ["m3", "TT"],
  dominant7: ["M3", "P5", "m7"],
  major: ["M3", "P5"],
  major7: ["M3", "P5", "M7"],
  minor: ["m3", "P5"],
  minor7: ["m3", "P5", "m7"],
} as const satisfies Record<ChordQuality, readonly IntervalName[]>;

export function semitones(interval: IntervalName): number {
  return INTERVAL_NAMES.indexOf(interval) + 1;
}

export const NOTE_PATTERN = /^[A-G](?:#|b)?[0-8]?$/u;

export function chordIntervals(quality: ChordQuality): readonly IntervalName[] {
  return CHORD_INTERVALS[quality];
}

export function pitchClass(note: string): number | null {
  if (!NOTE_PATTERN.test(note)) {
    return null;
  }

  const base = CHROMATIC_LETTERS.indexOf(note.charAt(0));
  const accidental = { "#": 1, b: -1 }[note.charAt(1)] ?? 0;

  return (base + accidental + PITCH_CLASSES) % PITCH_CLASSES;
}

/** "Cis", "Es" and "As", with H for B and B for B flat: notes are words in German and Polish, never a letter with a sign. */
function germanNoteName(letter: string, accidental: string): string {
  if (letter === "B" && accidental === "b") {
    return "B";
  }

  const stem = letter === "B" ? "H" : letter;

  if (accidental.startsWith("#")) {
    return `${stem}${"is".repeat(accidental.length)}`;
  }

  const flats = "es".repeat(accidental.length);
  return /[AE]/u.test(stem) ? `${stem}${flats.slice(1)}` : `${stem}${flats}`;
}

const NAMES_NOTES_IN_WORDS = new Set(["de", "pl"]);

/** Notes are ド and 도 on the keys, but a chord or a guitar string goes by its letter. */
const NAMES_CHORDS_BY_LETTER = new Set(["ja", "ko"]);

function nameNote({
  locale,
  note,
  syllables,
}: {
  locale: string;
  note: string;
  syllables?: readonly string[];
}): string {
  const letter = note.charAt(0);
  const accidental = /^(?:#{1,2}|b{1,2})/u.exec(note.slice(1))?.[0] ?? "";

  if (NAMES_NOTES_IN_WORDS.has(locale.slice(0, 2))) {
    return germanNoteName(letter, accidental);
  }

  const signs = accidental.replaceAll("#", "♯").replaceAll("b", "♭");
  return `${syllables?.["CDEFGAB".indexOf(letter)] ?? letter}${signs}`;
}

export function displayNoteName(note: string, locale: string): string {
  return nameNote({ locale, note, syllables: SOLFEGE[locale.slice(0, 2)] });
}

/** The name an open guitar string goes by. */
export function displayStringName(note: string, locale: string): string {
  return NAMES_CHORDS_BY_LETTER.has(locale.slice(0, 2))
    ? nameNote({ locale, note })
    : displayNoteName(note, locale);
}

/** The root as a chord's name writes it: German and Polish put a minor chord's in lowercase ("c-Moll"). */
export function displayChordRoot({
  locale,
  quality,
  root,
}: {
  locale: string;
  quality: ChordQuality;
  root: string;
}): string {
  const name = displayStringName(root, locale);
  const isMinor = quality === "minor" || quality === "minor7";

  return isMinor && NAMES_NOTES_IN_WORDS.has(locale.slice(0, 2)) ? name.toLowerCase() : name;
}

export function sortedUnique(values: readonly number[]): number[] {
  return [...new Set(values)].toSorted((a, b) => a - b);
}

export function notesPitchClasses(notes: readonly string[]): number[] | null {
  const classes = notes.map((note) => pitchClass(note));
  return classes.every((value) => value !== null) ? classes : null;
}

const GUITAR_STRINGS = 6;

export function isKeyboardMelody(fields: {
  start?: unknown;
  target: { kind: "chord" } | { kind: "notes"; notes: readonly string[] };
}): boolean {
  if (fields.target.kind === "chord") {
    return false;
  }

  if (!fields.start || fields.target.notes.length > GUITAR_STRINGS) {
    return true;
  }

  const pitches = fields.target.notes.map((note) => pitchClass(note));
  return new Set(pitches).size !== pitches.length;
}

export function chordPitchClasses(root: string, quality: ChordQuality): number[] | null {
  const rootClass = pitchClass(root);

  if (rootClass === null) {
    return null;
  }

  const above = CHORD_INTERVALS[quality].map(
    (interval) => (rootClass + semitones(interval)) % PITCH_CLASSES,
  );

  return sortedUnique([rootClass, ...above]);
}

export function rhythmHitSteps(pattern: string): number[] {
  return [...pattern.matchAll(/x/gu)].map((match) => match.index);
}

export function rhythmStepMs({ stepsPerBeat, tempo }: { stepsPerBeat: number; tempo: number }) {
  return MS_PER_MINUTE / tempo / stepsPerBeat;
}

export function rhythmTapTimes(rhythm: {
  pattern: string;
  rounds: number;
  stepsPerBeat: number;
  tempo: number;
}): number[] {
  const stepMs = rhythmStepMs(rhythm);
  const hits = rhythmHitSteps(rhythm.pattern);

  return Array.from({ length: rhythm.rounds }, (_, round) =>
    hits.map((step) => (round * rhythm.pattern.length + step) * stepMs),
  ).flat();
}

function median(values: readonly number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  return sorted.length % 2 === 0
    ? ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2
    : (sorted[middle] ?? 0);
}

export function rhythmDelayShift(
  rawOffsetsMs: readonly number[],
  { calibrated = false }: { calibrated?: boolean } = {},
): number {
  const early = calibrated ? MAX_CALIBRATED_SHIFT_MS : MAX_EARLY_SHIFT_MS;
  const late = calibrated ? MAX_CALIBRATED_SHIFT_MS : MAX_LATE_SHIFT_MS;

  return Math.min(Math.max(median(rawOffsetsMs), -early), late);
}

const MIN_CALIBRATION_TAPS = 4;

function pairCalibrationTaps({
  clicksMs,
  intervalMs,
  tapsMs,
}: {
  clicksMs: readonly number[];
  intervalMs: number;
  tapsMs: readonly number[];
}): number[] {
  return clicksMs.flatMap((click) => {
    const nearest = tapsMs
      .map((tap) => tap - click)
      .filter((offset) => Math.abs(offset) <= intervalMs / 2)
      .toSorted((a, b) => Math.abs(a) - Math.abs(b))[0];

    return nearest === undefined ? [] : [nearest];
  });
}

export function estimateDeviceDelay({
  clicksMs,
  intervalMs,
  tapsMs,
}: {
  clicksMs: readonly number[];
  intervalMs: number;
  tapsMs: readonly number[];
}): number | null {
  const offsets = pairCalibrationTaps({ clicksMs, intervalMs, tapsMs });

  if (offsets.length < MIN_CALIBRATION_TAPS) {
    return null;
  }

  const delay = Math.round(median(offsets));

  return delay < MIN_DEVICE_DELAY_MS || delay > MAX_DEVICE_DELAY_MS ? null : delay;
}

export function rhythmTapOffsets({
  deviceDelayMs,
  expectedMs,
  tapsMs,
}: {
  deviceDelayMs?: number;
  expectedMs: readonly number[];
  tapsMs: readonly number[];
}): number[] | null {
  if (tapsMs.length !== expectedMs.length || tapsMs.length === 0) {
    return null;
  }

  const taps = tapsMs.toSorted((a, b) => a - b);
  const raw = taps.map((tap, index) => tap - (deviceDelayMs ?? 0) - (expectedMs[index] ?? 0));
  const shift = rhythmDelayShift(raw, { calibrated: deviceDelayMs !== undefined });

  return raw.map((offset) => offset - shift);
}
