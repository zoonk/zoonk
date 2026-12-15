import { detectMediaType } from "@ai-sdk/provider-utils";
import { BLOCKED_TEST_CALL } from "@zoonk/utils/blocked-test-call";
import { transcribe } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { computeCallCostUsd } from "../../pricing/call-cost";
import { transcribeSpeech } from "./transcribe-speech";
import type * as Ai from "ai";

vi.mock("server-only", () => ({}));

// Transcription models are paid external services; the real `transcribe` only runs in the test that checks gateway calls stay blocked.
vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof Ai>();

  return { ...actual, transcribe: vi.fn() };
});

const AUDIO = new Uint8Array([1, 2, 3]);

/** Three Opus packets. WebM rounds their 6.5 ms encoder delay to a -7 ms first timestamp. */
const TONE = Uint8Array.from(
  Buffer.from(
    "GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQRChYECGFOAZwH/////////EU2bdKtNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIG7TbuMU6uEElTDZ1OsggEt7AEAAAAAAABoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmlSrXsYMPQkBNgIRMYXZmV0GETGF2ZhZUrmvtrgEAAAAAAABk14EBc8WIAAAAAAAAAAGcgQAitZyDdW5kiIEAhoZBX09QVVNWqoNjLqBWu4QExLQAg4ECI+ODhAExLQDhkZ+BAbWIQOdwAAAAAABiZIEQY6KTT3B1c0hlYWQBATgBgLsAAAAAABJUw2etc3OqY8CLY8WIAAAAAAAAAAFnyJlFo4dFTkNPREVSRIeMTGF2YyBsaWJvcHVzH0O2dUCc54EAo7aBAACASIIut2xWt/QAAeXNngFGUIWXtzyTyRdZwxGaQd8AnvLXOrYji9/f7ABDXS1wlpp/VmSjqYEAFYBIpIhXrJiFA1wmCZMxJ/E6Sew3zKC9w+kbkzg5GqXIpP7pdWvgoLShqYEAKQBInKwPUf2xwoj44FOgVSWoJetzHyYQpeueta02WnnHUz1FftaOm4ERdaKDNWfg",
    "base64",
  ),
);

async function opusRecording(bytes: Uint8Array) {
  const { BufferSource, EncodedPacketSink, Input, OGG, WEBM } = await import("mediabunny");
  using input = new Input({ formats: [WEBM, OGG], source: new BufferSource(bytes) });
  const track = await input.getPrimaryAudioTrack();

  if (!track) {
    throw new Error("Missing recording");
  }

  const packets = await Array.fromAsync(new EncodedPacketSink(track).packets());
  const config = await track.getDecoderConfig();

  return { header: config?.description, packets: packets.map((packet) => packet.data) };
}

function heard(
  text: string,
  result: { durationInSeconds?: number; providerMetadata?: Record<string, unknown> } = {},
) {
  return { providerMetadata: {}, text, ...result } as Awaited<ReturnType<typeof transcribe>>;
}

function triedModels(): string[] {
  return vi
    .mocked(transcribe)
    .mock.calls.map(([{ model }]) =>
      typeof model === "string" ? model : `${model.provider}:${model.modelId}`,
    );
}

