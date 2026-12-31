import { GatewayInternalServerError } from "@ai-sdk/gateway";
import { generateImage } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { rewriteImageInputForSafetyRetry } from "../images/image-prompt-safety-rewrite";
import { ImageRefusedError, drawPicture } from "./draw-picture";

vi.mock("ai", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  generateImage: vi.fn(),
}));

vi.mock("../images/image-prompt-safety-rewrite", () => ({
  rewriteImageInputForSafetyRetry: vi.fn(),
}));

const OPENAI = "Your request was rejected by the safety system.";

const META =
  "The response was filtered due to the prompt triggering our content management policy.";

const XAI = "imagine:content-moderated: Generated image rejected by content moderation.";
const DOWN = "Service unavailable";

/** As the gateway throws it: the last model's answer, with every model's in the response. */
function failedCall(...answers: string[]) {
  const modelAttempts = answers.map((error) => ({ providerAttempts: [{ error }] }));
  const providerMetadata = { gateway: { routing: { modelAttempts } } };

  return new GatewayInternalServerError({
    cause: { responseBody: JSON.stringify({ providerMetadata }) },
    message: answers.at(-1) ?? "",
    statusCode: 400,
  });
}

const picture = { image: "drawn" } as never;

function draw() {
  return drawPicture({
    buildPrompt: (input) => `Draw ${input}.`,
    input: "Pikachu",
    model: "openai/gpt-image-2.5-flare",
    quality: "low",
    size: "1024x1024",
    useFallback: true,
  });
}

function prompts() {
  return vi.mocked(generateImage).mock.calls.map(([call]) => call.prompt);
}

describe(drawPicture, () => {
  beforeEach(() => {
    vi.resetAllMocks();

    vi.mocked(rewriteImageInputForSafetyRetry).mockResolvedValue({
      data: { input: "a film reel" },
    } as never);
  });

  it("asks the other makers for the character itself when OpenAI refuses it", async () => {
    vi.mocked(generateImage)
      .mockRejectedValueOnce(failedCall(OPENAI))
      .mockResolvedValueOnce(picture);

    await expect(draw()).resolves.toBe(picture);
    expect(prompts()).toStrictEqual(["Draw Pikachu.", "Draw Pikachu."]);
  });

  it("draws something else only once every maker refused, and refuses when they refuse that too", async () => {
    vi.mocked(generateImage)
      .mockRejectedValueOnce(failedCall(OPENAI))
      .mockRejectedValueOnce(failedCall(META, XAI))
      .mockRejectedValueOnce(failedCall(OPENAI))
      .mockRejectedValueOnce(failedCall(META, XAI));

    await expect(draw()).rejects.toThrow(ImageRefusedError);

    expect(prompts()).toStrictEqual([
      "Draw Pikachu.",
      "Draw Pikachu.",
      "Draw a film reel.",
      "Draw a film reel.",
    ]);
  });

  it.each([
    [failedCall(DOWN), failedCall(META, XAI)],
    [failedCall(OPENAI), failedCall(DOWN, XAI)],
  ])("never takes an outage for a refusal, so the step asks again", async (first, second) => {
    vi.mocked(generateImage).mockRejectedValueOnce(first).mockRejectedValueOnce(second);

    await expect(draw()).rejects.toBe(second);
    expect(rewriteImageInputForSafetyRetry).not.toHaveBeenCalled();
  });
});
