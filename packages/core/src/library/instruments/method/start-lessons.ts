/* oxlint-disable no-magic-numbers -- Steps of the scale are the method's own data. */
import { type Instrument } from "../contract";
import { type LessonDraft } from "./build-method";
import { type PartWriter, besideLine, twiceLine, walkLine } from "./write-parts";

const FIRST_NOTES = 3;

/** Bowed and blown sounds are hard to make, so each of the first three notes gets its own lesson. */
function oneByOne({ notes }: Instrument, write: PartWriter): LessonDraft[] {
  const [first = "", second = "", third = ""] = notes;
  const blocks = { view: "blocks" } as const;
  const [one, two, three] = [first, second, third].map((note) => write.degreeOf(note, write.home));

  return [
    {
      adds: { notes: [first] },
      key: "first-sound",
      play: [
        write.notes("long", `${one}:4`, { ...blocks, times: 4 }),
        write.notes("steady", `${one}:2 ${one}:2 | ${one}:4`, { ...blocks, times: 2 }),
      ],
      shows: ["long"],
    },
    {
      adds: { notes: [second] },
      key: "second-note",
      play: [
        "first-sound/long",
        write.notes("alone", `${two}:4`, { ...blocks, times: 3 }),
        write.notes("change", `${one}:2 ${two}:2 | ${one}:2 ${two}:2`, { ...blocks, times: 2 }),
        write.notes("mixed", `${one} ${one} ${two} ${two} | ${one} ${two} ${one}:2`, {
          ...blocks,
          times: 2,
        }),
      ],
      shows: ["alone"],
    },
    {
      adds: { notes: [third] },
      key: "third-note",
      play: [
        "second-note/change",
        write.notes("alone", `${three}:4`, { ...blocks, times: 3 }),
        write.notes("beside", `${two}:2 ${three}:2 | ${two}:2 ${three}:2`, { ...blocks, times: 2 }),
        write.tune("phrase", "mary-had-a-little-lamb", {
          ...blocks,
          part: "first",
          place: write.home,
        }),
      ],
      shows: ["alone"],
    },
  ];
}

function allThree({ notes }: Instrument, write: PartWriter): LessonDraft[] {
  const blocks = { view: "blocks" } as const;

  return [
    {
      adds: { notes: notes.slice(0, FIRST_NOTES) },
      key: "first-notes",
      play: [
        write.notes("each", "3 3 3:2 | 2 2 2:2 | 1 1 1:2", blocks),
        write.tune("phrase", "mary-had-a-little-lamb", {
          ...blocks,
          part: "first",
          place: write.home,
        }),
      ],
      shows: ["each"],
    },
    {
      key: "steady",
      play: [
        "first-notes/phrase",
        write.notes("long", "1:4 | 2:4 | 3:4 | 1:4", blocks),
        write.notes("even", "1 1 1 1 | 2 2 2 2 | 3 3 3 3 | 1:4", blocks),
        write.notes("walk", walkLine(3), { ...blocks, times: 2 }),
      ],
      shows: ["long"],
    },
    {
      key: "jump",
      play: [
        "steady/walk",
        write.notes("skip", "1 3 1 3 | 1:4", { ...blocks, times: 2 }),
        write.notes("mixed", "1 3 2 3 | 1 2 1:2", { ...blocks, times: 2 }),
      ],
      shows: ["skip"],
    },
  ];
}

export function firstSounds(instrument: Instrument, write: PartWriter): LessonDraft[] {
  const needsBreathOrBow = ["bowed", "brass", "woodwind"].includes(instrument.family);

  return [
    ...(needsBreathOrBow ? oneByOne(instrument, write) : allThree(instrument, write)),
    {
      key: "mary-had-a-little-lamb",
      play: [
        needsBreathOrBow ? "third-note/beside" : "jump/mixed",
        write.tune("second-half", "mary-had-a-little-lamb", {
          part: "second",
          place: write.home,
          view: "blocks",
        }),
        write.tune("tune", "mary-had-a-little-lamb", { place: write.home, view: "blocks" }),
      ],
      shows: ["tune"],
    },
  ];
}

export function firstTune({ notes }: Instrument, write: PartWriter): LessonDraft[] {
  const [fourth = "", fifth = ""] = notes.slice(FIRST_NOTES);

  return [
    {
      key: "long-and-short",
      play: [
        "mary-had-a-little-lamb/tune",
        write.notes("lengths", "1 1 1:2 | 2 2 2:2 | 3 3 3:2 | 1:4"),
        write.tune("start", "au-clair-de-la-lune", { part: "first", place: write.home, times: 2 }),
        write.tune("tune", "au-clair-de-la-lune", { place: write.home, times: 2 }),
      ],
      shows: ["tune"],
    },
    {
      adds: { notes: [fourth] },
      key: "fourth-note",
      play: [
        "long-and-short/tune",
        write.notes("alone", twiceLine([4]), { times: 2 }),
        write.notes("beside", besideLine(4), { times: 2 }),
        write.notes("walk", walkLine(4), { times: 2 }),
      ],
      shows: ["alone"],
    },
    {
      adds: { notes: [fifth] },
      key: "fifth-note",
      play: [
        "fourth-note/walk",
        write.notes("alone", twiceLine([5]), { times: 2 }),
        write.notes("beside", besideLine(5), { times: 2 }),
        write.notes("walk", walkLine(5), { times: 2 }),
      ],
      shows: ["alone"],
    },
    {
      key: "ode-to-joy",
      play: [
        "fifth-note/walk",
        write.tune("first-half", "ode-to-joy", { part: "first", place: write.home }),
        write.tune("second-half", "ode-to-joy", { part: "second", place: write.home }),
        write.tune("tune", "ode-to-joy", { place: write.home }),
      ],
      shows: ["first-half"],
    },
  ];
}
