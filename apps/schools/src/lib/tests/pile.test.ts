import { type SheetReading } from "@/camera/sheets.worker";
import { describe, expect, it } from "vitest";
import { type Look, addFrame, findRowsToCut, isUntouched, settleStill } from "./pile";

function reading(answers: (number | null | "?")[], over: Partial<SheetReading> = {}): SheetReading {
  return {
    nameStrip: null,
    outline: [],
    page: 1,
    rows: answers.map((answer, index) => ({
      answer: answer === "?" ? null : answer,
      bubbles: [],
      isDoubtful: answer === "?",
      number: index + 1,
      piece: `piece ${index + 1}`,
    })),
    sheet: 7,
    variant: "A",
    written: [],
    ...over,
  };
}

function hold(frames: readonly SheetReading[]) {
  return frames.reduce<{ look: Look | null; settled: ReturnType<typeof addFrame>["settled"] }>(
    (now, frame) => (now.settled ? now : addFrame(now.look, frame)),
    { look: null, settled: null },
  ).settled;
}

const choicesOf = (settled: ReturnType<typeof hold>) => [...(settled?.read.choices.values() ?? [])];

function untouched(seen: SheetReading) {
  const settled = settleStill(seen);
  return settled && isUntouched(settled);
}

describe("reading a pile of sheets", () => {
  it("never takes one frame's word, and takes two that agree", () => {
    expect(hold([reading([0, 1])])).toBeNull();

    const settled = hold([reading([0, "?"]), reading([0, 1]), reading([0, 1])]);

    expect(settled?.doubts).toStrictEqual([]);
    expect(choicesOf(settled)).toStrictEqual([0, 1]);
  });

  it("starts over with another student's sheet", () => {
    expect(hold([reading([0, 1]), reading([0, 1], { sheet: 8 })])).toBeNull();
  });

  it("asks a person about each row no frame was sure of, or that two frames read apart", () => {
    const settled = hold([
      reading([0, 1, "?"]),
      reading([0, 2, "?"]),
      reading([0, "?", "?"]),
      reading([0, "?", "?"]),
      reading([0, "?", "?"]),
    ]);

    expect(settled?.doubts.map(({ number }) => number)).toStrictEqual([2, 3]);
    expect(settled?.read.choices.get(1)).toBe(0);
  });

  it("always has the piece of paper to show for a row two clear frames read apart", () => {
    const said = [
      [0, 2, "?"],
      [0, 1, "?"],
      [0, 1, "?"],
      [0, 1, "?"],
      [0, 1, "?"],
    ] as const;

    // Only the rows a frame cuts out come with a piece, as the camera's worker sends them.
    const seen = said.map((answers) => reading([...answers]));

    const frames = seen.map(({ rows, ...frame }, at) => {
      const toCut = findRowsToCut({ before: seen.slice(0, at).map((one) => one.rows), rows });

      return {
        ...frame,
        rows: rows.map((row, index) => ({ ...row, piece: toCut.has(index) ? row.piece : "" })),
      };
    });

    expect(hold(frames)?.doubts).toMatchObject([
      { number: 2, piece: "piece 2" },
      { number: 3, piece: "piece 3" },
    ]);
  });

  it("goes by a scanner's one picture, and still asks about what isn't clear", () => {
    expect(settleStill(reading([0, null]))?.doubts).toStrictEqual([]);

    expect(settleStill(reading([0, "?"]))?.doubts).toStrictEqual([
      { bubbles: 0, number: 2, piece: "piece 2" },
    ]);
  });

  it("knows a sheet nobody touched from one with a single mark, a written word or a doubt", () => {
    expect(untouched(reading([null, null]))).toBe(true);
    expect(untouched(reading([null, 1]))).toBe(false);
    expect(untouched(reading([null, "?"]))).toBe(false);

    expect(
      untouched(reading([null], { written: [{ number: 2, picture: "data:image/webp" }] })),
    ).toBe(false);
  });
});
