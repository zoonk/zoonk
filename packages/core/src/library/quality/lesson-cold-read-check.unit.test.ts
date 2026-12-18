import { readCold } from "@zoonk/ai/tasks/quality/lesson-cold-read";
import { describe, expect, it, vi } from "vitest";
import { goldenSituations } from "../simulations/situation-fixtures";
import { checkColdReads, listColdReads, readLessonScreen } from "./lesson-cold-read-check";

vi.mock("@zoonk/ai/tasks/quality/lesson-cold-read", () => ({
  readCold: vi.fn(async () => ({
    data: {
      answer: null,
      decidedBy: null,
      enoughToAct: true,
      firstMove: null,
      giveaway: null,
      missing: null,
      object: "",
      task: "",
    },
  })),
}));

const situation = goldenSituations.parcelamento;

describe(checkColdReads, () => {
  it("reads a situation's run, way back and twist with their case and moves, never its paths or outcomes", async () => {
    const screens = [
      { kind: "run" as const },
      { kind: "wayBack" as const },
      { kind: "twist" as const, twist: "twelve" },
    ].map((screen) => ({
      content: { screen, situation },
      kind: "simulation" as const,
      mathItem: null,
      ok: true as const,
    }));

    const reads = listColdReads({ language: "pt", screens });

    const { stats } = checkColdReads(
      await Promise.all(reads.map((read) => readLessonScreen(read))),
    );

    expect(stats.reads).toBe(3);

    const shown = vi.mocked(readCold).mock.calls.map(([params]) => params.screen.content);
    const text = JSON.stringify(shown);

    expect(shown).toMatchObject([
      { scored: false },
      { scored: false },
      { scored: true, twist: { prompt: expect.any(String) } },
    ]);

    expect(text).toContain(situation.beats[0]?.prompt);
    expect(text).not.toContain("tempting");
    expect(text).not.toContain(situation.outcomes[0]?.text);
  });

  it("sends a context sentence that settles the decision back to the context screen it's on", () => {
    const rule = "So a caption can claim only what the outlines show.";

    const context = {
      content: { text: `Outlines A and B are hollow tubes. ${rule}` },
      kind: "explanation",
    };

    const reads = [
      {
        data: {
          answer: null,
          decidedBy: rule,
          enoughToAct: true,
          firstMove: null,
          giveaway: null,
          missing: null,
          object: "Two outlines",
          task: "Caption them",
        },
        index: 2,
        key: null,
        opensSituation: true,
        order: "tryFirst" as const,
        positions: [0, 1],
        readSoFar: [{ content: { text: "A lab." }, kind: "explanation" }, context],
      },
    ];

    const { problems } = checkColdReads(reads);

    expect(problems).toStrictEqual([
      { problem: expect.stringContaining(rule), screen: 1, source: "review" },
    ]);

    const wayBack = checkColdReads(reads.map((read) => ({ ...read, opensSituation: false })));

    expect(wayBack.problems).toStrictEqual([]);
  });
});
