import { BLOCKED_TEST_CALL } from "@zoonk/utils/blocked-test-call";
import { describe, expect, it, vi } from "vitest";
import { activityHint } from "./activity-hint";

vi.mock("server-only", () => ({}));

describe(activityHint, () => {
  it("reaches the gateway with the default reasoning and fallbacks", async () => {
    const starterCode = 'print("Hello!")';

    await expect(
      activityHint({
        commonMistakes: [],
        explanation: "The program prints the text inside the quotes.",
        language: "en",
        previousHint: null,
        prompt: "Change the greeting inside the quotes.",
        reference: {
          editableLines: [1],
          expectedOutput: "Good job!",
          input: [],
          kind: "code",
          language: "python",
          solution: 'print("Good job!")',
          starterCode,
        },
        taught: [],
        work: { code: starterCode, input: [], kind: "code", run: null },
      }),
    ).rejects.toThrow(BLOCKED_TEST_CALL);
  });
});
