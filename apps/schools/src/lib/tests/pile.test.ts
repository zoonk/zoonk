import { type SheetReading } from "@/camera/sheets.worker";
import { describe, expect, it } from "vitest";
import { type Look, addFrame, answerDoubt, isUntouched, settleStill } from "./pile";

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

  it("shows how dark each bubble of a doubtful row was in the clearest frame", () => {
    const frame = reading([0, "?"]);
    const [clear, doubtful] = frame.rows;

    const bubbles = [0, 0.8, 0.4].map((darkness) => ({ darkness, x: 0, y: 0 }));
    const rows = clear && doubtful ? [clear, { ...doubtful, bubbles }] : [];

    expect(settleStill({ ...frame, rows })?.doubts).toStrictEqual([
      { marks: [0, 0.8, 0.4], number: 2 },
    ]);
  });

  it("keeps two marks a person says are both meant apart from a row left blank", () => {
    const settled = settleStill(reading(["?", null]));
    const read = settled && answerDoubt({ answer: "both", number: 1, read: settled.read });

    expect(read?.choices.get(1)).toBeNull();
    expect([...(read?.both ?? [])]).toStrictEqual([1]);
    expect(read && isUntouched({ doubts: [], read })).toBe(false);
  });

  it("goes by a scanner's one picture, and still asks about what isn't clear", () => {
    expect(settleStill(reading([0, null]))?.doubts).toStrictEqual([]);

    expect(settleStill(reading([0, "?"]))?.doubts).toStrictEqual([{ marks: [], number: 2 }]);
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
