import { type generateImage } from "ai";
import { describe, expect, it, vi } from "vitest";
import { generateMindMapImage } from "./mind-map-image";
import type * as Ai from "ai";

const draw = vi.hoisted(() => vi.fn<typeof generateImage>());

vi.mock("server-only", () => ({}));

vi.mock("ai", async (importOriginal) => ({
  ...(await importOriginal<typeof Ai>()),
  generateImage: draw,
}));

const image = {
  base64: "aW1hZ2U=",
  mediaType: "image/webp" as const,
  uint8Array: new Uint8Array([1, 2, 3]),
};

const drawn = {
  calls: [],
  image,
  images: [image],
  providerMetadata: {},
  responses: [],
  usage: { inputTokens: undefined, outputTokens: undefined, totalTokens: undefined },
  warnings: [],
};

const map = {
  language: "en",
  structure: {
    branches: [],
    centralIdea: "Cells are the smallest living things.",
    comparison: null,
    summary: "Every living thing is made of cells.",
    title: "Cells",
  },
};

describe(generateMindMapImage, () => {
  it("draws with Muse when Flare's call fails", async () => {
    draw.mockRejectedValueOnce(new Error("OpenAI is down")).mockResolvedValueOnce(drawn);

    const { data } = await generateMindMapImage(map);

    expect(data.image).toBe(image.uint8Array);

    expect(draw.mock.calls.map(([{ model }]) => model)).toStrictEqual([
      "openai/gpt-image-2.5-flare",
      "meta/muse-image-2.0",
    ]);
  });
});
