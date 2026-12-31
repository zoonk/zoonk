import { type ChordQuality } from "../activities/templates/_utils/music";
import { type LessonKey } from "./method/lesson-keys";
import { type InstrumentId, type PlayPart } from "./play-contract";
import { type InstrumentHole } from "./play-position-contract";
import { type TuneId } from "./tunes";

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

/** A major key and the octave its tonic is written in. */
export type KeyPlace = { octave: number; tonality: string };

type InstrumentBase = {
  clef: "alto" | "bass" | "treble";
  /** Where the first notes and the tunes that stay above the tonic lie best. */
  home: KeyPlace;
  id: InstrumentId;
  /** Every written note the method teaches, in teaching order: three, then one or two a lesson. */
  notes: readonly NoteName[];
  /** General MIDI, counted from 0. */
  program: number;
  /** The lowest and highest written notes, within what the listener was measured to hear. */
  range: readonly [NoteName, NoteName];
  /** Semitones from a written note to what it sounds: -12 for a guitar, -2 for a trumpet. */
  soundsAt: number;
  /** Where tunes that go a fourth below the tonic lie best, when that isn't `home`. */
  wide?: KeyPlace;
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
  /** The five white keys a hand rests on in the home key, named by the lowest. The first that holds a note plays it. */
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

export type InstrumentFamily = Instrument["family"];

export type TuneStep = { beats: number } & ({ degree: number } | { rest: true });

/**
 * A tune in steps of its major scale, so one entry fits every instrument and key: 1 is the tonic, 8
 * the tonic above, 0 the seventh below.
 */
export type Tune = {
  beatsPerBar: number;
  /** From the first full bar: the scale's step each chord stands on. */
  chords?: readonly TuneStep[];
  first: readonly TuneStep[];
  id: string;
  /** Why anyone may use it: who wrote it, if known, and a year it was already in print. */
  origin: { by: string | null; year: number };
  pickup?: number;
  second: readonly TuneStep[];
};

export type MethodChapter =
  | "firstSounds"
  | "firstTune"
  | "inTime"
  | "more"
  | "twoThings"
  | "wholePiece";

/** A part before it has a language: publishing puts its tune's name in `title`. */
export type MethodPart = Omit<PlayPart, "title"> & { tune?: TuneId };

/**
 * One lesson of an instrument's path. Its key is its skill's too: a part first played here is keyed
 * `<lesson key>/<part>` and keeps that key wherever it comes back, so it belongs to one skill.
 */
export type MethodLesson = {
  adds: { chords: readonly ChordName[]; notes: readonly NoteName[] };
  chapter: MethodChapter;
  key: LessonKey;
  /** The set. Its first part comes from an earlier lesson, except in the first. */
  play: readonly MethodPart[];
  /** What the explanation before the set draws and sounds. Empty when the lesson brings nothing new. */
  shows: readonly MethodPart[];
};

type ScreenWords = { text: string; title: string };

export type LessonWords = {
  /**
   * How to sit, hold, breathe or bow, before anything is played. `picture` says what its drawing
   * shows, where the instrument has one.
   */
  body: (ScreenWords & { picture?: string }) | null;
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
  /** `firstChords` names the chapter with a path's first chord, for the instruments that play them. */
  chapters: Readonly<Record<MethodChapter | "firstChords", { description: string; title: string }>>;
  /** What a whole path gets someone, whatever they play or sing. */
  course: string;
  /** `aliases` are what people type for it besides its name, such as "violão" for a guitar. */
  instruments: Readonly<Record<InstrumentId, { aliases: readonly string[]; name: string }>>;
  lessons: Readonly<Record<InstrumentFamily, Readonly<Partial<Record<LessonKey, LessonWords>>>>>;
  /** The first chapter's second half, a stage of its own that ends on the path's first tune. */
  secondStage: string;
  tunes: Readonly<Record<TuneId, string>>;
};

/** The start of every identity below, so no other goal's writer reuses these rows. */
export const INSTRUMENT_IDENTITY_PREFIX = "instrument:";

/** The identity a path's shared rows are found by, in every language's course. */
export function instrumentIdentityKey({
  instrument,
  key,
}: {
  instrument: InstrumentId;
  /** A chapter's or lesson's key, or a skill's (`partSkillKey`). */
  key: string;
}): string {
  return `${INSTRUMENT_IDENTITY_PREFIX}${instrument}:${key}`;
}
