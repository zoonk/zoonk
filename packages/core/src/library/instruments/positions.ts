import {
  chordPitchClasses,
  noteToMidi,
  pitchClass,
  semitones,
  sortedUnique,
} from "../activities/templates/_utils/music";
import {
  type BrassInstrument,
  type ChordName,
  type FrettedInstrument,
  type FrettedShape,
  type Instrument,
  type KeyedInstrument,
  type KeyedShape,
  type WoodwindInstrument,
} from "./contract";
import { type PlayPosition, type PositionOf } from "./play-position-contract";

const LETTERS = "CDEFGAB";
const OCTAVE = 12;
const HAND_KEYS = 5;
const MAX_FINGERS = 4;
const FRET_SPAN = 4;
const TRIAD = 3;

/** Semitones each set of valves lowers the open note by, in the fingering players learn first. */
const VALVES = [[], [2], [1], [1, 2], [2, 3], [1, 3], [1, 2, 3]] as const;

/** Semitones above the fundamental. Partial 7 is too flat to play, and beginners stay below 9. */
const PARTIALS = [
  { above: 12, partial: 2 },
  { above: 19, partial: 3 },
  { above: 24, partial: 4 },
  { above: 28, partial: 5 },
  { above: 31, partial: 6 },
  { above: 36, partial: 8 },
] as const;

export function midiOf(note: string): number {
  const midi = noteToMidi(note);

  if (midi === null) {
    throw new Error(`"${note}" isn't a note`);
  }

  return midi;
}

/** The open strings as they sound, in the instrument's order. */
function openStrings({ strings }: { strings: readonly string[] }): number[] {
  return strings.map((note) => midiOf(note));
}

/** A ukulele's top string sounds above the next one: tunes run up the others, and it is for chords. */
function isReentrant(open: readonly number[], string: number): boolean {
  return (open[string] ?? 0) > (open[string + 1] ?? Infinity);
}

/** The lowest finger wins: an open string before a stretch on the one below. */
function pressString(instrument: Extract<Instrument, { strings: unknown }>, midi: number) {
  const open = openStrings(instrument);

  const [first] = open
    .map((sounds, string) => ({ fret: midi - sounds, string }))
    .filter(({ string }) => !isReentrant(open, string))
    .filter(({ fret }) => fret >= 0 && fret < instrument.fingers.length)
    .toSorted((a, b) => a.fret - b.fret);

  return first ? { ...first, finger: instrument.fingers[first.fret] ?? null, midi } : null;
}

function frettedNote(instrument: FrettedInstrument, midi: number): PositionOf<"frets"> | null {
  const press = pressString(instrument, midi);

  if (!press) {
    return null;
  }

  const { string, ...pressed } = press;

  return {
    kind: "frets",
    strings: instrument.strings.map((_, index) => (index === string ? pressed : null)),
  };
}

function staffPlace(note: string): number {
  return Number(note.slice(-1)) * LETTERS.length + LETTERS.indexOf(note.charAt(0));
}

/** Only the home key keeps the hands still enough to number the fingers. */
function reachesOf(instrument: KeyedInstrument, note: string) {
  return instrument.hands.map(({ hand, lowest }) => ({
    hand,
    place: staffPlace(note) - staffPlace(lowest),
  }));
}

function isUnderHand({ place }: { place: number }): boolean {
  return place >= 0 && place < HAND_KEYS;
}

/** A finger is named only when no note of the part makes the hand move, or it would run out. */
function pressKey({
  instrument,
  note,
  notes,
  tonic,
}: {
  instrument: KeyedInstrument;
  note: string;
  notes: readonly string[];
  tonic: number;
}) {
  const isHome = tonic % OCTAVE === pitchClass(instrument.home.tonality);
  const reaches = reachesOf(instrument, note);
  const inHand = reaches.find((reach) => isUnderHand(reach));

  const staysPut = notes.every((other) =>
    reachesOf(instrument, other).some((reach) => isUnderHand(reach)),
  );

  if (inHand && isHome && staysPut) {
    const finger = inHand.hand === "right" ? inHand.place + 1 : HAND_KEYS - inHand.place;
    return { finger, hand: inHand.hand };
  }

  const [nearest] = reaches.toSorted((a, b) => Math.abs(a.place) - Math.abs(b.place));
  return { finger: null, hand: nearest?.hand ?? "right" };
}

function brassNote(instrument: BrassInstrument, note: string): PlayPosition | null {
  const lowered = PARTIALS.map(({ above, partial }) => ({
    down: midiOf(instrument.fundamental) + above - midiOf(note),
    partial,
  }));

  const [open] = lowered
    .filter(({ down }) => down >= 0 && down < VALVES.length)
    .toSorted((a, b) => a.down - b.down);

  if (!open) {
    return null;
  }

  return instrument.mechanism === "slide"
    ? { kind: "slide", partial: open.partial, position: open.down + 1 }
    : { kind: "valves", partial: open.partial, pressed: [...(VALVES[open.down] ?? [])] };
}

