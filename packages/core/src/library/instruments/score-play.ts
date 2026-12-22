import { spellChord } from "../activities/templates/_utils/music";
import { type ChordName, type Instrument } from "./contract";
import { findInstrument } from "./find-instrument";
import { crossesBar, partToAbc } from "./part-to-abc";
import { type PlayFields, type PlayPart, type PlayedSet } from "./play-contract";
import { type PlayDrawing, SLIDE_POSITIONS } from "./play-position-contract";
import {
  type PlayLimits,
  type PlayScore,
  type PlayScorePart,
  type PlayScoreStep,
  type PlaySetView,
} from "./play-score-contract";
import {
  chordMidis,
  chordPosition,
  chordProblem,
  midiOf,
  notePosition,
  soundingClasses,
} from "./positions";
import { type Tonality, nearestTonic, readTonality, scaleDegree } from "./tonality";

const OCTAVE = 12;
const MIDDLE_OCTAVE = 4;
const VALVES = 3;

/** `cents`, `holdMs` and `inTuneCents` are the listener's own, measured on recordings. */
const LIMITS: PlayLimits = {
  anyOctave: true,
  cents: 50,
  earlyMs: 200,
  help: {
    hintAfterTries: 3,
    passAfterTries: 6,
    pauseAfterMs: 120_000,
    playAfterMs: 8000,
    switchAfterPassed: 2,
  },
  holdMs: 140,
  inTuneCents: 8,
};

type PlayProblem = { message: string; path: string };

type Scored<T> = { problems: PlayProblem[]; value: T | null };

function problem(path: string, message: string): { problems: PlayProblem[]; value: null } {
  return { problems: [{ message, path }], value: null };
}

function drawInstrument(instrument: Instrument): PlayDrawing {
  switch (instrument.family) {
    case "bowed":
    case "frets":
      return {
        kind: instrument.family === "frets" ? "frets" : "string",
        strings: instrument.strings.map((note) => ({
          midi: midiOf(note),
          written: `${note.slice(0, -1)}${Number(note.slice(-1)) - instrument.soundsAt / OCTAVE}`,
        })),
      };
    case "brass":
      return instrument.mechanism === "slide"
        ? { kind: "slide", positions: SLIDE_POSITIONS }
        : { kind: "valves", valves: VALVES };
    case "keys": {
      const [lowest, highest] = instrument.range;

      return {
        highest: midiOf(highest) + instrument.soundsAt,
        kind: "keys",
        lowest: midiOf(lowest) + instrument.soundsAt,
      };
    }
    case "voice":
      return { kind: "height" };
    case "woodwind":
      return { holes: [...instrument.holes], kind: "holes" };
    default:
      return instrument satisfies never;
  }
}

function spellMidi(midi: number, names: readonly string[]): string {
  const inMiddle = (name: string) => midiOf(`${name}${MIDDLE_OCTAVE}`);
  const name = names.find((item) => (inMiddle(item) - midi) % OCTAVE === 0) ?? "C";

  return `${name}${MIDDLE_OCTAVE + (midi - inMiddle(name)) / OCTAVE}`;
}

type StepPlace = {
  instrument: Instrument;
  notes: readonly string[];
  path: string;
  tonality: Tonality;
  tonic: number;
};

function scoreChord({
  beats,
  chord,
  instrument,
  path,
}: Pick<StepPlace, "instrument" | "path"> & {
  beats: number;
  chord: ChordName;
}): Scored<PlayScoreStep> {
  const { quality, root } = chord;
  const position = chordPosition({ chord, instrument });

  if (!position) {
    return problem(path, `The ${instrument.id} has no shape for ${root} ${quality}`);
  }

  const wrong = chordProblem({ chord, position });

  if (wrong) {
    return problem(path, `The ${instrument.id}'s ${root} ${quality} ${wrong}`);
  }

  const names = spellChord(root, quality);
  const midis = chordMidis(position);

  return {
    problems: [],
    value: {
      beats,
      kind: "chord",
      midis,
      pitchClasses: soundingClasses(position),
      position,
      quality,
      root,
      written: midis.map((midi) => spellMidi(midi - instrument.soundsAt, names)),
    },
  };
}

function scoreNote({
  beats,
  instrument,
  note,
  notes,
  path,
  tonality,
  tonic,
}: StepPlace & { beats: number; note: string }): Scored<PlayScoreStep> {
  const [lowest, highest] = instrument.range;

  if (midiOf(note) < midiOf(lowest) || midiOf(note) > midiOf(highest)) {
    return problem(
      path,
      `${note} is outside the ${instrument.id}'s range, ${lowest} to ${highest}`,
    );
  }

  const degree = scaleDegree(note, tonality);
  const position = notePosition({ degree, instrument, note, notes, tonic });

  return position
    ? {
        problems: [],
        value: {
          beats,
          kind: "note",
          midi: midiOf(note) + instrument.soundsAt,
          position,
          written: note,
        },
      }
    : problem(path, `The ${instrument.id} has no position for ${note}`);
}