describe(transcribeSpeech, () => {
  beforeEach(() => {
    vi.mocked(transcribe).mockReset();
  });

  it("asks gpt-transcribe for verbatim words in the learner's language, away from providers that train on them", async () => {
    vi.mocked(transcribe).mockResolvedValueOnce(heard(" Eu quero mas café. "));

    const result = await transcribeSpeech({ audio: AUDIO, language: "pt-BR" });

    expect(result.data).toStrictEqual({ text: "Eu quero mas café." });
    expect(triedModels()).toStrictEqual(["gateway:openai/gpt-transcribe"]);

    expect(vi.mocked(transcribe).mock.calls[0]?.[0].providerOptions).toStrictEqual({
      azure: { locales: ["pt"], transcribeStyle: "verbatim" },
      gateway: { disallowPromptTraining: true },
      google: { languageCodes: ["pt"] },
      openai: { language: "pt", prompt: expect.stringContaining("Never correct them") },
    });

    expect(result.provenance).toMatchObject({
      model: "openai/gpt-transcribe",
      provider: "openai",
      requestedModel: "openai/gpt-transcribe",
    });
  });

  it("sends MAI the browser's complete Opus recording in Ogg with a verbatim locale hint", async () => {
    vi.mocked(transcribe).mockResolvedValueOnce(heard("O apartamento ainda estar disponível?"));
    const model = "microsoft/mai-transcribe-2.5";

    const result = await transcribeSpeech({ audio: TONE, language: "pt-BR", model });

    const request = vi.mocked(transcribe).mock.calls[0]?.[0];

    if (!(request?.audio instanceof Uint8Array)) {
      throw new TypeError("Expected audio bytes");
    }

    expect(detectMediaType({ data: request.audio })).toBe("audio/ogg");

    const [original, sent] = await Promise.all([opusRecording(TONE), opusRecording(request.audio)]);

    expect(sent).toStrictEqual(original);

    expect(request.providerOptions).toMatchObject({
      azure: { locales: ["pt"], transcribeStyle: "verbatim" },
      gateway: { disallowPromptTraining: true },
    });

    expect(result.data.text).toBe("O apartamento ainda estar disponível?");
    expect(result.provenance).toMatchObject({ model, requestedModel: model });
  });

  it("prices the audio by length and records the credential the gateway used", async () => {
    vi.mocked(transcribe).mockResolvedValueOnce(
      heard("How much is the hint?", {
        durationInSeconds: 60,
        providerMetadata: {
          gateway: {
            routing: {
              finalProvider: "openai",
              modelAttempts: [
                {
                  canonicalSlug: "openai/gpt-transcribe",
                  providerAttempts: [{ credentialType: "byok", success: true }],
                  success: true,
                },
              ],
            },
          },
        },
      }),
    );

    const { provenance } = await transcribeSpeech({ audio: AUDIO, language: "en" });

    expect(provenance).toMatchObject({
      costUsd: computeCallCostUsd({ model: "openai/gpt-transcribe", usage: { audioSeconds: 60 } }),
      credential: "byok",
      model: "openai/gpt-transcribe",
      provider: "openai",
      usage: { audioSeconds: 60 },
    });
  });

  it("costs what the gateway debited when its credentials paid, even without the audio's length", async () => {
    vi.mocked(transcribe).mockResolvedValueOnce(
      heard("Tengo un pero", {
        providerMetadata: {
          gateway: {
            gatewayCost: "0.02",
            routing: {
              modelAttempts: [
                {
                  canonicalSlug: "microsoft/mai-transcribe-2",
                  providerAttempts: [{ credentialType: "system", success: true }],
                  success: true,
                },
              ],
            },
          },
        },
      }),
    );

    const { provenance } = await transcribeSpeech({
      audio: AUDIO,
      language: "es",
      model: "microsoft/mai-transcribe-2",
    });

    expect(provenance.costUsd).toBe(0.02);
  });

  it("costs a Google transcription what the gateway priced it at, since it reports no length", async () => {
    vi.mocked(transcribe).mockResolvedValueOnce(
      heard("Is the apartment still available?", {
        providerMetadata: {
          gateway: {
            gatewayCost: "0",
            marketCost: "0.00014375",
            routing: {
              modelAttempts: [
                {
                  canonicalSlug: "google/gemini-transcribe-1",
                  providerAttempts: [{ credentialType: "byok", success: true }],
                  success: true,
                },
              ],
            },
          },
        },
      }),
    );

    const { provenance } = await transcribeSpeech({
      audio: AUDIO,
      language: "en",
      model: "google/gemini-transcribe-1",
    });

    expect(provenance).toMatchObject({ costUsd: 1.4375e-4, gatewayCostUsd: 1.4375e-4 });
  });

  it("never lets a gateway call leave the process during tests", async () => {
    const actual = await vi.importActual<typeof Ai>("ai");
    vi.mocked(transcribe).mockImplementationOnce(actual.transcribe);

    await expect(transcribeSpeech({ audio: AUDIO, language: "en" })).rejects.toThrow(
      BLOCKED_TEST_CALL,
    );
  });
});
