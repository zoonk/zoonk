import { generateText } from "ai";
import { describe, expect, it, vi } from "vitest";
import { createGenerateTextResult } from "../_test-utils/generate-text-result";
import { classifyWorkField } from "./work-field";
import type * as Ai from "ai";

vi.mock("server-only", () => ({}));
vi.mock("./work-field.prompt.md", () => ({ default: "Classify the field." }));
vi.mock("ai", async (original) => ({ ...(await original<typeof Ai>()), generateText: vi.fn() }));

describe(classifyWorkField, () => {
  it("requests flex for background field classification only when a tiered model can answer", async () => {
    vi.mocked(generateText).mockResolvedValue(createGenerateTextResult({ field: "nursing" }));

    const input = {
      goal: "Learn nursing",
      purpose: "work",
      role: "Nurse",
      targetRole: null,
      tasks: null,
    } as const;

    await classifyWorkField(input);
    await classifyWorkField({ ...input, model: "openai/gpt-6-luna", useFallback: false });
    await classifyWorkField({ ...input, model: "anthropic/claude-haiku-5.5", useFallback: false });

    const tiers = vi
      .mocked(generateText)
      .mock.calls.map(([call]) => call.providerOptions?.gateway?.serviceTier);

    expect(tiers).toStrictEqual(["flex", "flex", undefined]);
  });
});
