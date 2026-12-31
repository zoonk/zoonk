import { describe, expect, it, vi } from "vitest";
import { runUnderPromptTrainingRule } from "../../data-protection";
import { matchLessonIcons } from "./icon-match";

vi.mock("./icon-match.prompt.md", () => ({ default: "Reuse or draw." }));

vi.mock("ai", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  generateText: vi.fn(() => Promise.reject(new Error("stopped before the call"))),
}));

vi.mock("../../data-protection", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  runUnderPromptTrainingRule: vi.fn(({ generate }: { generate: () => unknown }) => generate()),
}));

const need = { name: "rubber stamp", searchWords: [] };

describe(matchLessonIcons, () => {
  it("keeps the no-training filter for a shared lesson, since library icons may come from private lessons", async () => {
    await expect(
      matchLessonIcons({
        analytics: { contentScope: "shared" },
        needs: [
          { candidates: [{ id: "icon", name: need.name, tags: [] }], need, usedFor: "a screen" },
        ],
      }),
    ).rejects.toThrow("stopped before the call");

    expect(vi.mocked(runUnderPromptTrainingRule).mock.calls[0]?.[0].libraryInput).toBeUndefined();
  });
});
