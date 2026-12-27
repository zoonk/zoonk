import { generateText } from "ai";
import { describe, expect, it, vi } from "vitest";
import { createGenerateTextResult } from "../_test-utils/generate-text-result";
import { rewriteLessonLine } from "./rewrite-lesson-line";
import type * as Ai from "ai";

vi.mock("./rewrite-lesson-line.prompt.md", () => ({ default: "Write the line again." }));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof Ai>();
  return { ...actual, generateText: vi.fn() };
});

describe(rewriteLessonLine, () => {
  it.each([
    ["— Oi, tudo bem?", "Oi, tudo bem?"],
    ["Espera —", "Espera"],
    ["Oi.\n— Tudo bem?", "Oi.\nTudo bem?"],
    ["“— Oi, tudo bem?”", "Oi, tudo bem?"],
    ["Pare — agora", "Pare, agora"],
  ])("reads %j without stray commas", async (text, expected) => {
    vi.mocked(generateText).mockResolvedValueOnce(createGenerateTextResult({ fits: true, text }));

    const { data } = await rewriteLessonLine({
      language: "pt",
      lesson: "Atendimento",
      line: "Olá.",
      request: "Mais informal",
      role: "text",
      screen: "Olá.",
    });

    expect(data).toStrictEqual({ fits: true, text: expected });
  });
});
