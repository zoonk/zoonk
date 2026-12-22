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
const LETTERS = "CDEFGAB";
const LETTERS_PER_THIRD = 2;
const MAX_ACCIDENTAL = 2;
const DEFAULT_OCTAVE = 4;

/** MIDI counts octaves from -1. */
const MIDI_OCTAVE_OFFSET = 1;

const ACCIDENTALS: Record<number, string> = { [-2]: "bb", [-1]: "b", 0: "", 1: "#", 2: "##" };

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

/** Notes without an octave use `octave`. */
export function noteToMidi(note: string, octave = DEFAULT_OCTAVE): number | null {
  const pitch = pitchClass(note);
  const written = /\d$/u.exec(note)?.[0];

  if (pitch === null) {
    return null;
  }

  const noteOctave = written === undefined ? octave : Number(written);
  const letterPitch = pitchClass(note.charAt(0)) ?? 0;
  const accidental = { "#": 1, b: -1 }[note.charAt(1)] ?? 0;

  return (noteOctave + MIDI_OCTAVE_OFFSET) * PITCH_CLASSES + letterPitch + accidental;
}

function wrap(value: number, by: number): number {
  return ((value % by) + by) % by;
}

function spellAbove({
  distance,
  letterSteps,
  root,
}: {
  distance: number;
  letterSteps: number;
  root: string;
}): string {
  const rootPitch = pitchClass(root) ?? 0;
  const letterIndex = wrap(LETTERS.indexOf(root.charAt(0)) + letterSteps, LETTERS.length);
  const letter = LETTERS.charAt(letterIndex);
  const natural = pitchClass(letter) ?? 0;

  const offset =
    wrap(rootPitch + distance - natural + MAX_ACCIDENTAL, PITCH_CLASSES) - MAX_ACCIDENTAL;

  return `${letter}${ACCIDENTALS[offset] ?? ""}`;
}

function rootName(note: string): string {
  return note.replace(/\d$/u, "");
}

export function spellChord(root: string, quality: ChordQuality): string[] {
  const name = rootName(root);

  return [
    name,
    ...chordIntervals(quality).map((interval, index) =>
      spellAbove({
        distance: semitones(interval),
        letterSteps: (index + 1) * LETTERS_PER_THIRD,
        root: name,
      }),
    ),
  ];
}

export function pitchClass(note: string): number | null {
  if (!NOTE_PATTERN.test(note)) {
    return null;
  }

  const base = CHROMATIC_LETTERS.indexOf(note.charAt(0));
  const accidental = { "#": 1, b: -1 }[note.charAt(1)] ?? 0;

  return (base + accidental + PITCH_CLASSES) % PITCH_CLASSES;
}

function germanNoteName(name: string): string {
  if (!name.startsWith("B")) {
    return name;
  }

  return name.startsWith("Bb") ? `B${name.slice(2)}` : `H${name.slice(1)}`;
}

export function displayNoteName(note: string, locale: string): string {
  const name = note.replace(/\d$/u, "");

  const localName =
    locale.startsWith("de") || locale.startsWith("pl") ? germanNoteName(name) : name;

  const accidental = /^(?:#{1,2}|b{1,2})/u.exec(localName.slice(1))?.[0] ?? "";
  const signs = accidental.replaceAll("#", "♯").replaceAll("b", "♭");

  const letter = localName.charAt(0);
  const syllable = SOLFEGE[locale.slice(0, 2)]?.["CDEFGAB".indexOf(letter)];
  return `${syllable ?? letter}${signs}${localName.slice(1 + accidental.length)}`;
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
