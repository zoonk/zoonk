import { type DrawnTry, drawnLessonSchema } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { describe, expect, it } from "vitest";
import { recordDrawing } from "./program/record-drawing";
import { toDrawnScreens } from "./to-drawn-screens";

const ACT = 'act: { label: "Pour", film: () => [{ ms: 100 }] },';

/** Two cups, each empty, half or full. */
function cupsProgram(act: string): string {
  return `tool({
    ${act}
    draw: ({ left, right }) => <p>{left} {right}</p>,
    moves: ({ left, right }) => [
      { id: "left", stops: [0, 1, 2].map((n) => ({ says: String(n), to: { left: n, right } })) },
      { id: "right", stops: [0, 1, 2].map((n) => ({ says: String(n), to: { left, right: n } })) },
    ],
    result: ({ left, right }) => ({ total: left + right }),
    start: { left: 0, right: 0 },
  });`;
}

const icon = { does: "", icon: "cup", label: "Cup", name: "Cup" };
const idea = { about: "", icon: "cup", label: "Cup", text: "" };

function lessonWith(practice: Partial<DrawnTry>) {
  const aCase = { after: "", name: "", press: "Pour", state: {}, text: "", title: "" };

  return drawnLessonSchema.parse({
    cases: [
      { ...aCase, id: "a" },
      { ...aCase, id: "b" },
    ],
    ideas: [idea, idea, idea],
    map: { names: [{ case: "a", word: "" }], what: "" },
    opening: { picture: [icon, icon], text: "" },
    practice: [
      {
        ask: "Fill both to 2",
        start: {},
        works: { line: "", when: { total: 2 }, word: "Two" },
        ...practice,
      },
    ],
    title: "",
    uses: { rows: [icon, icon], text: "", title: "" },
  });
}

async function playTry({ act = ACT, ...practice }: Partial<DrawnTry> & { act?: string }) {
  const drawing = await recordDrawing(cupsProgram(act));
  const states = Object.values(drawing.places).map(({ state }) => state);

  const screens = toDrawnScreens({
    drawing,
    drawingId: "drawing",
    lesson: lessonWith(practice),
    packed: {
      book: { colors: [], height: 1, pictures: [], places: [], shapes: [], width: 1 },
      icons: [],
      placeOf: new Map(Object.keys(drawing.places).map((key, index) => [key, index])),
      problems: [],
    },
    parts: {},
  });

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

const TOO_MUCH = { line: "", when: { total: [3, 4] }, word: "Too much" };

describe(toDrawnScreens, () => {
  it("answers each place of a try once, with the first miss that fits it", async () => {
    const leftFull = { line: "", when: { left: 2 }, word: "Left is full" };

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

  it("leaves out the places a try's allowed moves don't reach", async () => {
    await expect(playTry({ misses: [TOO_MUCH], only: ["right"] })).resolves.toStrictEqual({
      misses: [],
      works: ["0 2"],
    });
  });

  it("ends a try without a button at the first place that works", async () => {
    const works = { line: "", when: { total: [1, 2] }, word: "Enough" };

    await expect(playTry({ act: "", misses: [TOO_MUCH], works })).resolves.toStrictEqual({
      misses: [],
      works: ["0 1", "0 2", "1 0", "2 0"],
    });
  });
});
