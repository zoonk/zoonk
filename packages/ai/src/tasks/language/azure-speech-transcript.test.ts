import { afterEach, describe, expect, it, vi } from "vitest";
import { getAzureSpeechLocale } from "./_utils/azure-speech-locales";
import { transcribeWithAzureSpeech } from "./azure-speech-transcript";

vi.mock("server-only", () => ({}));

const audio = new Uint8Array([1, 2, 3]);

/** Outside tests, with Azure set up, so the call reaches the stubbed network. */
function setUpAzure() {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("VITEST", "false");
  vi.stubEnv("E2E_TESTING", "false");
  vi.stubEnv("AZURE_SPEECH_KEY", "azure-test-key");
  vi.stubEnv("AZURE_SPEECH_REGION", "westeurope");
}

describe(getAzureSpeechLocale, () => {
  it.each([
    ["en", "en-US"],
    ["en-GB", "en-GB"],
    ["pt", "pt-BR"],
    ["pt-PT", "pt-PT"],
    ["es", "es-MX"],
    ["es-ES", "es-ES"],
    ["fr-CA", "fr-CA"],
    ["zh", "zh-CN"],
    ["zh-TW", "zh-TW"],
    ["yue", "yue-CN"],
    ["arz", "ar-EG"],
    ["no", "nb-NO"],
    ["pbt", "ps-AF"],
    ["sw", "sw-KE"],
    ["mg", null],
  ])("hears %s as %s", (language, locale) => {
    expect(getAzureSpeechLocale(language)).toBe(locale);
  });
});

describe(transcribeWithAzureSpeech, () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("sends the recording alone, in the language's locale, and prices the audio it heard", async () => {
    setUpAzure();

    const network = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        Response.json({
          combinedPhrases: [{ text: "Bill hunt put down his book." }],
          durationMilliseconds: 3600,
        }),
      );

    vi.stubGlobal("fetch", network);

    const result = await transcribeWithAzureSpeech({
      audio,
      language: "en",
      mediaType: "audio/webm",
    });

    expect(result?.data.text).toBe("Bill hunt put down his book.");
    expect(result?.provenance).toMatchObject({ model: "azure/fast-transcription" });
    expect(result?.provenance.costUsd).toBeCloseTo(0.00036);

    const [url, init] = network.mock.calls[0] ?? [];

    expect(url).toMatch(/^https:\/\/westeurope\.api\.cognitive\.microsoft\.com\//u);
    expect(init?.headers).toStrictEqual({ "Ocp-Apim-Subscription-Key": "azure-test-key" });

    const form = init?.body;

    if (!(form instanceof FormData)) {
      throw new TypeError("Expected a form");
    }

    const definition = form.get("definition");

    expect(form.get("audio")).toBeInstanceOf(Blob);

    expect(typeof definition === "string" && JSON.parse(definition)).toStrictEqual({
      locales: ["en-US"],
      profanityFilterMode: "None",
    });
  });

  it("throws when Azure refuses the recording", async () => {
    setUpAzure();

    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(new Response("busy", { status: 429 })),
    );

    await expect(
      transcribeWithAzureSpeech({ audio, language: "en", mediaType: "audio/webm" }),
    ).rejects.toThrow("Azure Speech answered 429: busy");
  });

  it.each([
    ["without a key", { AZURE_SPEECH_KEY: "" }],
    ["while paid AI calls are off", { ZOONK_NO_AI_SPEND: "1" }],
    ["in tests", { NODE_ENV: "test" }],
  ])("stays offline %s", async (_, env) => {
    setUpAzure();

    for (const [name, value] of Object.entries(env)) {
      vi.stubEnv(name, value);
    }

    const network = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", network);

    await expect(
      transcribeWithAzureSpeech({ audio, language: "en", mediaType: "audio/webm" }),
    ).resolves.toBeNull();

    expect(network).not.toHaveBeenCalled();
  });

  it("skips a language Azure can't hear", async () => {
    setUpAzure();
    const network = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", network);

    await expect(
      transcribeWithAzureSpeech({ audio, language: "mg", mediaType: "audio/webm" }),
    ).resolves.toBeNull();

    expect(network).not.toHaveBeenCalled();
  });
});
