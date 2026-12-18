import { generateText } from "ai";
import { describe, expect, it, vi } from "vitest";
import { createGenerateTextResult } from "../_test-utils/generate-text-result";
import { compileLens } from "./compile-lens";
import type * as Ai from "ai";

vi.mock("server-only", () => ({}));
vi.mock("./compile-lens.prompt.md", () => ({ default: "Compile the lens." }));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof Ai>();
  return { ...actual, generateText: vi.fn() };
});

const SAYINGS = [
  { id: "a", text: "Let me try it first" },
  { id: "b", text: "For visuals, do mathematical visuals" },
  { id: "c", text: "Actually, explain first" },
];

describe(compileLens, () => {
  it("keeps catalog values and short worlds from real sentences, and the later sentence's order", async () => {
    vi.mocked(generateText).mockResolvedValue(
      createGenerateTextResult({
        entries: [
          { facet: "order", sentenceId: "s1", stance: null, value: "tryFirst" },
          { facet: "form", sentenceId: "s2", stance: "lead", value: "diagram" },
          { facet: "form", sentenceId: "s2", stance: "lead", value: "**explorable**" },
          { facet: "form", sentenceId: "s2", stance: "lead", value: "hologram" },
          { facet: "form", sentenceId: "s2", stance: null, value: "table" },
          { facet: "world", sentenceId: "s9", stance: null, value: "football" },
          { facet: "world", sentenceId: "s1", stance: null, value: "football" },
          { facet: "world", sentenceId: "s2", stance: null, value: "x".repeat(61) },
          { facet: "order", sentenceId: "s3", stance: null, value: "explainFirst" },
          { facet: "order", sentenceId: "s2", stance: null, value: "slowly" },
        ],
      }),
    );

    const result = await compileLens({ goal: "Algebra", language: "en", sayings: SAYINGS });

    expect(result.data.entries).toStrictEqual([
      { facet: "form", sayingId: "b", stance: "lead", value: "diagram" },
      { facet: "form", sayingId: "b", stance: "lead", value: "explorable" },
      { facet: "world", sayingId: "a", value: "football" },
      { facet: "order", sayingId: "c", value: "explainFirst" },
    ]);
  });
});
