import { readFileSync } from "node:fs";
import { generateText } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createGenerateTextResult } from "../_test-utils/generate-text-result";
import { generateImageScene } from "./image-scene";
import type * as Ai from "ai";

vi.mock("server-only", () => ({}));

vi.mock("./image-scene.prompt.md", () => ({
  default: readFileSync(new URL("image-scene.prompt.md", import.meta.url), "utf8"),
}));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof Ai>();
  return { ...actual, generateText: vi.fn() };
});

const scene = {
  focalObject: "a small house with a sign in front",
  layout: "single",
  motion: null,
  relation: null,
  supportingObjects: [],
};

async function sentFields(): Promise<string[]> {
  const call = vi.mocked(generateText).mock.calls.at(-1)?.[0];
  const output = call?.output as { responseFormat: PromiseLike<{ schema?: unknown }> } | undefined;
  const format = await output?.responseFormat;
  const schema = format?.schema as { properties?: Record<string, unknown> } | undefined;

  return Object.keys(schema?.properties ?? {});
}

describe(generateImageScene, () => {
  beforeEach(() => {
    vi.mocked(generateText).mockReset();
  });

  it("asks a picture that can't carry text for no labels and returns it without any", async () => {
    vi.mocked(generateText).mockResolvedValue(createGenerateTextResult(scene));

    const { data, systemPrompt, userPrompt } = await generateImageScene({
      language: "pt",
      request: "Uma casa para alugar",
      textAllowed: false,
    });

    await expect(sentFields()).resolves.not.toContain("labels");
    expect(systemPrompt).not.toContain("`labels`");
    expect(userPrompt).not.toContain("LANGUAGE");
    expect(data.labels).toStrictEqual([]);
  });

  it("asks a picture that can carry text for its labels, in the lesson's language", async () => {
    vi.mocked(generateText).mockResolvedValue(
      createGenerateTextResult({ ...scene, labels: [{ target: "on the sign", text: "aluga-se" }] }),
    );

    const { data, systemPrompt, userPrompt } = await generateImageScene({
      language: "pt",
      request: "Uma casa para alugar",
      textAllowed: true,
    });

    await expect(sentFields()).resolves.toContain("labels");
    expect(systemPrompt).toContain("`labels`");
    expect(userPrompt).toContain("LANGUAGE: Portuguese");
    expect(data.labels).toStrictEqual([{ target: "on the sign", text: "aluga-se" }]);
  });
});
