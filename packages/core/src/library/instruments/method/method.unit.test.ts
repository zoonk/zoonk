import { describe, expect, it } from "vitest";
import { type MethodPart } from "../contract";
import { instruments } from "../find-instrument";
import { type InstrumentId, instrumentIdSchema, playFieldsSchema } from "../play-contract";
import { type PlayPosition } from "../play-position-contract";
import { midiOf } from "../positions";
import { scorePlayOn } from "../score-play";
import { findTune } from "../tunes";
import { verifyPlay } from "../verify-play";
import { methodOf } from "./method-of";

const OCTAVE = 12;
const VALVE_SEMITONES = [0, 2, 1, 3];
const OPEN_SERIES = [0, 0, 12, 19, 24, 28, 31, 34, 36];

/** The United States frees what was published more than 95 years ago; other countries follow the author's death. */
const FREE_BEFORE = 1931;

const paths = instruments.map((instrument) => ({
  id: instrument.id,
  instrument,
  lessons: methodOf(instrument.id),
}));

function setFields(instrument: InstrumentId, parts: readonly MethodPart[]) {
  return playFieldsSchema.parse({
    instrument,
    parts: parts.map(({ tune: _tune, ...part }) => part),
  });
}

/** What the drawn position sounds, worked out from the instrument alone. Null when only a chart can say. */
function soundOf(
  position: PlayPosition,
  { instrument, tonic }: { instrument: (typeof instruments)[number]; tonic: number },
): number | null {
  const open = "strings" in instrument ? instrument.strings.map((note) => midiOf(note)) : [];

  const series =
    "fundamental" in instrument ? midiOf(instrument.fundamental) + instrument.soundsAt : 0;

  switch (position.kind) {
    case "frets": {
      const index = position.strings.findIndex((string) => string !== null);
      return (open[index] ?? 0) + (position.strings[index]?.fret ?? 0);
    }
    case "string":
      return (open[position.string] ?? 0) + position.fret;
    case "keys":
      return position.keys[0]?.midi ?? null;
    case "valves": {
      const down = position.pressed.reduce((sum, valve) => sum + (VALVE_SEMITONES[valve] ?? 0), 0);
      return series + (OPEN_SERIES[position.partial] ?? 0) - down;
    }
    case "slide":
      return series + (OPEN_SERIES[position.partial] ?? 0) - (position.position - 1);
    case "height":
      return tonic + position.semitones;
    case "holes":
      return null;
    default:
      return position satisfies never;
  }
}

function sumBeats(steps: readonly { beats: number }[]): number {
  return steps.reduce((sum, step) => sum + step.beats, 0);
}

