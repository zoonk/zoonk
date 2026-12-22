/* oxlint-disable no-magic-numbers -- Steps of the scale are the method's own data. */
import { type ChordName, type Instrument } from "../contract";
import { type LessonDraft } from "./build-method";
import { type LessonKey } from "./lesson-keys";
import { lastNotes, odeInTime } from "./note-lessons";
import { type PartWriter } from "./write-parts";

const STRUM_TWICE_TEMPO = 50;
const FIRST_FIVE = 5;
const LEFT_HAND_NOTES = 3;

type ChordInstrument = Extract<Instrument, { chords: unknown }>;

type ChordLesson = {
  chords: readonly ChordName[];
  index: number;
  key: LessonKey;
  warmUp: LessonDraft["play"][number];
  write: PartWriter;
};

/** One chord alone, then changes between it and the chord tunes come home to. */
function chordLesson({ chords, index, key, warmUp, write }: ChordLesson): LessonDraft {
  const [firstDegree = 1] = write.chordDegrees;
  const degree = write.chordDegrees[index] ?? 1;
  const known = degree === 1 ? firstDegree : 1;

  return {
    adds: { chords: chords.slice(index, index + 1) },
    key,
    play: [
      warmUp,
      write.chords("alone", `${degree}:4`, { times: index === 0 ? 4 : 3 }),
      index === 0
        ? write.chords("again", `${degree}:2 ${degree}:2 | ${degree}:4`, { times: 2 })
        : write.chords("change", `${known}:4 | ${degree}:4`, { times: 4 }),
    ],
    shows: ["alone"],
  };
}

function chordSong(warmUp: LessonDraft["play"][number], write: PartWriter): LessonDraft {
  return {
    key: "chord-song",
    play: [
      warmUp,
      "ode-to-joy/first-half",
      write.tuneChords("first-half", "ode-to-joy", { every: 2, first: true }),
      write.tuneChords("tune", "ode-to-joy", { every: 2 }),
    ],
    shows: ["first-half"],
  };
}

export function firstChords(instrument: ChordInstrument, write: PartWriter): LessonDraft[] {
  const { chords, family, notes } = instrument;

  if (family === "frets") {
    return [
      chordLesson({ chords, index: 0, key: "first-chord", warmUp: "fifth-note/walk", write }),
      chordLesson({ chords, index: 1, key: "second-chord", warmUp: "first-chord/again", write }),
      chordLesson({ chords, index: 2, key: "third-chord", warmUp: "second-chord/change", write }),
      chordSong("third-chord/change", write),
    ];
  }

  const leftHand = { ...write.home, octave: write.home.octave - 1 };

  return [
    {
      adds: { notes: notes.slice(FIRST_FIVE, FIRST_FIVE + LEFT_HAND_NOTES) },
      key: "left-hand",
      play: [
        "fifth-note/walk",
        write.notes("each", "3 3 3:2 | 2 2 2:2 | 1 1 1:2", { place: leftHand, view: "blocks" }),
        write.tune("tune", "hot-cross-buns", { place: leftHand, times: 2, view: "blocks" }),
      ],
      shows: ["each"],
    },
    chordLesson({ chords, index: 0, key: "first-chord", warmUp: "left-hand/each", write }),
    chordLesson({ chords, index: 1, key: "second-chord", warmUp: "first-chord/again", write }),
    chordSong("second-chord/change", write),
  ];
}

export function chordsInTime(write: PartWriter): LessonDraft[] {
  const twice = { beat: true, tempo: STRUM_TWICE_TEMPO, times: 2 };

  return [
    {
      key: "strum",
      play: [
        "chord-song/first-half",
        write.chords("pulse", "1 1 1 1", { beat: true, times: 4 }),
        write.chords("stop", "1 1 1 z", { beat: true, times: 4 }),
      ],
      shows: ["pulse"],
    },
    {
      key: "change-in-time",
      play: [
        "strum/stop",
        write.chords("gap", "1 1 1 z | 5 5 5 z", { beat: true, times: 4 }),
        write.tuneChords("tune", "ode-to-joy", { beat: true, every: 2 }),
      ],
      shows: ["gap"],
    },
    {
      key: "strum-twice",
      play: [
        "change-in-time/gap",
        write.chords("even", "1:.5 1:.5 1:.5 1:.5 1:.5 1:.5 1:.5 1:.5", twice),
        write.chords("pattern", "1 1:.5 1:.5 1 1:.5 1:.5", { ...twice, times: 4 }),
        write.chords("change", "1 1:.5 1:.5 1 z | 5 5:.5 5:.5 5 z", twice),
      ],
      shows: ["pattern"],
    },
    {
      key: "ode-in-time",
      play: [
        "strum-twice/pattern",
        ...odeInTime(write),
        write.tuneChords("chords", "ode-to-joy", { beat: true, every: 2, tempo: 72 }),
      ],
      shows: ["dotted"],
    },
  ];
}

export function moreChords(instrument: ChordInstrument, write: PartWriter): LessonDraft[] {
  const { chords, family } = instrument;
  const isFretted = family === "frets";
  const fourth = isFretted ? "fourth-chord" : "third-chord";

  const change = chordLesson({
    chords,
    index: isFretted ? 3 : 2,
    key: fourth,
    warmUp: "ode-in-time/chords",
    write,
  });

  return [
    {
      ...change,
      play: [...change.play, write.chords("three", "1:4 | 4:4 | 5:4 | 1:4", { times: 2 })],
    },
    {
      adds: { chords: isFretted ? [] : chords.slice(3) },
      key: "four-chords",
      play: [
        `${fourth}/three`,
        ...(isFretted ? [] : [write.chords("alone", "6:4", { times: 3 })]),
        write.chords("loop", "1:4 | 5:4 | 6:4 | 4:4", { times: 3 }),
        write.chords("in-time", "1 1 1 z | 5 5 5 z | 6 6 6 z | 4 4 4 z", { beat: true, times: 2 }),
      ],
      shows: [isFretted ? "loop" : "alone"],
    },
    ...lastNotes({
      after: isFretted ? FIRST_FIVE : FIRST_FIVE + LEFT_HAND_NOTES,
      instrument,
      warmUps: ["fifth-note/walk"],
      write,
    }),
  ];
}
