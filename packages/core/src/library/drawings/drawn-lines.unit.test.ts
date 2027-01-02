import { drawnLessonSchema } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { describe, expect, it } from "vitest";
import { sayOnDrawing } from "./drawing-words";
import { editDrawnWords, listDropNeeds } from "./drawn-lines";
import { findNumbersLeft } from "./numbers-on-picture";
import { canGoWithout } from "./what-can-go";

const icon = "receipt";
const idea = { about: "The day", icon, text: "It decides." };

function toCase(id: string, day: number) {
  return {
    after: `It's day ${day}.`,
    id,
    name: id,
    press: "Count",
    state: { day },
    text: "Watch the count.",
    title: `Day ${day}`,
  };
}

const lesson = drawnLessonSchema.parse({
  cases: [toCase("money", 26), toCase("credit", 41), toCase("repair", 120)],
  ideas: ["Use", "Days", "You"].map((label) => ({ ...idea, label })),
  map: {
    names: ["money", "credit", "repair"].map((id) => ({ case: id, word: id })),
    what: "What to offer.",
  },
  opening: {
    picture: [
      { icon, label: "Receipt" },
      { icon, label: "Lamp" },
    ],
    text: "A lamp comes back.",
  },
  practice: [
    {
      ask: "Offer credit",
      start: { day: 1 },
      works: { line: "Day 41 is credit.", when: { gets: "credit" }, word: "Credit" },
    },
  ],
  question: {
    explanation: "The day decides.",
    places: ["money", "credit", "repair"].map((id) => ({ case: id, text: id })),
    put: [2, 0, 1, 2].map((at) => ({
      ask: "What do you offer?",
      at,
      shows: { icon, text: `One for ${at}` },
      why: "By its day.",
    })),
  },
  title: "The day decides",
  uses: {
    rows: ["Asked", "Late"].map((name) => ({ does: "Count", icon, name })),
    text: "Count the days.",
    title: "When they ask",
  },
});

const NOTHING = { dropped: [], onPicture: {}, said: {} };

describe("what somebody words otherwise on a drawn lesson", () => {
  it("changes the line it names, and nothing that isn't a line", () => {
    const edited = editDrawnWords(lesson, {
      ...NOTHING,
      said: { "cases.0.title": "Early", "practice.0.works.line": "It's credit by then." },
    });

    expect(edited?.cases[0]).toStrictEqual({ ...lesson.cases[0], title: "Early" });
    expect(edited?.practice[0]?.works.line).toBe("It's credit by then.");

    // What a case sets, which answer is right and the pictures aren't words.
    const refused = ["cases.0.state.day", "cases.0.id", "question.put.0.at", "ideas.0.icon", "x"];

    expect(
      refused.map((at) => editDrawnWords(lesson, { ...NOTHING, said: { [at]: "1" } })),
    ).toStrictEqual(refused.map(() => null));
  });

  it("takes a case out with its name on the map and its questions, and never the last try", () => {
    const edited = editDrawnWords(lesson, { ...NOTHING, dropped: ["cases.1"] });

    expect(edited?.map.names.map(({ word }) => word)).toStrictEqual(["money", "repair"]);
    expect(edited?.question?.places.map(({ text }) => text)).toStrictEqual(["money", "repair"]);

    expect(edited?.question?.put.map(({ at, shows }) => [at, shows.text])).toStrictEqual([
      [1, "One for 2"],
      [0, "One for 0"],
      [1, "One for 2"],
    ]);

    expect(editDrawnWords(lesson, { ...NOTHING, dropped: ["practice.0"] })).toBeNull();
  });

  it("knows what can go together before anybody sends it", () => {
    const [first] = lesson.practice;
    const longer = { ...lesson, practice: first ? [first, first] : [] };
    const drops = ["cases.0", "cases.1", "cases.2", "practice.0", "practice.1"];

    const together = Array.from({ length: 2 ** drops.length }, (_, set) =>
      drops.filter((_drop, index) => Math.floor(set / 2 ** index) % 2 === 1),
    );

    const needs = listDropNeeds(longer);
    const allowed = together.filter((dropped) => canGoWithout(needs, dropped));

    expect(allowed).toStrictEqual(
      together.filter((dropped) => editDrawnWords(longer, { ...NOTHING, dropped }) !== null),
    );

    expect(allowed).toContainEqual(["practice.0"]);
    expect(allowed).not.toContainEqual(["practice.0", "practice.1"]);
  });

  it("says another word on the picture, then another in its place", () => {
    const first = editDrawnWords(lesson, { ...NOTHING, onPicture: { "store credit": "voucher" } });

    const second =
      first && editDrawnWords(first, { ...NOTHING, onPicture: { voucher: "R&D gift card" } });

    expect(second?.drawn).toStrictEqual({ "store credit": "R&D gift card" });

    const drawing = sayOnDrawing(
      {
        action: "Count",
        cases: [],
        icons: [],
        pictures: ["<svg><text>store credit</text><text>day 30</text></svg>"],
        places: {},
        problems: [],
        start: {},
        tries: [],
        wanted: {},
      },
      second?.drawn ?? {},
    );

    expect(drawing.pictures).toStrictEqual([
      "<svg><text>R&amp;D gift card</text><text>day 30</text></svg>",
    ]);
  });
});

describe(findNumbersLeft, () => {
  const shown = ["day 30", "90", "$2,000"];
  const before = new Map([["cases.0.text", "Money goes back up to day 30, or $2,000."]]);

  const find = (text: string, onPicture = {}) =>
    findNumbersLeft({ before, edits: { onPicture, said: { "cases.0.text": text } }, shown });

  it("finds the number a line changed while its picture still shows the old one", () => {
    expect(find("Money goes back up to day 45, or $2,000.")).toStrictEqual([
      { at: "cases.0.text", number: "30" },
    ]);
  });

  it("finds one changed on the picture itself, whose marks stand where the old one was", () => {
    expect(find("Money goes back up to day 30, or $2,000.", { "day 30": "day 45" })).toStrictEqual([
      { at: "day 30", number: "30" },
    ]);
  });

  it("leaves other words alone, and a line that only says less", () => {
    expect(find("You get your money for the first 30 days, or $2,000.")).toStrictEqual([]);
    expect(find("Money goes back early on.")).toStrictEqual([]);
  });
});
