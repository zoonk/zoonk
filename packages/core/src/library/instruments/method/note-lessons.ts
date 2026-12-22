/* oxlint-disable no-magic-numbers -- Steps of the scale are the method's own data. */
import { type Instrument } from "../contract";
import { type LessonDraft } from "./build-method";
import { type PartWriter, besideLine, twiceLine, walkLine } from "./write-parts";

const FIRST_FIVE = 5;
const QUICK_TEMPO = 50;

export function leapsAndTunes({ notes }: Instrument, write: PartWriter): LessonDraft[] {
  return [
    {
      key: "leaps",
      play: [
        "fifth-note/walk",
        write.notes("skips", "1 3 5 3 | 1:4", { times: 2 }),
        write.notes("wide", "1 5 1 5 | 1:4", { times: 2 }),
        write.notes("phrase", "3 5 1:1.5 2:.5 | 3:4", { times: 2, tune: "jingle-bells" }),
      ],
      shows: ["skips"],
    },
    {
      adds: { notes: notes.slice(FIRST_FIVE, FIRST_FIVE + 1) },
      key: "sixth-note",
      play: [
        "leaps/skips",
        write.notes("alone", twiceLine([6]), { times: 2 }),
        write.notes("beside", besideLine(6), { times: 2 }),
        write.notes("phrase", "1 1 5 5 | 6 6 5:2", { times: 2, tune: "twinkle" }),
      ],
      shows: ["alone"],
    },
    {
      key: "jingle-bells",
      play: [
        "sixth-note/beside",
        write.tune("first-half", "jingle-bells", { part: "first", place: write.home }),
        write.tune("tune", "jingle-bells", { place: write.home }),
      ],
      shows: ["first-half"],
    },
    {
      key: "twinkle",
      play: [
        "sixth-note/phrase",
        write.notes("middle", "5 5 4 4 | 3 3 2:2", { times: 2 }),
        write.tune("tune", "twinkle", { place: write.home }),
      ],
      shows: ["tune"],
    },
  ];
}

export function odeInTime(write: PartWriter) {
  return [
    write.notes("dotted", "3:1.5 2:.5 2:2 | 2:1.5 1:.5 1:2", { beat: true, times: 2 }),
    write.tune("tune", "ode-to-joy", { beat: true, place: write.home, tempo: 72 }),
  ];
}

export function notesInTime(write: PartWriter): LessonDraft[] {
  return [
    {
      key: "on-the-beat",
      play: [
        "twinkle/middle",
        write.notes("pulse", "1 1 1 1", { beat: true, times: 4 }),
        write.notes("walk", walkLine(5), { beat: true, times: 2 }),
        write.tune("tune", "au-clair-de-la-lune", { beat: true, place: write.home, times: 2 }),
      ],
      shows: ["pulse"],
    },
    {
      key: "hold-and-rest",
      play: [
        "on-the-beat/walk",
        write.notes("hold", "1:4 | 3:4 | 5:4 | 1:4", { beat: true }),
        write.notes("gap", "1 z 2 z | 3 z 1 z", { beat: true, times: 2 }),
        write.notes("phrase", "1 3 4 | 5:4 | z 1 3 4 | 5:4", {
          beat: true,
          pickup: 3,
          tempo: 72,
          tune: "when-the-saints",
        }),
      ],
      shows: ["gap"],
    },
    {
      key: "two-per-beat",
      play: [
        "hold-and-rest/gap",
        write.notes("pairs", "1 1:.5 1:.5 2 2:.5 2:.5 | 3 3:.5 3:.5 1:2", { beat: true, times: 2 }),
        write.tune("tune", "mary-had-a-little-lamb", {
          beat: true,
          place: write.home,
          tempo: QUICK_TEMPO,
          times: 2,
          twiceAsQuick: true,
        }),
      ],
      shows: ["pairs"],
    },
    { key: "ode-in-time", play: ["two-per-beat/pairs", ...odeInTime(write)], shows: ["dotted"] },
  ];
}

/** The notes `amazing-grace` and `happy-birthday` need beyond the ones taught by now. */
export function lastNotes({
  after,
  instrument: { notes },
  warmUps: [firstWarmUp, secondWarmUp = "more-notes/walk"],
  write,
}: {
  after: number;
  instrument: Instrument;
  warmUps: [LessonDraft["play"][number], LessonDraft["play"][number]?];
  write: PartWriter;
}): LessonDraft[] {
  const [more = "", ...next] = notes.slice(after);
  const place = write.wide;
  const degree = write.degreeOf(more, place);
  const nextDegrees = next.map((note) => write.degreeOf(note, place));

  return [
    {
      adds: { notes: [more] },
      key: "more-notes",
      play: [
        firstWarmUp,
        write.notes("alone", twiceLine([degree]), { place, times: 2 }),
        write.notes("beside", besideLine(degree), { place, times: 2 }),
        write.notes("walk", walkLine(degree), { place, times: 2 }),
      ],
      shows: ["alone"],
    },
    {
      adds: { notes: next },
      key: "next-notes",
      play: [
        secondWarmUp,
        write.notes("alone", twiceLine(nextDegrees), { place, times: 2 }),
        write.notes("walk", walkLine(nextDegrees.at(-1) ?? 1), { place, times: 2 }),
        write.notes("phrase", "5,:.5 5,:.5 | 6, 5, 1 | 7,:2", {
          beatsPerBar: 3,
          pickup: 1,
          place,
          times: 2,
          tune: "happy-birthday",
        }),
      ],
      shows: ["alone"],
    },
  ];
}

export function moreNotes(instrument: Instrument, write: PartWriter): LessonDraft[] {
  return [
    ...lastNotes({ after: FIRST_FIVE + 1, instrument, warmUps: ["leaps/skips"], write }),
    {
      key: "wide-leaps",
      play: [
        "next-notes/walk",
        write.notes("climb", "5, 1 3 5 | 3 1 5,:2", { place: write.wide, times: 2 }),
        write.notes("phrase", "5, | 1:2 3:.5 1:.5 | 3:2 2 | 1:2 6, | 5,:2", {
          beatsPerBar: 3,
          pickup: 1,
          place: write.wide,
          tune: "amazing-grace",
        }),
      ],
      shows: ["climb"],
    },
    {
      key: "amazing-grace",
      play: [
        "wide-leaps/climb",
        write.tune("first-half", "amazing-grace", { part: "first" }),
        write.tune("second-half", "amazing-grace", { part: "second" }),
        write.tune("tune", "amazing-grace"),
      ],
      shows: ["first-half"],
    },
  ];
}
