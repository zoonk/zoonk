import { readCold } from "@zoonk/ai/tasks/quality/lesson-cold-read";
import { describe, expect, it, vi } from "vitest";
import { goldenSituations } from "../simulations/situation-fixtures";
import { checkColdReads, listColdReads, readLessonScreen } from "./lesson-cold-read-check";

vi.mock("@zoonk/ai/tasks/quality/lesson-cold-read", () => ({
  readCold: vi.fn(async () => ({
    data: {
      answer: null,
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
});