function woodwindNote({ fingerings }: WoodwindInstrument, note: string): PlayPosition | null {
  const found = Object.entries(fingerings).find(([written]) => midiOf(written) === midiOf(note));
  return found ? { closed: [...found[1]], kind: "holes" } : null;
}

/** Where the hands go for a written note; null when the instrument has no place for it. */
export function notePosition({
  degree,
  instrument,
  note,
  notes,
  tonic,
}: {
  degree: number | null;
  instrument: Instrument;
  note: string;
  /** Every note of its part. */
  notes: readonly string[];
  tonic: number;
}): PlayPosition | null {
  const midi = midiOf(note) + instrument.soundsAt;

  switch (instrument.family) {
    case "bowed": {
      const press = pressString(instrument, midi);
      return press && { ...press, kind: "string" };
    }
    case "brass":
      return brassNote(instrument, note);
    case "frets":
      return frettedNote(instrument, midi);
    case "keys":
      return { keys: [{ ...pressKey({ instrument, note, notes, tonic }), midi }], kind: "keys" };
    case "voice":
      return { degree, kind: "height", semitones: midi - tonic };
    case "woodwind":
      return woodwindNote(instrument, note);
    default:
      return instrument satisfies never;
  }
}

function frettedChord(
  instrument: FrettedInstrument,
  { fingers, frets }: FrettedShape,
): PositionOf<"frets"> {
  return {
    kind: "frets",
    strings: openStrings(instrument).map((open, index) => {
      const fret = frets[index] ?? null;
      return fret === null ? null : { finger: fingers[index] ?? null, fret, midi: open + fret };
    }),
  };
}

function keyedChord(instrument: KeyedInstrument, { hand, keys }: KeyedShape): PositionOf<"keys"> {
  return {
    keys: keys.map(({ finger, note }) => ({
      finger,
      hand,
      midi: midiOf(note) + instrument.soundsAt,
    })),
    kind: "keys",
  };
}

function isChord(shape: ChordName, { quality, root }: ChordName): boolean {
  return shape.quality === quality && shape.root === root;
}

export function chordPosition({
  chord,
  instrument,
}: {
  chord: ChordName;
  instrument: Instrument;
}): PositionOf<"frets"> | PositionOf<"keys"> | null {
  if (instrument.family === "frets") {
    const shape = instrument.chords.find((item) => isChord(item, chord));
    return shape ? frettedChord(instrument, shape) : null;
  }

  if (instrument.family === "keys") {
    const shape = instrument.chords.find((item) => isChord(item, chord));
    return shape ? keyedChord(instrument, shape) : null;
  }

  return null;
}

/** What a chord's position sounds, in the order of its strings or keys. */
export function chordMidis(position: PositionOf<"frets"> | PositionOf<"keys">): number[] {
  return position.kind === "keys"
    ? position.keys.map((key) => key.midi)
    : position.strings.flatMap((string) => (string ? [string.midi] : []));
}

export function soundingClasses(position: PositionOf<"frets"> | PositionOf<"keys">): number[] {
  return sortedUnique(chordMidis(position).map((midi) => midi % OCTAVE));
}

type Spelled = { asked: readonly number[]; sounding: readonly number[] };

function handProblem({ strings }: PositionOf<"frets">): string | null {
  const pressed = strings.flatMap((string) => (string && string.fret > 0 ? [string] : []));
  const frets = pressed.map((string) => string.fret);
  const barres = new Set(pressed.map(({ finger, fret }) => `${finger}:${fret}`));
  const fingers = new Set(pressed.map(({ finger }) => finger));

  if (fingers.has(null) || fingers.size !== barres.size) {
    return "gives a pressed string no finger, or one finger two frets";
  }

  if (fingers.size > MAX_FINGERS) {
    return "needs more than four fingers";
  }

  return frets.length > 0 && Math.max(...frets) - Math.min(...frets) >= FRET_SPAN
    ? "stretches past four frets"
    : null;
}

/** A seventh chord may leave its fifth out, as the usual open shapes do. */
function isSpelled({ asked, chord, sounding }: Spelled & { chord: ChordName }): boolean {
  const fifth = ((pitchClass(chord.root) ?? 0) + semitones("P5")) % OCTAVE;
  const needed = asked.filter((note) => asked.length === TRIAD || note !== fifth);

  return (
    sounding.every((note) => asked.includes(note)) &&
    needed.every((note) => sounding.includes(note))
  );
}

/** What's wrong with a chord's shape, or null when a hand can play it and it sounds the chord. */
export function chordProblem({
  chord,
  position,
}: {
  chord: ChordName;
  position: PositionOf<"frets"> | PositionOf<"keys">;
}): string | null {
  const sounding = soundingClasses(position);
  const asked = chordPitchClasses(chord.root, chord.quality) ?? [];

  if (!isSpelled({ asked, chord, sounding })) {
    return "doesn't sound the chord's notes";
  }

  return position.kind === "frets" ? handProblem(position) : null;
}
