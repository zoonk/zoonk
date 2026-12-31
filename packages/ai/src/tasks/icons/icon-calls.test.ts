import { GatewayInternalServerError } from "@ai-sdk/gateway";
import { generateImage } from "ai";
import { describe, expect, it, vi } from "vitest";
import { runUnderPromptTrainingRule } from "../../data-protection";
import { matchLessonIcons } from "./icon-match";
import { generateLessonIconImage } from "./lesson-icon-image";

vi.mock("./icon-match.prompt.md", () => ({ default: "Reuse or draw." }));
vi.mock("./lesson-icon-style.prompt.md", () => ({ default: "Draw {{SUBJECT}}." }));

vi.mock("ai", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  generateImage: vi.fn(() => Promise.reject(new Error("stopped before the call"))),
  generateText: vi.fn(() => Promise.reject(new Error("stopped before the call"))),
}));

vi.mock("../../data-protection", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  runUnderPromptTrainingRule: vi.fn(({ generate }: { generate: (rule: object) => unknown }) =>
    generate({ promptTraining: false }),
  ),
}));

const need = { name: "rubber stamp", searchWords: [] };
const shared = { contentScope: "shared" as const };

/** As the gateway throws it: the last model's answer, over what the ones before it said. */
function lastAnswer(message: string) {
  return new GatewayInternalServerError({
    cause: { responseBody: "Your request was rejected by the safety system." },
    message,
    statusCode: 400,
  });
}

describe("icon library calls", () => {
  it("keep the no-training filter for a shared lesson, since library icons may come from private lessons", async () => {
    await expect(
      matchLessonIcons({
        analytics: shared,
        needs: [
          { candidates: [{ id: "icon", name: need.name, tags: [] }], need, usedFor: "a screen" },
        ],
      }),
    ).rejects.toThrow("stopped before the call");

    await expect(generateLessonIconImage({ analytics: shared, need })).rejects.toThrow(
      "stopped before the call",
    );

    expect(
      vi.mocked(runUnderPromptTrainingRule).mock.calls.map(([input]) => input.libraryInput),
    ).toStrictEqual([undefined, undefined]);
  });

  it("takes the last model's refusal as final, but not its outage after another model refused", async () => {
    vi.mocked(generateImage)
      .mockRejectedValueOnce(lastAnswer("Output content violated safety policies."))
      .mockRejectedValueOnce(lastAnswer("Service unavailable"));

    await expect(generateLessonIconImage({ need })).resolves.toBeNull();
    await expect(generateLessonIconImage({ need })).rejects.toThrow("Service unavailable");
  });
});
