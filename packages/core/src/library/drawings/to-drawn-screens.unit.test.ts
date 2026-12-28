import {
  type DrawnLesson,
  type DrawnTry,
  drawnLessonSchema,
} from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { describe, expect, it } from "vitest";
import { safeParseStepContent } from "../steps/contract/step-contract";
import { type RecordedDrawing, recordDrawing } from "./program/record-drawing";
import { toDrawnScreens } from "./to-drawn-screens";

/** Two cups, each empty, half or full. */
const CUPS = `tool({
    act: { label: "Pour", film: () => [{ ms: 100 }] },
    draw: ({ left, right }) => <p>{left} {right}</p>,
    moves: ({ left, right }) => [
      { id: "left", stops: [0, 1, 2].map((n) => ({ says: String(n), to: { left: n, right } })) },
      { id: "right", stops: [0, 1, 2].map((n) => ({ says: String(n), to: { left, right: n } })) },
    ],
    result: ({ left, right }) => ({ total: left + right }),
    start: { left: 0, right: 0 },
  });`;

const icon = { does: "Said", icon: "cup", label: "Cup", name: "Cup" };
const idea = { about: "Said", icon: "cup", label: "Cup", text: "Said" };

function lessonWith(practice: Partial<DrawnTry>) {
  const aCase = {
    after: "Said",
    name: "Said",
    press: "Pour",
    state: {},
    text: "Said",
    title: "Said",
  };

  return drawnLessonSchema.parse({
    cases: [
      { ...aCase, id: "a" },
      { ...aCase, id: "b" },
    ],
    ideas: [idea, idea, idea],
    map: { names: [{ case: "a", word: "Said" }], what: "Said" },
    opening: { picture: [icon, icon], text: "Said" },
    practice: [
      {
        ask: "Fill both to 2",
        start: {},
        works: { line: "Said", when: { total: 2 }, word: "Two" },
        ...practice,
      },
    ],
    title: "Said",
    uses: { rows: [icon, icon], text: "Said", title: "Said" },
  });
}

function toScreens(drawing: RecordedDrawing, lesson: DrawnLesson) {
  return toDrawnScreens({
    drawing,
    drawingId: "drawing",
    lesson,
    looks: [],
    packed: {
      book: { colors: [], height: 1, pictures: [], places: [], shapes: [], width: 1 },
      icons: [],
      placeOf: new Map(Object.keys(drawing.places).map((key, index) => [key, index])),
      problems: [],
    },
    parts: {},
  });
}

async function playTry(practice: Partial<DrawnTry>) {
  const drawing = await recordDrawing(CUPS);
  const states = Object.values(drawing.places).map(({ state }) => state);
  const screens = toScreens(drawing, lessonWith(practice));

  const drawn = screens.flatMap((screen) =>
    screen.kind === "explanation" && screen.content.drawn?.kind === "try"
      ? [screen.content.drawn]
      : [],
  );

  const cupsAt = (places: readonly number[] = []) =>
    places.map((place) => `${states[place]?.left} ${states[place]?.right}`).toSorted();

  return {
    misses: drawn[0]?.misses.map(({ places, word }) => [word, cupsAt(places)]),
    works: cupsAt(drawn[0]?.works.places),
  };
}

const TOO_MUCH = { line: "Said", when: { total: [3, 4] }, word: "Too much" };

describe(toDrawnScreens, () => {
  it("answers each place of a try once, with the first miss that fits it", async () => {
    const leftFull = { line: "Said", when: { left: 2 }, word: "Left is full" };

    await expect(playTry({ misses: [TOO_MUCH, leftFull] })).resolves.toStrictEqual({
      misses: [["Too much", ["1 2", "2 1", "2 2"]]],
      works: ["0 2", "1 1", "2 0"],
    });

    await expect(playTry({ misses: [leftFull, TOO_MUCH] })).resolves.toStrictEqual({
      misses: [
        ["Left is full", ["2 1", "2 2"]],
        ["Too much", ["1 2"]],
      ],
      works: ["0 2", "1 1", "2 0"],
    });
  });

  it("leaves room for the learner's own example on what it's for, and nowhere else", async () => {
    const screens = toScreens(await recordDrawing(CUPS), {
      ...lessonWith({}),
      opening: { picture: [icon, icon], text: "A cup holds what you pour." },
    });

    const slots = screens.flatMap(({ content }, index) =>
      "exampleLineSlot" in content ? [[index, content.exampleLineSlot]] : [],
    );

    expect(slots).toStrictEqual([[1, { idea: "A cup holds what you pour." }]]);
    expect(safeParseStepContent("explanation", screens[1]?.content).success).toBe(true);
  });

  it("asks a written question that takes the answer itself, and says why with its verdict", async () => {
    const question = {
      accepted: ["3 mols"],
      answer: "3 mol",
      ask: "How much is left?",
      text: "4 rounds use 4 of 7 mol.",
      why: "7 − 4 = 3.",
    };

    const drawing = await recordDrawing(CUPS);
    const asked = toScreens(drawing, { ...lessonWith({}), written: [question] }).at(-1);

    expect(asked?.kind).toBe("typedAnswer");

    expect(safeParseStepContent("typedAnswer", asked?.content).data).toMatchObject({
      acceptedAnswers: ["3 mol", "3 mols"],
      reason: question.why,
      sampleAnswer: "3 mol",
    });
  });

  it("leaves out the places a try's allowed moves don't reach", async () => {
    await expect(playTry({ misses: [TOO_MUCH], only: ["right"] })).resolves.toStrictEqual({
      misses: [],
      works: ["0 2"],
    });
  });
});
