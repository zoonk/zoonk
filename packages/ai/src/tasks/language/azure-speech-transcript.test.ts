import { afterEach, describe, expect, it, vi } from "vitest";
import { getAzureSpeechLocale } from "./_utils/azure-speech-locales";
import { transcribeWithAzureSpeech } from "./azure-speech-transcript";

const audio = new Uint8Array([1, 2, 3]);

/** Outside tests, with Azure set up and paid AI on, so the call reaches the stubbed network. */
function setUpAzure() {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("VITEST", "false");
  vi.stubEnv("E2E_TESTING", "false");
  vi.stubEnv("ZOONK_NO_AI_SPEND", "0");
  // As deployed, so neither this machine's real spend nor its limit has a say.
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("AZURE_SPEECH_KEY", "azure-test-key");
  vi.stubEnv("AZURE_SPEECH_REGION", "westeurope");
}

describe(getAzureSpeechLocale, () => {
  it.each([
    ["en", "en-US"],
    ["pt", "pt-BR"],
    ["pt-PT", "pt-PT"],
    ["es", "es-MX"],
    ["arz", "ar-EG"],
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

    const network = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({
        combinedPhrases: [{ text: "Bill hunt put down his book." }],
        durationMilliseconds: 3600,
        phrases: [
          {
            words: [
              { durationMilliseconds: 400, offsetMilliseconds: 0, text: "Bill" },
              { durationMilliseconds: 300, offsetMilliseconds: 420, text: "hunt" },
            ],
          },
        ],
      }),
    );

    vi.stubGlobal("fetch", network);

    const result = await transcribeWithAzureSpeech({
      audio,
      language: "en",
      mediaType: "audio/webm",
    });

    expect(result?.data.text).toBe("Bill hunt put down his book.");

    expect(result?.data.words).toStrictEqual([
      { endMs: 400, startMs: 0, text: "Bill" },
      { endMs: 720, startMs: 420, text: "hunt" },
    ]);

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

  it.each([
    undefined,
    { durationMilliseconds: 100, text: "two" },
    { durationMilliseconds: 0, offsetMilliseconds: 300, text: "two" },
    { durationMilliseconds: 200, offsetMilliseconds: -1, text: "two" },
    { durationMilliseconds: 200, offsetMilliseconds: 199, text: "two" },
    { durationMilliseconds: 200, offsetMilliseconds: 401, text: "two" },
  ])("keeps grading without unreliable word times %j", async (second) => {
    setUpAzure();

    vi.stubGlobal("fetch", async () =>
      Response.json({
        combinedPhrases: [{ text: "One two." }],
        durationMilliseconds: 600,
        phrases: second
          ? [{ words: [{ durationMilliseconds: 200, offsetMilliseconds: 0, text: "One" }, second] }]
          : undefined,
      }),
    );

    const result = await transcribeWithAzureSpeech({
      audio,
      language: "en",
      mediaType: "audio/mp4",
    });

    expect(result?.data).toStrictEqual({ text: "One two.", words: [] });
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
