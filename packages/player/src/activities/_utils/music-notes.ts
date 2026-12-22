import {
  CHORD_QUALITIES,
  type ChordQuality,
  chordIntervals,
  chordPitchClasses,
  noteToMidi,
  semitones,
} from "@zoonk/core/library/activities/templates/_utils/music";

const OCTAVE = 12;
const MIDI_OCTAVE_OFFSET = 1;

const SHARP_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;

const ROOT_NAMES = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"] as const;

function mod(value: number, by: number): number {
  return ((value % by) + by) % by;
}

export function midiToNote(midi: number): string {
  const name = SHARP_NAMES[mod(midi, OCTAVE)] ?? "C";
  return `${name}${Math.floor(midi / OCTAVE) - MIDI_OCTAVE_OFFSET}`;
}

export function pitchClassName(pitch: number): string {
  return ROOT_NAMES[mod(pitch, OCTAVE)] ?? "C";
}

export function chordMidis(root: string, quality: ChordQuality): number[] {
  const base = noteToMidi(root) ?? 0;
  return [base, ...chordIntervals(quality).map((interval) => base + semitones(interval))];
}

export function nameChord(
  pitchClasses: readonly number[],
): { quality: ChordQuality; root: string } | null {
  const target = JSON.stringify([...new Set(pitchClasses)].toSorted((a, b) => a - b));

  const match = ROOT_NAMES.flatMap((root) =>
    CHORD_QUALITIES.map((quality) => ({ quality, root })),
  ).find(({ quality, root }) => JSON.stringify(chordPitchClasses(root, quality)) === target);

  return match ?? null;
}

export function isBlackKey(pitch: number): boolean {
  return (SHARP_NAMES[mod(pitch, OCTAVE)] ?? "").length > 1;
}
