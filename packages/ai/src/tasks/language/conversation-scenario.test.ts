import { readFileSync } from "node:fs";
import { generateText } from "ai";
import { describe, expect, it, vi } from "vitest";
import { createGenerateTextResult } from "../_test-utils/generate-text-result";
import { generateConversationScenario } from "./conversation-scenario";
import type * as Ai from "ai";

vi.mock("server-only", () => ({}));

vi.mock("./conversation-scenario.prompt.md", () => ({
  default: readFileSync(new URL("conversation-scenario.prompt.md", import.meta.url), "utf8"),
}));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof Ai>();
  return { ...actual, generateText: vi.fn() };
});

describe(generateConversationScenario, () => {
  it("keeps the learner's chosen situation in their request and pairs the hints from one generation", async () => {
    const situation = "Book a train ticket";

    const hints = [
      { meaning: "A que horas sai?", phrase: "When does it leave?" },
      { meaning: "Quanto custa?", phrase: "How much is it?" },
    ];

    vi.mocked(generateText).mockResolvedValue(
      createGenerateTextResult({
        character: { name: "Alex", place: "Station", role: "Atendente" },
        characterBrief: "Sell the caller a train ticket.",
        hints,
        objectives: [{ description: "Pergunte o preço.", label: "Ask the price" }],
        openingLine: "How can I help?",
        situation: "Ligue para comprar uma passagem.",
        title: "Comprar uma passagem",
      }),
    );

    const { data, systemPrompt, userPrompt } = await generateConversationScenario({
      learnerLanguage: "pt",
      level: "A2",
      situation,
      targetLanguage: "en",
    });

    expect(generateText).toHaveBeenCalledOnce();
    expect(systemPrompt).not.toContain(situation);
    expect(userPrompt).toContain(situation);
    expect(userPrompt).not.toContain("UNIT_CAN_DO");
    expect(data.hintPairs).toStrictEqual(hints);
    expect(data.hints).toStrictEqual(["When does it leave?", "How much is it?"]);
  });
});
