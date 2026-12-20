import { generateText } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createGenerateTextResult } from "../_test-utils/generate-text-result";
import { understandGoal } from "./understand-goal";
import type * as Ai from "ai";

vi.mock("server-only", () => ({}));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof Ai>();
  return { ...actual, generateText: vi.fn() };
});

/** Anthropic refuses a schema with more than 16 union fields. */
const MAX_UNIONS = 16;

type WrittenOutput = { responseFormat: PromiseLike<{ schema?: unknown }> };

function listNodes(node: unknown): Record<string, unknown>[] {
  if (!node || typeof node !== "object") {
    return [];
  }

  const children = Object.values(node).flatMap((child) => listNodes(child));
  return Array.isArray(node) ? children : [node as Record<string, unknown>, ...children];
}

async function countSentUnions(material: Parameters<typeof understandGoal>[0]["material"]) {
  vi.mocked(generateText).mockResolvedValue(
    createGenerateTextResult({
      choices: [],
      goals: [],
      instrument: "",
      question: "",
      route: "unclear",
    }),
  );

  await understandGoal({ goal: "Learn statistics", language: "en", material, today: "2026-12-10" });

  const [call] = vi.mocked(generateText).mock.calls.map(([options]) => options);
  const format = await (call?.output as WrittenOutput | undefined)?.responseFormat;
  const nodes = listNodes(format?.schema);

  return nodes.filter((node) => node.anyOf || Array.isArray(node.type)).length;
}

describe(understandGoal, () => {
  beforeEach(() => {
    vi.mocked(generateText).mockReset();
  });

  it("sends a schema Claude's larger models accept, with or without material", async () => {
    await expect(countSentUnions(null)).resolves.toBeLessThanOrEqual(MAX_UNIONS);

    vi.mocked(generateText).mockReset();

    await expect(
      countSentUnions({ intent: "exam", overview: "Chapter 3: classical conditioning" }),
    ).resolves.toBeLessThanOrEqual(MAX_UNIONS);
  });
});
