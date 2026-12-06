import { describe, expect, it, vi } from "vitest";
import { hasEvidence, hasProof, waitForProof } from "./scenarios/evidence.mts";
import { SCENARIOS } from "./scenarios/scenarios.mts";

function pageWith(visible: string[]): Parameters<typeof hasEvidence>[0] {
  return {
    locator: (selector: string) => ({
      filter: () => ({ count: async () => Number(visible.includes(selector)) }),
    }),
  };
}

describe("compound scenario evidence", () => {
  it("requires the pressed flag and the failure notice together", async () => {
    const parts = ['button[aria-pressed="true"]', '[role="status"]'];

    await expect(hasEvidence(pageWith(parts), parts)).resolves.toBe(true);
    await expect(hasEvidence(pageWith([parts[1] ?? ""]), parts)).resolves.toBe(false);
    await expect(hasEvidence(pageWith([parts[0] ?? ""]), parts)).resolves.toBe(false);
  });
});

describe("words that prove a scenario", () => {
  it("waits for both the expected screen and its text after a slow transition", async () => {
    const scenario = SCENARIOS.find(({ id }) => id === "placement-test.question");

    if (!scenario) {
      throw new Error("Expected the placement question scenario.");
    }

    const countEvidence = vi.fn().mockResolvedValueOnce(0).mockResolvedValue(1);
    const countProof = vi.fn().mockResolvedValueOnce(0).mockResolvedValue(1);

    const page = {
      getByText: () => ({ filter: () => ({ count: countProof }) }),
      locator: () => ({ filter: () => ({ count: countEvidence }) }),
    } as unknown as Parameters<typeof hasProof>[0]["page"];

    await waitForProof({ page, scenario, timeout: 3000, words: scenario.proof });

    expect(countEvidence).toHaveBeenCalledTimes(3);
    expect(countProof).toHaveBeenCalledTimes(2);
  });

  it("uses the completed-lessons title when the visible sidebar repeats it", async () => {
    const scenario = SCENARIOS.find(({ id }) => id === "completed-lessons");

    if (!scenario) {
      throw new Error("Expected the completed-lessons scenario.");
    }

    const { proof: words } = scenario;

    const getByText = vi.fn(() => ({ filter: () => ({ count: async () => 2 }) }));
    const getScopedText = vi.fn(() => ({ filter: () => ({ count: async () => 1 }) }));
    const locator = vi.fn(() => ({ getByText: getScopedText }));
    const page = { getByText, locator } as unknown as Parameters<typeof hasProof>[0]["page"];

    await expect(
      hasProof({ page, scenario: { ...scenario, proofWithin: undefined }, words }),
    ).rejects.toThrow("2 visible elements");

    expect(getByText).toHaveBeenCalledWith(words, { exact: true });

    await expect(hasProof({ page, scenario, words })).resolves.toBe(true);

    expect(locator).toHaveBeenCalledWith("main");
    expect(getScopedText).toHaveBeenCalledWith(words, { exact: true });
  });
});
