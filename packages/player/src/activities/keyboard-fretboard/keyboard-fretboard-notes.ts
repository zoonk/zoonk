import { type ActivityAnswer } from "@zoonk/core/library/activities/activity-answer-schema";
import { type ActivityExpected } from "@zoonk/core/library/activities/activity-expected-answer";
import {
  type ChordQuality,
  chordPitchClasses,
  isKeyboardMelody,
  notesPitchClasses,
  sortedUnique,
} from "@zoonk/core/library/activities/templates/_utils/music";
import { type NoteMarkKind } from "../_components/note-mark";
import { expectedInteraction } from "../_utils/activity-expected";
import {
  GUITAR_TUNING,
  type GuitarVoicing,
  findGuitarVoicing,
  stringNoteMidi,
} from "../_utils/guitar-voicing";
import {
  chordMidis,
  midiToNote,
  nameChord,
  noteToMidi,
  pitchClassName,
  spellChord,
} from "../_utils/music-notes";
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

export function changesOneHalfStep(start: readonly number[], target: readonly number[]): boolean {
  const removed = start.filter((pitch) => !target.includes(pitch));
  const added = target.filter((pitch) => !start.includes(pitch));
  const [from] = removed;
  const [to] = added;

  if (removed.length !== 1 || added.length !== 1 || from === undefined || to === undefined) {
    return false;
  }

  const distance = Math.abs(from - to);
  return distance === 1 || distance === OCTAVE - 1;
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

export function samePitches(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((pitch, index) => pitch === b[index]);
}

export type KeyboardHeading = "byEar" | "start" | "target" | "yours";

/**
 * What the card's heading names: always what the keys show. The target is named only once
 * nothing is being built toward it, so the heading never tells the learner they got there.
 */
export function keyboardHeading({
  content: { check, fields },
  phase,
  shown,
}: {
  content: {
    check: { kind: string };
    fields: { byEar?: boolean; start?: NoteTarget; target: NoteTarget };
  };
  phase: ActivityPhase;
  shown: readonly number[];
}): KeyboardHeading {
  const isAnswering = phase === "answering";

  if (fields.byEar && isAnswering) {
    return "byEar";
  }

  if (phase !== "explore" && check.kind === "interaction" && isKeyboardMelody(fields)) {
    return "yours";
  }

  const isBuilding = isAnswering && check.kind === "interaction";

  if (!isBuilding && samePitches(shown, targetPitches(fields.target))) {
    return "target";
  }

  if (fields.start && samePitches(shown, targetPitches(fields.start))) {
    return "start";
  }

  return "yours";
}

export function togglePitch(pitches: readonly number[], pitch: number): number[] {
  return pitches.includes(pitch)
    ? pitches.filter((item) => item !== pitch)
    : [...pitches, pitch].toSorted((a, b) => a - b);
}

export function answeringMarks({
  pressed,
  start,
}: {
  pressed: readonly number[];
  start: readonly number[];
}): Map<number, NoteMarkKind> {
  return new Map([
    ...start
      .filter((pitch) => !pressed.includes(pitch))
      .map((pitch) => [KEYBOARD_FROM + pitch, "removed" as const] as const),
    ...pressed.map(
      (pitch) => [KEYBOARD_FROM + pitch, start.includes(pitch) ? "kept" : "new"] as const,
    ),
  ]);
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
