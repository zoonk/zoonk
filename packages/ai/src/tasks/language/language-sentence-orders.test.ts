import { generateText } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createGenerateTextResult } from "../_test-utils/generate-text-result";
import { generateLanguageSentenceOrders } from "./language-sentence-orders";
import type * as Ai from "ai";

vi.mock("server-only", () => ({}));

vi.mock("./language-sentence-orders.prompt.md", () => ({
  default:
    "Orders in {{TARGET_LANGUAGE}}.\n{{#bilingual}}\nTranslation orders in {{LEARNER_LANGUAGE}}.\n{{/bilingual}}\n{{#sameLanguage}}\nOne language.\n{{/sameLanguage}}\n",
}));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof Ai>();
  return { ...actual, generateText: vi.fn() };
});

const SENTENCES = [{ sentence: "Plants need water", translation: "Plants need water" }];

describe(generateLanguageSentenceOrders, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(generateText).mockResolvedValue(createGenerateTextResult({ sentences: [] }));
  });

  it("in the learner's own language, asks only for the sentence's orders", async () => {
    const sameLanguage = await generateLanguageSentenceOrders({
      learnerLanguage: "en",
      sentences: SENTENCES,
      targetLanguage: "en",
    });

    const bilingual = await generateLanguageSentenceOrders({
      learnerLanguage: "pt",
      sentences: [{ sentence: "Plants need water", translation: "Plantas precisam de água" }],
      targetLanguage: "en",
    });

    expect(sameLanguage.systemPrompt.match(/US English|Português Brasileiro/gu)).toStrictEqual([
      "US English",
    ]);

    expect(sameLanguage.userPrompt).not.toContain("translation");
    expect(sameLanguage.userPrompt).not.toContain("LEARNER_LANGUAGE");

    expect(bilingual.systemPrompt.match(/US English|Português Brasileiro/gu)).toStrictEqual([
      "US English",
      "Português Brasileiro",
    ]);

    expect(bilingual.userPrompt).toContain("translation: Plantas precisam de água");
  });
});
