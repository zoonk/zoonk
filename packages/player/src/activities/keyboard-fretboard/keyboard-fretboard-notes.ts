import { type ActivityAnswer } from "@zoonk/core/library/activities/activity-answer-schema";
import { type ActivityExpected } from "@zoonk/core/library/activities/activity-expected-answer";
import {
  type ChordQuality,
  chordPitchClasses,
  isKeyboardMelody,
  noteToMidi,
  notesPitchClasses,
  pitchClassName,
  sortedUnique,
  spellChord,
} from "@zoonk/core/library/activities/templates/_utils/music";
import { type NoteMarkKind } from "../_components/note-mark";
import { expectedInteraction } from "../_utils/activity-expected";
import {
  GUITAR_TUNING,
  type GuitarVoicing,
  findGuitarVoicing,
  stringNoteMidi,
} from "../_utils/guitar-voicing";
import { chordMidis, midiToNote, nameChord } from "../_utils/music-notes";
import { type SoundEvent, oneByOne, together } from "../_utils/sound-events";
import { type ActivityPhase } from "../activity-renderer";

const OCTAVE = 12;

export const KEYBOARD_FROM = 60;
export const KEYBOARD_TO = 71;

export type NoteTarget =
  | { kind: "chord"; quality: ChordQuality; root: string }
  | { kind: "notes"; notes: string[] };

export function targetPitches(target?: NoteTarget): number[] {
  if (!target) {
    return [];
  }

  const pitches =
    target.kind === "chord"
      ? chordPitchClasses(target.root, target.quality)
      : notesPitchClasses(target.notes);

  return pitches ?? [];
}

export function targetSpelling(target: NoteTarget | undefined): string[] {
  if (!target) {
    return [];
  }

  return target.kind === "chord"
    ? spellChord(target.root, target.quality)
    : target.notes.map((note) => note.replace(/\d$/u, ""));
}

export function pitchSpelling(targets: readonly (NoteTarget | undefined)[]) {
  const spelled = new Map(
    targets
      .toReversed()
      .flatMap((target) => targetSpelling(target))
      .flatMap((name) => {
        const pitch = notesPitchClasses([name])?.[0];
        return pitch === undefined ? [] : [[pitch, name] as const];
      }),
  );

  return (pitch: number): string => spelled.get(pitch % OCTAVE) ?? pitchClassName(pitch);
}

/** The pressed key closest to this one, going around the octave. */
function closestPitch(pitches: readonly number[], pitch: number): number | undefined {
  const distance = (other: number) => {
    const apart = Math.abs(other - pitch);
    return Math.min(apart, OCTAVE - apart);
  };

  return pitches.toSorted((a, b) => distance(a) - distance(b))[0];
}

function differs(start: readonly number[], target: readonly number[]): number {
  return target.filter((pitch) => !start.includes(pitch)).length;
}

/**
 * Pressing a pressed key lets it go. Once as many are down as the sound has, a new one takes the
 * place of the closest, so changing a note is one press and never leaves one too many. Where the
 * whole change is one note, each press changes only that one: the others go back to the start.
 */
export function pressPitch({
  pitch,
  pitches,
  start,
  target,
}: {
  pitch: number;
  pitches: readonly number[];
  start: readonly number[];
  target: readonly number[];
}): number[] {
  if (pitches.includes(pitch)) {
    return pitches.filter((item) => item !== pitch);
  }

  const isOneChange = start.length === target.length && differs(start, target) === 1;
  const isFull = pitches.length >= target.length;
  const from = isOneChange && isFull ? start : pitches;

  if (from.includes(pitch)) {
    return [...from];
  }

  const moved = isFull ? closestPitch(from, pitch) : undefined;
  return [...from.filter((item) => item !== moved), pitch].toSorted((a, b) => a - b);
}

/** A tune's places, with a note put in the first free one, or taken out. */
export function fillSlot(slots: readonly (number | null)[], note: number): (number | null)[] {
  const free = slots.indexOf(null);
  return slots.map((slot, index) => (index === free ? note : slot));
}

export function emptySlot(slots: readonly (number | null)[], at: number): (number | null)[] {
  return slots.map((slot, index) => (index === at ? null : slot));
}

/** As many places as the tune has notes, holding what the learner played so far. */
export function tuneSlots(count: number, notes: readonly number[]): (number | null)[] {
  return Array.from({ length: Math.max(count, notes.length) }, (_, index) => notes[index] ?? null);
}

export function answeringMarks({
  missed,
  pressed,
  start,
  target,
}: {
  /** The try that didn't work: its notes that don't belong are marked, never the ones that do. */
  missed: boolean;
  pressed: readonly number[];
  start: readonly number[];
  target: readonly number[];
}): Map<number, NoteMarkKind> {
  const kindOf = (pitch: number): NoteMarkKind => {
    if (missed && !target.includes(pitch)) {
      return "wrong";
    }

    return start.includes(pitch) ? "kept" : "new";
  };

  return new Map(pressed.map((pitch) => [KEYBOARD_FROM + pitch, kindOf(pitch)] as const));
}

