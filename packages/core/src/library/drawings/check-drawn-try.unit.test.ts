import { type DrawnTry } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { describe, expect, it } from "vitest";
import { checkTry } from "./check-drawn-try";
import { createNotes } from "./drawn-lesson-notes";
import { recordDrawing } from "./program/record-drawing";

/** Two doors. Without `back`, whoever opens one can't choose again. */
function doorsProgram(back: string): string {
  return `tool({
    act: { label: "Look in", film: () => [{ ms: 100 }] },
    draw: ({ door }) => <p><b id="left">{door}</b><b id="right">{door}</b></p>,
    moves: ({ door }) => door === "none" ${back} ? [
      { id: "left", says: "Left", to: { door: "left" } },
      { id: "right", says: "Right", to: { door: "right" } },
    ] : [],
    result: ({ door }) => ({ door }),
    start: { door: "none" },
  });`;
}

async function brokenIn({ back = "", ...one }: Partial<DrawnTry> & { back?: string }) {
  const drawing = await recordDrawing(doorsProgram(back));
  const notes = createNotes({ language: "en" });

  const asked: DrawnTry = {
    ask: "Find the way out",
    misses: [],
    other: { line: "", word: "Not here" },
    start: {},
    text: "",
    works: { line: "", when: { door: "right" }, word: "Out" },
    ...one,
  };

  checkTry({ drawing, index: 0, one: asked, total: 2 }, notes);
  return notes.problems.broken;
}

describe(checkTry, () => {
  it("refuses a try where a wrong choice leaves no way to the right one", async () => {
    await expect(brokenIn({})).resolves.toStrictEqual([
      expect.stringContaining("whoever gets to {door:left} can't get to {door:right} anymore"),
    ]);

    await expect(brokenIn({ back: "|| true" })).resolves.toStrictEqual([]);
  });

  it("refuses a surprise that isn't set up, since there's only its button", async () => {
    await expect(brokenIn({ back: "|| true", surprise: true })).resolves.toStrictEqual([
      expect.stringContaining("`start` has to fit `works`"),
    ]);

    await expect(brokenIn({ start: { door: "right" }, surprise: true })).resolves.toStrictEqual([]);
  });
});