function notesOf({ steps }: PlayPart): string[] {
  return steps.flatMap(({ sound }) => (sound.kind === "note" ? [sound.note] : []));
}

/**
 * Parts of a set in one key share their tonic, so a singer hums it once. In the instrument's own key
 * it's always the same one, or a note shown alone would sit on the other side of it.
 */
function sharedTonic({
  instrument,
  part,
  parts,
  tonality,
}: Omit<StepPlace, "notes" | "path" | "tonic"> & {
  part: PlayPart;
  parts: readonly PlayPart[];
}): number {
  const { home, soundsAt } = instrument;

  if (part.tonality === home.tonality) {
    return midiOf(`${home.tonality}${home.octave}`) + soundsAt;
  }

  const written = parts
    .filter((other) => other.tonality === part.tonality)
    .flatMap((other) => notesOf(other).map((note) => midiOf(note)));

  return nearestTonic(written, tonality) + soundsAt;
}

function resolveView(view: PlayPart["view"], instrument: Instrument): PlayScorePart["view"] {
  if (view === "blocks") {
    return "blocks";
  }

  return instrument.family === "frets" ? "tab" : "staff";
}

function writtenNotes(step: PlayScoreStep): string[] {
  if (step.kind === "rest") {
    return [];
  }

  return step.kind === "note" ? [step.written] : step.written;
}

function scorePart({
  instrument,
  part,
  parts,
  path,
}: {
  instrument: Instrument;
  part: PlayPart;
  parts: readonly PlayPart[];
  path: string;
}): Scored<PlayScorePart> {
  const tonality = readTonality(part.tonality);

  if (!tonality) {
    return problem(`${path}.tonality`, `No key signature writes ${part.tonality}`);
  }

  if (part.pickup !== undefined && part.pickup >= part.beatsPerBar) {
    return problem(`${path}.pickup`, "A pickup is shorter than a bar");
  }

  if (part.view === "notation" && crossesBar(part)) {
    return problem(`${path}.steps`, "A step can't cross a bar line in notation");
  }

  const notes = notesOf(part);
  const tonic = sharedTonic({ instrument, part, parts, tonality });

  const scored = part.steps.map(({ beats, sound }, index): Scored<PlayScoreStep> => {
    const place = { instrument, notes, path: `${path}.steps.${index}`, tonality, tonic };

    switch (sound.kind) {
      case "chord":
        return scoreChord({ ...place, beats, chord: sound });
      case "note":
        return scoreNote({ ...place, beats, note: sound.note });
      case "rest":
        return { problems: [], value: { beats, kind: "rest" } };
      default:
        return sound satisfies never;
    }
  });

  const problems = scored.flatMap((step) => step.problems);

  if (problems.length > 0) {
    return { problems, value: null };
  }

  const steps = scored.flatMap(({ value }) => (value ? [value] : []));
  const view = resolveView(part.view, instrument);
  const { tonality: _tonality, ...shown } = part;

  const abc =
    view === "blocks"
      ? null
      : partToAbc({
          clef: instrument.clef,
          part,
          steps: steps.map((step) => ({ beats: step.beats, notes: writtenNotes(step) })),
          tonality,
        });

  return { problems: [], value: { ...shown, abc, steps, tonicMidi: tonic, view } };
}

export function scorePlayOn(
  instrument: Instrument,
  { parts: written }: Pick<PlayFields, "parts">,
): Scored<PlayScore> {
  const scored = written.map((part, index) =>
    scorePart({ instrument, part, parts: written, path: `fields.parts.${index}` }),
  );

  const problems = scored.flatMap((part) => part.problems);

  if (problems.length > 0) {
    return { problems, value: null };
  }

  return {
    problems: [],
    value: {
      instrument: {
        drawing: drawInstrument(instrument),
        id: instrument.id,
        program: instrument.program,
      },
      limits: LIMITS,
      parts: scored.flatMap(({ value }) => (value ? [value] : [])),
    },
  };
}

/** Null when its instrument has no row or can't play it, which `verifyPlay` refuses to publish. */
export function scorePlay(fields: PlayFields): PlayScore | null {
  const instrument = findInstrument(fields.instrument);
  return instrument ? scorePlayOn(instrument, fields).value : null;
}

/** A block's saved set as the learner opens it; null for a block without one. */
export function viewPlaySet(
  set: { fields: PlayFields; played: PlayedSet | null } | undefined,
): PlaySetView | null {
  const score = set ? scorePlay(set.fields) : null;
  return set && score ? { played: set.played, score } : null;
}