export function checkedMarks({
  expected,
  pressed,
}: {
  expected: readonly number[];
  pressed: readonly number[];
}): Map<number, NoteMarkKind> {
  return new Map([
    ...expected
      .filter((pitch) => !pressed.includes(pitch))
      .map((pitch) => [KEYBOARD_FROM + pitch, "missed" as const] as const),
    ...pressed.map(
      (pitch) => [KEYBOARD_FROM + pitch, expected.includes(pitch) ? "correct" : "wrong"] as const,
    ),
  ]);
}

export function pitchesToNotes(pitches: readonly number[]): string[] {
  return pitches.map((pitch) => midiToNote(KEYBOARD_FROM + pitch));
}

function bassOf(pitches: readonly number[]): number {
  const chord = nameChord(pitches);
  const root = chord ? notesPitchClasses([chord.root])?.[0] : undefined;
  return root ?? pitches[0] ?? 0;
}

export function voicingFor(pitches: readonly number[], single?: string): GuitarVoicing | null {
  if (single && pitches.length === 1) {
    const midi = noteToMidi(single);

    if (midi !== null) {
      const string = GUITAR_TUNING.findLastIndex((open) => open <= midi);
      const open = GUITAR_TUNING[string];

      if (open !== undefined && midi - open <= OCTAVE) {
        return GUITAR_TUNING.map((_, index) => (index === string ? midi - open : null));
      }
    }
  }

  return pitches.length === 0
    ? null
    : findGuitarVoicing({ bass: bassOf(pitches), pitchClasses: pitches });
}

export function voicingPitches(voicing: GuitarVoicing): number[] {
  const pitches = voicing.flatMap((fret, index) =>
    fret === null ? [] : [stringNoteMidi(index, fret) % OCTAVE],
  );

  return [...new Set(pitches)].toSorted((a, b) => a - b);
}

export function voicingMidis(voicing: GuitarVoicing): number[] {
  return voicing.flatMap((fret, index) => (fret === null ? [] : [stringNoteMidi(index, fret)]));
}

export function fretWindowStart(voicing: GuitarVoicing | null, span: number): number {
  const fretted = (voicing ?? []).filter((fret): fret is number => fret !== null && fret > 0);
  const highest = Math.max(0, ...fretted);

  return highest <= span ? 1 : Math.min(...fretted);
}

export function expectedPitches(
  expected: ActivityExpected | null,
  fallback: readonly number[],
): number[] {
  return expectedInteraction(expected, "pitchClasses")?.pitchClasses ?? [...fallback];
}

export function initialPitches({
  answer,
  content,
  phase,
}: {
  answer: ActivityAnswer | null;
  content: {
    check: { kind: string };
    fields: { byEar?: boolean; start?: NoteTarget; target: NoteTarget };
  };
  phase: ActivityPhase;
}): number[] {
  const answered = answer?.kind === "notes" ? notesPitchClasses(answer.notes) : null;

  if (answered) {
    return isKeyboardMelody(content.fields) ? answered : sortedUnique(answered);
  }

  const { check, fields } = content;

  // An explanation shows the solved end; without the prompt, a change's start would read as its end.
  if (phase === "explore") {
    return targetPitches(fields.target);
  }

  const showsTarget = !fields.byEar && check.kind !== "interaction";

  const initial = targetPitches(fields.start ?? (showsTarget ? fields.target : undefined));
  return isKeyboardMelody(fields) ? initial : sortedUnique(initial);
}

const MELODY_GAP = 0.7;
const CHORD_GAP = 0.03;

export function targetSound(target: NoteTarget, byEar = false): SoundEvent[] {
  if (target.kind === "chord") {
    return together(chordMidis(target.root, target.quality), { gap: CHORD_GAP });
  }

  const midis: number[] = [];

  for (const note of target.notes) {
    const midi = noteToMidi(note) ?? KEYBOARD_FROM;
    const previous = midis.at(-1);

    midis.push(
      byEar && previous !== undefined && !/\d$/u.test(note)
        ? previous + ((((midi - previous) % OCTAVE) + OCTAVE) % OCTAVE)
        : midi,
    );
  }

  return melodySound(midis);
}

export function melodySound(midis: readonly number[]): SoundEvent[] {
  return oneByOne(midis, MELODY_GAP).map((event) => ({ ...event, duration: MELODY_GAP }));
}

const SHOW_GAP = 0.45;

/** Each note by itself, then all of them at once, so the learner hears what the sound is made of. */
export function shownSound(midis: readonly number[]): SoundEvent[] {
  return [
    ...oneByOne(midis, SHOW_GAP),
    ...together(midis, { at: midis.length * SHOW_GAP + CHORD_GAP, gap: CHORD_GAP }),
  ];
}

export const NO_STRINGS: GuitarVoicing = GUITAR_TUNING.map(() => null);

/** The neck with one finger on it, where a single note is played. */
export function fretOf(midi: number | undefined): GuitarVoicing {
  return midi === undefined
    ? NO_STRINGS
    : (voicingFor([midi % OCTAVE], midiToNote(midi)) ?? NO_STRINGS);
}
