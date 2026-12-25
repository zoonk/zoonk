import { beforeEach, describe, expect, it, vi } from "vitest";
import { type captureAiGeneration } from "../../provenance/ai-generation-sink";
import { createWavAudio } from "./_test-utils/wav-fixture";
import { type generateSpeechWithProvider } from "./speech-provider";
import { voiceListeningPart } from "./voice-listening-script";

const { captureAiGenerationMock, generateSpeechWithProviderMock } = vi.hoisted(() => ({
  captureAiGenerationMock: vi.fn<typeof captureAiGeneration>(),
  generateSpeechWithProviderMock: vi.fn<typeof generateSpeechWithProvider>(),
}));

vi.mock("server-only", () => ({}));

vi.mock("./speech-provider", () => ({
  generateSpeechWithProvider: generateSpeechWithProviderMock,
}));

vi.mock("../../provenance/ai-generation-sink", () => ({
  captureAiGeneration: captureAiGenerationMock,
  captureUnansweredCall: vi.fn(),
}));

const FLASH = "google/gemini-3.8-flash-tts";
const FLASH_LITE = "google/gemini-3.8-flash-lite-tts";

const PART = {
  accent: "Australian English",
  text: "I'd like to book the small hall.",
  turn: 0,
  voice: "Puck",
} as const;

function speaks(seconds: number) {
  return {
    audio: createWavAudio({ amplitude: 1000, durationSeconds: seconds }),
    providerMetadata: {},
  };
}

describe(voiceListeningPart, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    generateSpeechWithProviderMock.mockReset().mockResolvedValue(speaks(2));
  });

  it("voices a line in its speaker's voice and accent, at the tier asked for", async () => {
    await voiceListeningPart({ attempt: 1, language: "en", part: PART, serviceTier: "flex" });

    expect(generateSpeechWithProviderMock.mock.calls.map(([input]) => input)).toStrictEqual([
      {
        instructions: expect.stringContaining("unmistakable Australian English accent"),
        language: "en",
        model: FLASH_LITE,
        serviceTier: "flex",
        text: PART.text,
        voice: "Puck",
      },
    ]);
  });

  it("refuses a silent recording, which was still paid for, so the next attempt uses Flash", async () => {
    generateSpeechWithProviderMock.mockResolvedValueOnce({
      audio: createWavAudio({ amplitude: 0, durationSeconds: 2 }),
      providerMetadata: {},
    });

    await expect(voiceListeningPart({ attempt: 1, language: "en", part: PART })).rejects.toThrow(
      "silent",
    );

    await voiceListeningPart({ attempt: 2, language: "en", part: PART });

    expect(
      captureAiGenerationMock.mock.calls.map(([generation]) => generation.provenance.model),
    ).toStrictEqual([FLASH_LITE, FLASH]);
  });

  it("voices a language Flash Lite doesn't speak on Flash from the first attempt", async () => {
    await voiceListeningPart({ attempt: 1, language: "sv", part: PART });

    expect(generateSpeechWithProviderMock).toHaveBeenCalledOnce();
    expect(generateSpeechWithProviderMock.mock.lastCall?.[0].model).toBe(FLASH);
  });

  it("uses one speech call per durable attempt and preserves the original WAV on recovery", async () => {
    const response = speaks(1);

    generateSpeechWithProviderMock
      .mockRejectedValueOnce(new Error("Unavailable"))
      .mockResolvedValueOnce(response);

    await expect(voiceListeningPart({ attempt: 1, language: "en", part: PART })).rejects.toThrow(
      "Unavailable",
    );

    expect(generateSpeechWithProviderMock).toHaveBeenCalledOnce();

    const recovered = await voiceListeningPart({ attempt: 2, language: "en", part: PART });

    expect(recovered.audio).toBe(response.audio);
    expect(recovered.provenance).toMatchObject({ model: FLASH, requestedModel: FLASH_LITE });

    expect(
      generateSpeechWithProviderMock.mock.calls.map(([input]) => [input.model, input.voice]),
    ).toStrictEqual([
      [FLASH_LITE, PART.voice],
      [FLASH, PART.voice],
    ]);
  });
});