describe(methodOf, () => {
  it("teaches every instrument in six chapters of four lessons", () => {
    expect(paths.map(({ id }) => id).toSorted()).toStrictEqual(
      instrumentIdSchema.options.toSorted(),
    );

    const shapes = paths.map(({ lessons }) => ({
      chapters: [...Map.groupBy(lessons, ({ chapter }) => chapter).values()].map(
        (items) => items.length,
      ),
      lessons: new Set(lessons.map(({ key }) => key)).size,
    }));

    expect(shapes).toStrictEqual(paths.map(() => ({ chapters: [4, 4, 4, 4, 4, 4], lessons: 24 })));
  });

  it.each(paths)("asks the $id only for sounds taught by then, that hands can play", (path) => {
    const { id, instrument, lessons } = path;

    const problems = lessons.flatMap(({ key, play, shows }, index) => {
      const soFar = lessons.slice(0, index + 1);

      const taught = {
        chords: soFar.flatMap(({ adds }) => adds.chords),
        notes: soFar.flatMap(({ adds }) => adds.notes),
      };

      return [play, shows]
        .filter((parts) => parts.length > 0)
        .flatMap((parts) => verifyPlay(setFields(id, parts), taught))
        .map(({ message }) => `${key}: ${message}`);
    });

    expect(problems).toStrictEqual([]);

    expect(lessons.flatMap(({ adds }) => adds.notes)).toStrictEqual(instrument.notes);
  });

  it.each(paths)("draws the $id's hands where each note sounds", ({ id, instrument, lessons }) => {
    const parts = lessons.flatMap(
      ({ play }) => scorePlayOn(instrument, setFields(id, play)).value?.parts ?? [],
    );

    const wrong = parts.flatMap(({ key, steps, tonicMidi }) =>
      steps.flatMap((step) => {
        const drawn =
          step.kind === "note" ? soundOf(step.position, { instrument, tonic: tonicMidi }) : null;

        return step.kind === "note" && drawn !== null && drawn !== step.midi
          ? [`${key}: ${step.written} is drawn at ${drawn}`]
          : [];
      }),
    );

    expect(parts.length).toBeGreaterThan(lessons.length);
    expect(wrong).toStrictEqual([]);
  });

  it.each(paths)("brings each part of the $id's sets from one lesson, unchanged", ({ lessons }) => {
    const sources = lessons.map(({ key, play }) =>
      play.map((part) => (part.key.startsWith(`${key}/`) ? "own" : "earlier")),
    );

    const [first, ...others] = sources;

    expect(first).not.toContain("earlier");
    expect(others.map((items) => items[0])).toStrictEqual(others.map(() => "earlier"));
    expect(sources.every((items) => items.includes("own"))).toBe(true);

    const introduced = lessons.map(({ key }) => key);

    const notYet = lessons.flatMap(({ key, play }, index) =>
      play
        .filter(
          (part) =>
            !introduced.slice(0, index + 1).some((lesson) => part.key.startsWith(`${lesson}/`)),
        )
        .map((part) => `${key} plays ${part.key}`),
    );

    expect(notYet).toStrictEqual([]);

    const parts = lessons.flatMap(({ play }) => play);

    const versions = Map.groupBy(parts, (part) => part.key).values();

    const changed = [...versions].filter(
      (same) => new Set(same.map((part) => JSON.stringify(part))).size > 1,
    );

    expect(changed).toStrictEqual([]);
  });

  it.each(paths)("fills the bars of the $id's parts that repeat", ({ lessons }) => {
    const uneven = lessons
      .flatMap(({ play }) => play)
      .filter(({ beatsPerBar, steps, times }) => times > 1 && sumBeats(steps) % beatsPerBar !== 0)
      .map(({ key }) => key);

    expect(uneven).toStrictEqual([]);
  });

  it.each(paths)("keeps each tune in one key within a set for the $id", ({ lessons }) => {
    const clashes = lessons.flatMap(({ key, play }) => {
      const byTune = Map.groupBy(
        play.filter((part) => part.tune),
        (part) => part.tune,
      );

      return [...byTune]
        .filter(([, parts]) => new Set(parts.map((part) => part.tonality)).size > 1)
        .map(([tune]) => `${key} changes the key of ${String(tune)}`);
    });

    expect(clashes).toStrictEqual([]);
  });

  it("never gives two notes of a woodwind one fingering, unless they are octaves apart", () => {
    const problems = instruments.flatMap((instrument) => {
      if (instrument.family !== "woodwind") {
        return [];
      }

      const holes = new Set(instrument.holes.map(({ id }) => id));
      const fingerings = Object.entries(instrument.fingerings);

      const shared = [
        ...Map.groupBy(fingerings, ([, closed]) => closed.toSorted().join(" ")).values(),
      ].filter((same) => new Set(same.map(([note]) => midiOf(note) % OCTAVE)).size > 1);

      return [
        ...shared.map((same) => `${instrument.id}: ${same.map(([note]) => note).join(" and ")}`),
        ...fingerings
          .filter(([, closed]) => !closed.every((id) => holes.has(id)))
          .map(([note]) => `${instrument.id}: ${note} holds down a key it doesn't have`),
      ];
    });

    expect(problems).toStrictEqual([]);
  });
});

describe("the tunes a path teaches", () => {
  it("are old enough for anyone to use, with a chord for every bar", () => {
    const taught = new Set(
      paths.flatMap(({ lessons }) =>
        lessons.flatMap(({ play }) => play.flatMap(({ tune }) => tune ?? [])),
      ),
    );

    expect(taught.size).toBeGreaterThan(0);

    const problems = [...taught].flatMap((id) => {
      const { beatsPerBar, chords, first, origin, pickup = 0, second } = findTune(id);
      const bars = Math.ceil((sumBeats(first) + sumBeats(second) - pickup) / beatsPerBar);

      return [
        origin.year >= FREE_BEFORE && `${id} is from ${origin.year}`,
        chords && sumBeats(chords) !== bars * beatsPerBar && `${id} has ${bars} bars`,
      ].filter(Boolean);
    });

    expect(problems).toStrictEqual([]);
  });
});
