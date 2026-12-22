import { type ChordQuality } from "../activities/templates/_utils/music";
import { type InstrumentId, type PlayPart } from "./play-contract";
import { type InstrumentHole } from "./play-position-contract";

/** Notes are written `C4`, `F#4`, `Bb3`: a letter, an optional accidental and an octave. */
export type NoteName = string;

export type ChordName = { quality: ChordQuality; root: string };

/** A chord as a teacher shows it, in the order of the instrument's strings. Null isn't played or takes no finger. */
export type FrettedShape = ChordName & {
  fingers: readonly (number | null)[];
  frets: readonly (number | null)[];
};

export type KeyedShape = ChordName & {
  /** Written, lowest first, with the finger on each. */
  keys: readonly { finger: number; note: NoteName }[];
  hand: "left" | "right";
};

type InstrumentBase = {
  clef: "alto" | "bass" | "treble";
  id: InstrumentId;
  /** Every written note the method teaches, in teaching order. */
  notes: readonly NoteName[];
  /** General MIDI, counted from 0. */
  program: number;
  /** The lowest and highest written notes, within what the listener was measured to hear. */
  range: readonly [NoteName, NoteName];
  /** Semitones from a written note to what it sounds: -12 for a guitar, -2 for a trumpet. */
  soundsAt: number;
};

type StringedInstrument = InstrumentBase & {
  /** The finger for each semitone above an open string in first position; its length is the reach. */
  fingers: readonly (number | null)[];
  /** The open strings as they sound, the one players number highest first. */
  strings: readonly NoteName[];
};

export type FrettedInstrument = StringedInstrument & {
  /** In teaching order. Empty where chords weren't measured. */
  chords: readonly FrettedShape[];
  family: "frets";
};

export type BowedInstrument = StringedInstrument & { family: "bowed" };

export type KeyedInstrument = InstrumentBase & {
  chords: readonly KeyedShape[];
  family: "keys";
  /** The five white keys each hand rests on, named by the lowest. */
  hands: readonly { hand: "left" | "right"; lowest: NoteName }[];
};

export type BrassInstrument = InstrumentBase & {
  family: "brass";
  /** The written first note of the open harmonic series. */
  fundamental: NoteName;
  mechanism: "slide" | "valves";
};

export type WoodwindInstrument = InstrumentBase & {
  /** The two published charts every fingering was compared with. */
  charts: readonly [string, string];
  family: "woodwind";
  /** Ids of the keys and holes held down, by written note. */
  fingerings: Readonly<Record<NoteName, readonly string[]>>;
  holes: readonly InstrumentHole[];
};

export type VoiceInstrument = InstrumentBase & { family: "voice" };

export type Instrument =
  | BowedInstrument
  | BrassInstrument
  | FrettedInstrument
  | KeyedInstrument
  | VoiceInstrument
  | WoodwindInstrument;

/**
 * A tune in steps of its scale, so one entry fits every instrument and key: 1 is the tonic, 8 the
 * tonic above, 0 the seventh below. `alter` is a semitone up or down from the scale.
 */
type TuneStep = { beats: number } & ({ degree: number; alter?: -1 | 1 } | { rest: true });

export type Tune = {
  beatsPerBar: number;
  chords?: readonly { beats: number; degree: number; quality: ChordQuality }[];
  id: string;
  mode: "major" | "minor";
  /** Why anyone may use it: who wrote or collected it, and when it was first published. */
  origin: { by: string | null; year: number };
  pickup?: number;
  steps: readonly TuneStep[];
};

type MethodChapter = "firstSounds" | "firstTune" | "inTime" | "more" | "twoThings" | "wholePiece";

/** A part before it has a language: publishing puts its tune's name in `title`. */
type MethodPart = Omit<PlayPart, "title"> & { tune?: Tune["id"] };

/**
 * One lesson of an instrument's path. Its key is its skill's too: a part first played here is keyed
 * `<lesson key>/<part>` and keeps that key wherever it comes back, so it belongs to one skill.
 */
export type MethodLesson = {
  adds: { chords: readonly ChordName[]; notes: readonly NoteName[] };
  chapter: MethodChapter;
  key: string;
  /** The set. Its first part comes from an earlier lesson, except in the first. */
  play: readonly MethodPart[];
  /** The new thing drawn alone, for the explanation before the set. Empty when nothing is new to the hands. */
  shows: readonly MethodPart[];
};

type ScreenWords = { text: string; title: string };

type LessonWords = {
  body: ScreenWords | null;
  bridge: ScreenWords;
  canDo: string;
  /** Null when the lesson `shows` nothing. */
  newThing: ScreenWords | null;
  prompt: string;
  /** The line under a finished set, true whatever was heard. */
  result: string;
  skill: string;
  title: string;
};

/** Everything a path says in one language. Lessons are written per family: they name no instrument, note, string or fret. */
export type MethodWords = {
  chapters: Readonly<Record<MethodChapter, { description: string; title: string }>>;
  /** `aliases` are what people type for it besides its name, such as "violão" for a guitar. */
  instruments: Readonly<Record<InstrumentId, { aliases: readonly string[]; name: string }>>;
  /** By the lesson's key. */
  lessons: Readonly<Record<Instrument["family"], Readonly<Record<string, LessonWords>>>>;
  /** By the tune's id. */
  tunes: Readonly<Record<string, string>>;
};

/** The identity a path's shared rows are found by, in every language's course. */
export function instrumentIdentityKey({
  instrument,
  key,
}: {
  instrument: InstrumentId;
  /** A chapter's or lesson's key, or a skill's (`partSkillKey`). */
  key: string;
}): string {
  return `instrument:${instrument}:${key}`;
}
