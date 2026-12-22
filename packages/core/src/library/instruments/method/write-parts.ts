import { type ChordName, type Instrument, type KeyPlace, type TuneStep } from "../contract";
import { type PlayPart } from "../play-contract";
import { degreeAtNote, noteAtDegree, readTonality } from "../tonality";
import { line, tuneSteps } from "../tune-steps";
import { type TuneId, findTune } from "../tunes";
import { type PartDraft } from "./build-method";

const FREE_TEMPO = 60;
const BEATS_PER_BAR = 4;
const SHORTEST_WALK = 3;
const SCALE = Array.from({ length: 7 }, (_, index) => index + 1);

type Timing = { tempo?: number; times?: number };

type NotesOptions = Timing & {
  beatsPerBar?: number;
  /** Keeps time. Without it, each step waits for the learner. */
  beat?: boolean;
  pickup?: number;
  place?: KeyPlace;
  tune?: TuneId;
  view?: PlayPart["view"];
};

function totalBeats(steps: readonly TuneStep[]): number {
  return steps.reduce((sum, step) => sum + step.beats, 0);
}

function timing({ beat = false, tempo = FREE_TEMPO, times = 1 }: Timing & { beat?: boolean }) {
  return { pace: beat ? ("beat" as const) : ("free" as const), tempo, times };
}

function rootAt(degree: number, { octave, tonality }: KeyPlace): string {
  const key = readTonality(tonality);
  return key ? noteAtDegree({ degree, octave, tonality: key }).slice(0, -1) : "";
}

function degreeOf(note: string, { octave, tonality }: KeyPlace): number {
  const key = readTonality(tonality);
  return key ? degreeAtNote({ note, octave, tonality: key }) : 0;
}

/** Splits long chords into one strum every `every` beats. */
function strums(steps: readonly TuneStep[], every: number): TuneStep[] {
  return steps.flatMap((step) =>
    Array.from({ length: step.beats / every }, () => ({ ...step, beats: every })),
  );
}

function halved(steps: readonly TuneStep[]): TuneStep[] {
  return steps.map((step) => ({ ...step, beats: step.beats / 2 }));
}

export type PartWriter = ReturnType<typeof partWriter>;

/** Writes an instrument's parts from steps of its scale, in the key its hands know. */
export function partWriter(instrument: Instrument) {
  const { home, wide = home } = instrument;
  const shapes: readonly ChordName[] = "chords" in instrument ? instrument.chords : [];
  const notation = instrument.family === "voice" ? "blocks" : "notation";

  function notes(
    name: string,
    steps: readonly TuneStep[] | string,
    { beatsPerBar = BEATS_PER_BAR, pickup, place = home, tune, view, ...time }: NotesOptions = {},
  ): PartDraft {
    return {
      ...timing(time),
      beatsPerBar,
      name,
      ...(pickup && { pickup }),
      steps: tuneSteps({ ...place, steps: typeof steps === "string" ? line(steps) : steps }),
      tonality: place.tonality,
      ...(tune && { tune }),
      view: view === "blocks" ? view : notation,
    };
  }

  function chordAt(degree: number): ChordName {
    const root = rootAt(degree, home);
    const shape = shapes.find((item) => item.root === root);

    if (!shape) {
      throw new Error(`The ${instrument.id} has no chord on ${root}`);
    }

    return { quality: shape.quality, root };
  }

  function chords(
    name: string,
    steps: readonly TuneStep[] | string,
    { beat, beatsPerBar = BEATS_PER_BAR, tune, ...time }: Omit<NotesOptions, "place" | "view"> = {},
  ): PartDraft {
    return {
      ...timing({ beat, ...time }),
      beatsPerBar,
      name,
      steps: (typeof steps === "string" ? line(steps) : steps).map((step) => ({
        beats: step.beats,
        sound: "rest" in step ? { kind: "rest" } : { kind: "chord", ...chordAt(step.degree) },
      })),
      tonality: home.tonality,
      ...(tune && { tune }),
      view: "blocks",
    };
  }

  /** The degree of `home` each chord stands on, in teaching order. */
  const chordDegrees = shapes.map(
    ({ root }) => SCALE.find((degree) => rootAt(degree, home) === root) ?? 1,
  );

  function tunePart(
    name: string,
    id: TuneId,
    {
      part,
      place = wide,
      twiceAsQuick = false,
      ...options
    }: Timing &
      Pick<NotesOptions, "beat" | "place" | "view"> & {
        part?: "first" | "second";
        /** Two of its notes share each beat. */
        twiceAsQuick?: boolean;
      } = {},
  ): PartDraft {
    const { beatsPerBar, first, pickup = 0, second } = findTune(id);
    const overBar = (totalBeats(first) - pickup) % beatsPerBar;
    const secondPickup = overBar === 0 ? 0 : beatsPerBar - overBar;

    const steps = { first, second, whole: [...first, ...second] }[part ?? "whole"];

    return notes(name, twiceAsQuick ? halved(steps) : steps, {
      ...options,
      beatsPerBar,
      pickup: part === "second" ? secondPickup : pickup,
      place,
      tune: id,
    });
  }

  function tuneChords(
    name: string,
    id: TuneId,
    { every, first = false, ...time }: Timing & { beat?: boolean; every: number; first?: boolean },
  ): PartDraft {
    const { beatsPerBar, chords: written = [] } = findTune(id);
    const steps = first ? written.slice(0, written.length / 2) : written;

    return chords(name, strums(steps, every), { ...time, beatsPerBar, tune: id });
  }

  /** The low part under a tune: the note its chord stands on, held for two beats. */
  function bassLine(name: string, id: TuneId, time: Timing): PartDraft {
    const { chords: written = [] } = findTune(id);
    return notes(name, strums(written, 2), { ...time, beat: true, tune: id });
  }

  return {
    bassLine,
    chordDegrees,
    chords,
    degreeOf,
    home,
    notes,
    tune: tunePart,
    tuneChords,
    wide,
  };
}

/** The note next to `degree` on the tonic's side, which was taught before it. */
function besideDegree(degree: number): number {
  return degree < 1 ? degree + 1 : degree - 1;
}

export function besideLine(degree: number): string {
  const known = besideDegree(degree);
  return `${known} ${degree} ${known} ${degree} | ${known}:4`;
}

function stepsBetween(from: number, to: number): number[] {
  const way = Math.sign(to - from);
  return Array.from({ length: Math.abs(to - from) }, (_, index) => from + index * way);
}

/** Step by step to `degree` and back to the tonic, the last note filling its bar. */
export function walkLine(degree: number): string {
  const start = degree < 1 ? Math.max(1, degree + SHORTEST_WALK) : 1;
  const path = [...stepsBetween(start, degree), ...stepsBetween(degree, 1), 1];
  const last = BEATS_PER_BAR - ((path.length - 1) % BEATS_PER_BAR);

  return [...path.slice(0, -1), `${path.at(-1)}:${last}`].join(" ");
}

export function twiceLine(degrees: readonly number[]): string {
  return degrees.map((degree) => `${degree}:2 ${degree}:2`).join(" | ");
}
