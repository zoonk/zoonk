import { format } from "node:util";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { blockTestGatewayFetch } from "../../_utils/block-test-gateway-fetch";
import { type captureAiGeneration } from "../../provenance/ai-generation-sink";
import { type decodeSpeechWav, type encodeMp3 } from "./convert-wav-to-mp3";
import { generateLanguageAudio } from "./generate-language-audio";
import { planClipVoicing } from "./plan-clip-voicing";
import { type generateSpeechWithProvider } from "./speech-provider";

const {
  captureAiGenerationMock,
  checkClipEndingMock,
  checkWordPronunciationMock,
  decodeSpeechWavMock,
  encodeMp3Mock,
  generateSpeechWithProviderMock,
  logWarningMock,
  writeWordIpaMock,
} = vi.hoisted(() => ({
  captureAiGenerationMock: vi.fn<typeof captureAiGeneration>(),
  checkClipEndingMock: vi.fn(),
  checkWordPronunciationMock: vi.fn(),
  decodeSpeechWavMock: vi.fn<typeof decodeSpeechWav>(),
  encodeMp3Mock: vi.fn<typeof encodeMp3>(),
  generateSpeechWithProviderMock: vi.fn<typeof generateSpeechWithProvider>(),
  logWarningMock: vi.fn(),
  writeWordIpaMock: vi.fn(),
}));

vi.mock("server-only", () => ({}));

vi.mock("./generate-language-audio-alphabet-symbol.prompt.md", () => ({
  default: "This audio is for one card in an alphabet lesson.",
}));

vi.mock("./convert-wav-to-mp3", () => ({
  decodeSpeechWav: decodeSpeechWavMock,
  encodeMp3: encodeMp3Mock,
}));

vi.mock("./speech-provider", () => ({
  generateSpeechWithProvider: generateSpeechWithProviderMock,
}));

vi.mock("../language/word-ipa", () => ({ writeWordIpa: writeWordIpaMock }));

vi.mock("../language/check-word-pronunciation", () => ({
  checkWordPronunciation: checkWordPronunciationMock,
}));

vi.mock("./check-clip-ending", () => ({ checkClipEnding: checkClipEndingMock }));

vi.mock("@zoonk/utils/logger", () => ({ logWarning: logWarningMock }));

vi.mock("../../provenance/ai-generation-sink", () => ({
  captureAiGeneration: captureAiGenerationMock,
  captureUnansweredCall: vi.fn(),
}));

function logged() {
  return logWarningMock.mock.calls.map((args) => format(...args)).join("\n");
}

/** Like the AI SDK's errors, it keeps the model's answer on a property the log prints. */
function failedWithAnswer(text: string) {
  return Object.assign(new Error("No object generated."), { text });
}

function wordIpa(data: { englishIpa: string | null; ipa: string | null }) {
  return { data };
}

function endingHeard(added: "none" | "sound" | "speech") {
  return { data: { added, heard: added === "none" ? "vivo in" : "vivo in ca" } };
}

function heardAs(pronunciation: "english" | "native" | "unclear") {
  return { data: { heard: "naːmə", pronunciation, soundsNative: pronunciation === "native" } };
}

const FLASH = "google/gemini-3.8-flash-tts";
const FLASH_LITE = "google/gemini-3.8-flash-lite-tts";
const MAI_VOICE = "microsoft/mai-voice-2.1-flash";

/** A WAV header and 2.5 s of 24 kHz, 16-bit mono audio. */
const wavAudio = new Uint8Array(44 + 2.5 * 48_000);
const mp3Audio = new Uint8Array([4, 5, 6]);

const decodedWav = {
  channelCount: 1 as const,
  channelData: [new Float32Array(1)],
  sampleRate: 24_000,
  samplesDecoded: 1,
};

function silentFrom(model: string) {
  decodeSpeechWavMock.mockImplementationOnce(() => {
    throw new Error(`${model} returned silent audio`);
  });
}

function voiced() {
  return { audio: wavAudio, providerMetadata: {} };
}

function firstRequest() {
  const [input] = generateSpeechWithProviderMock.mock.calls[0] ?? [];

  if (!input) {
    throw new Error("No speech request was sent");
  }

  return input;
}

function captured() {
  return captureAiGenerationMock.mock.calls.map(([generation]) => generation);
}

function requestedModels() {
  return generateSpeechWithProviderMock.mock.calls.map(([input]) => input.model);
}

describe(generateLanguageAudio, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    generateSpeechWithProviderMock.mockResolvedValue(voiced());
    decodeSpeechWavMock.mockReturnValue(decodedWav);
    encodeMp3Mock.mockResolvedValue({ audio: mp3Audio, durationSeconds: 2.5 });
    writeWordIpaMock.mockResolvedValue(wordIpa({ englishIpa: null, ipa: "ˈpalavɾa" }));
    checkWordPronunciationMock.mockResolvedValue(heardAs("native"));
    checkClipEndingMock.mockResolvedValue(endingHeard("none"));
  });

  it("voices an open phrase again when its clip says more than the text", async () => {
    checkClipEndingMock
      .mockResolvedValueOnce(endingHeard("speech"))
      .mockResolvedValue(endingHeard("none"));

    const result = await generateLanguageAudio({ language: "it", text: "vivo in" });

    expect(result.data?.provenance.model).toBe(FLASH_LITE);
    expect(requestedModels()).toStrictEqual([FLASH, FLASH_LITE]);

    expect(checkClipEndingMock).toHaveBeenCalledWith({
      audio: mp3Audio,
      language: "it",
      mediaType: "audio/mpeg",
      text: "vivo in",
    });
  });

  it("keeps the first clip when every model adds to it, logging no text or what was heard", async () => {
    checkClipEndingMock.mockResolvedValue(endingHeard("sound"));

    const result = await generateLanguageAudio({ language: "it", text: "vivo in" });

    expect(result.error).toBeNull();
    expect(result.data?.provenance.model).toBe(FLASH);
    expect(requestedModels()).toStrictEqual([FLASH, FLASH_LITE, MAI_VOICE]);

    expect(logged()).toContain("sound");
    expect(logged()).not.toContain("vivo in");
  });

  it("keeps the first flagged clip that passed its other checks", async () => {
    silentFrom(FLASH);

    checkClipEndingMock.mockResolvedValue(endingHeard("speech"));

    const result = await generateLanguageAudio({ language: "it", text: "vivo in" });

    expect(result.data?.provenance.model).toBe(FLASH_LITE);
    expect(requestedModels()).toStrictEqual([FLASH, FLASH_LITE, MAI_VOICE]);
  });

  it("records every voicing it paid for once, keeping the kept one's provenance on the clip", async () => {
    silentFrom(FLASH);

    checkClipEndingMock
      .mockResolvedValueOnce(endingHeard("speech"))
      .mockResolvedValue(endingHeard("none"));

    const result = await generateLanguageAudio({ language: "it", text: "vivo in" });

    expect(captured()).toStrictEqual([
      expect.objectContaining({ provenance: expect.objectContaining({ model: FLASH }) }),
      expect.objectContaining({ provenance: expect.objectContaining({ model: FLASH_LITE }) }),
      expect.objectContaining({ provenance: expect.objectContaining({ model: MAI_VOICE }) }),
    ]);

    for (const generation of captured()) {
      expect(generation).toMatchObject({ task: "language-audio" });
      expect(generation.provenance.costUsd).toBeGreaterThan(0);
    }

    expect(result.data?.provenance).toBe(captured()[2]?.provenance);
  });

  it("versions a MAI-Voice clip by what MAI-Voice is sent, not the instructions it never gets", async () => {
    generateSpeechWithProviderMock.mockImplementation(async ({ model }) => {
      if (model !== MAI_VOICE) {
        throw new Error(`${model} unavailable`);
      }

      return voiced();
    });

    const sentence = await generateLanguageAudio({ language: "es", text: "Hola" });

    const card = await generateLanguageAudio({
      language: "es",
      text: "ñ",
      usage: "alphabetSymbol",
    });

    expect(sentence.data?.provenance.model).toBe(MAI_VOICE);
    expect(sentence.data?.provenance.promptVersion).toBe(card.data?.provenance.promptVersion);

    generateSpeechWithProviderMock.mockResolvedValue(voiced());

    const geminiSentence = await generateLanguageAudio({ language: "es", text: "Hola" });

    const geminiCard = await generateLanguageAudio({
      language: "es",
      text: "ñ",
      usage: "alphabetSymbol",
    });

    expect(geminiSentence.data?.provenance.promptVersion).not.toBe(
      geminiCard.data?.provenance.promptVersion,
    );

    expect(geminiSentence.data?.provenance.promptVersion).not.toBe(
      sentence.data?.provenance.promptVersion,
    );
  });

  it("leaves the ending check to its caller when a learner waits on the clip", async () => {
    const result = await generateLanguageAudio({
      checkEnding: false,
      language: "it",
      text: "vivo in",
    });

    expect(result.data?.provenance.model).toBe(FLASH);
    expect(checkClipEndingMock).not.toHaveBeenCalled();
  });

  it("keeps an open phrase's clip when the ending check can't run", async () => {
    checkClipEndingMock.mockRejectedValue(new Error("Gemini unavailable"));

    const result = await generateLanguageAudio({ language: "it", text: "vivo in" });

    expect(result.error).toBeNull();
    expect(requestedModels()).toStrictEqual([FLASH]);
  });

  it("gives a word English spells the same its IPA, on Gemini Flash only", async () => {
    writeWordIpaMock.mockResolvedValue(wordIpa({ englishIpa: "neɪm", ipa: "ˈnaːmə" }));
    generateSpeechWithProviderMock.mockRejectedValue(new Error("unavailable"));

    await generateLanguageAudio({ language: "de", text: "Name" });

    expect(writeWordIpaMock).toHaveBeenCalledExactlyOnceWith({ language: "de", word: "Name" });
    expect(firstRequest().instructions).toContain("/ˈnaːmə/");
    expect(requestedModels()).toStrictEqual([FLASH, FLASH, FLASH]);
  });

  it("voices a look-alike word again when it was read the English way", async () => {
    writeWordIpaMock.mockResolvedValue(wordIpa({ englishIpa: "neɪm", ipa: "ˈnaːmə" }));

    checkWordPronunciationMock
      .mockResolvedValueOnce(heardAs("english"))
      .mockResolvedValue(heardAs("native"));

    const result = await generateLanguageAudio({ language: "de", text: "Name" });

    expect(result.error).toBeNull();
    expect(requestedModels()).toStrictEqual([FLASH, FLASH]);
    // Two listens of each clip, and one listen hearing English was enough to voice it again.
    expect(checkWordPronunciationMock).toHaveBeenCalledTimes(4);

    expect(checkWordPronunciationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        audio: mp3Audio,
        englishIpa: "neɪm",
        ipa: "ˈnaːmə",
        language: "de",
        mediaType: "audio/mpeg",
        word: "Name",
      }),
    );
  });

  it("plays the clip the fewest listens heard the English way when every clip was vetoed", async () => {
    writeWordIpaMock.mockResolvedValue(wordIpa({ englishIpa: "neɪm", ipa: "ˈnaːmə" }));

    checkWordPronunciationMock
      .mockResolvedValueOnce(heardAs("english"))
      .mockResolvedValueOnce(heardAs("unclear"))
      .mockResolvedValueOnce(heardAs("native"))
      .mockResolvedValueOnce(heardAs("english"))
      .mockResolvedValue(heardAs("english"));

    const result = await generateLanguageAudio({ language: "de", text: "Name" });

    expect(result.error).toBeNull();
    expect(requestedModels()).toStrictEqual([FLASH, FLASH, FLASH]);
    expect(result.data?.provenance).toBe(captured()[1]?.provenance);
    expect(logged()).toContain("didn't read the word with its language's sounds");
    expect(logged()).not.toMatch(/Name|naːmə/u);
  });

  it("logs no word or what was heard when a look-alike word's checks fail", async () => {
    writeWordIpaMock.mockResolvedValue(wordIpa({ englishIpa: "neɪm", ipa: "ˈnaːmə" }));
    checkWordPronunciationMock.mockRejectedValue(failedWithAnswer('{"heard":"naːmə"}'));

    await generateLanguageAudio({ language: "de", text: "Name" });

    writeWordIpaMock.mockRejectedValue(failedWithAnswer('{"ipa":"ˈnaːmə"}'));

    await generateLanguageAudio({ language: "de", text: "Name" });

    expect(logWarningMock).toHaveBeenCalledWith(
      "Writing a word's IPA failed; voicing it without:",
      "Error",
    );

    expect(logged()).not.toMatch(/Name|naːmə/u);
  });

  it("keeps a look-alike word's clip when the check can't run", async () => {
    writeWordIpaMock.mockResolvedValue(wordIpa({ englishIpa: "neɪm", ipa: "ˈnaːmə" }));
    checkWordPronunciationMock.mockRejectedValue(new Error("Gemini unavailable"));

    const result = await generateLanguageAudio({ language: "de", text: "Name" });

    expect(result.error).toBeNull();
    expect(requestedModels()).toStrictEqual([FLASH]);
  });

  it("still fails a look-alike word when one listen heard English and the other couldn't run", async () => {
    writeWordIpaMock.mockResolvedValue(wordIpa({ englishIpa: "neɪm", ipa: "ˈnaːmə" }));

    checkWordPronunciationMock
      .mockRejectedValueOnce(new Error("Gemini unavailable"))
      .mockResolvedValueOnce(heardAs("english"))
      .mockResolvedValue(heardAs("native"));

    const result = await generateLanguageAudio({ language: "de", text: "Name" });

    expect(result.error).toBeNull();
    expect(requestedModels()).toStrictEqual([FLASH, FLASH]);
  });

  it("leaves a word of the language's own as it was", async () => {
    generateSpeechWithProviderMock.mockRejectedValue(new Error("unavailable"));

    await generateLanguageAudio({ language: "es", text: "mariposa" });

    expect(firstRequest().instructions).not.toMatch(/\/[^/\n]+\//u);
    expect(requestedModels()).toStrictEqual([FLASH, FLASH_LITE, MAI_VOICE]);
    expect(checkWordPronunciationMock).not.toHaveBeenCalled();
  });

  it("checks a Serbian word in Latin letters for an English reading, but never one in Cyrillic or digits", async () => {
    writeWordIpaMock.mockResolvedValue(wordIpa({ englishIpa: null, ipa: "ˈdʒem" }));
    generateSpeechWithProviderMock.mockRejectedValue(new Error("unavailable"));

    await generateLanguageAudio({ language: "sr", text: "džem" });
    await generateLanguageAudio({ language: "sr", text: "џем" });
    await generateLanguageAudio({ language: "ja", text: "12" });

    expect(writeWordIpaMock).toHaveBeenCalledExactlyOnceWith({ language: "sr", word: "džem" });
  });

  it.each([
    ["the same sounds", "fi", "än", { englishIpa: "æn", ipa: "ˈæn" }],
    ["all but one sound", "de", "Kino", { englishIpa: "ˈkiːnoʊ", ipa: "ˈkiːno" }],
  ])(
    "voices a look-alike word English says with %s like any other word",
    async (_, language, text, ipa) => {
      writeWordIpaMock.mockResolvedValue(wordIpa(ipa));

      const result = await generateLanguageAudio({ language, text });

      expect(result.error).toBeNull();
      expect(firstRequest().instructions).not.toMatch(/\/[^/\n]+\//u);
      expect(checkWordPronunciationMock).not.toHaveBeenCalled();
    },
  );

  it("still voices a word whose IPA couldn't be written", async () => {
    writeWordIpaMock.mockRejectedValue(new Error("IPA unavailable"));

    const result = await generateLanguageAudio({ language: "nl", text: "fruit" });

    expect(result.error).toBeNull();
    expect(firstRequest().instructions).not.toMatch(/\/[^/\n]+\//u);
  });

  it.each([
    ["a sentence", "es", "Hola, ¿qué tal?"],
    ["English", "en", "fruit"],
    ["a script English doesn't share", "ja", "電車"],
  ])("never looks up IPA for %s", async (_, language, text) => {
    await generateLanguageAudio({ language, text });

    expect(writeWordIpaMock).not.toHaveBeenCalled();
  });

  it("never looks up IPA for an alphabet card, which reads a letter's sound", async () => {
    await generateLanguageAudio({ language: "pl", text: "ł", usage: "alphabetSymbol" });

    expect(writeWordIpaMock).not.toHaveBeenCalled();
  });

  it("voices Italian with Gemini Flash, naming the language in every request", async () => {
    const result = await generateLanguageAudio({ language: "it", text: "Ciao, come stai?" });

    expect(result.error).toBeNull();

    expect(result.data).toStrictEqual({
      audio: mp3Audio,
      durationMs: 2500,
      format: "mp3",
      provenance: expect.objectContaining({
        costUsd: expect.any(Number),
        model: FLASH,
        promptVersion: expect.stringMatching(/^[a-f0-9]{12}$/u),
        requestedModel: FLASH,
        runId: expect.any(String),
        usage: { audioSeconds: 2.5, characters: 16, inputTokens: expect.any(Number) },
      }),
    });

    const call = firstRequest();

    expect(call).toStrictEqual({
      instructions: expect.stringContaining("The following text is Italiano."),
      language: "it",
      model: FLASH,
      text: "Ciao, come stai?",
      voice: "Kore",
    });
  });

  it("falls back to Flash Lite, then MAI-Voice for a language MAI-Voice speaks", async () => {
    generateSpeechWithProviderMock
      .mockRejectedValueOnce(new Error("Flash unavailable"))
      .mockRejectedValueOnce(new Error("Flash Lite unavailable"))
      .mockResolvedValueOnce(voiced());

    const result = await generateLanguageAudio({ language: "es", text: "Hola, ¿qué tal?" });

    expect(requestedModels()).toStrictEqual([FLASH, FLASH_LITE, MAI_VOICE]);

    expect(result.data?.provenance).toStrictEqual(
      expect.objectContaining({ model: MAI_VOICE, requestedModel: FLASH }),
    );
  });

  it("stops at a call the test kill switch blocked, since every model is behind it", async () => {
    const blocked = await blockTestGatewayFetch("https://ai-gateway.test").catch(
      (error: unknown) => error,
    );

    generateSpeechWithProviderMock.mockRejectedValue(blocked);

    const result = await generateLanguageAudio({ language: "es", text: "Hola, ¿qué tal?" });

    expect(result.error).toBe(blocked);
    expect(requestedModels()).toStrictEqual([FLASH]);
  });

  it("keeps a language MAI-Voice doesn't speak on Gemini", async () => {
    generateSpeechWithProviderMock.mockRejectedValue(new Error("Gemini unavailable"));

    const result = await generateLanguageAudio({ language: "am", text: "ሰላም ነው።" });

    expect(result.data).toBeNull();
    expect(result.error?.message).toContain(`${FLASH_LITE}: Gemini unavailable`);
    expect(requestedModels()).toStrictEqual([FLASH, FLASH_LITE]);
  });

  it("skips Flash Lite for a language it doesn't speak", async () => {
    generateSpeechWithProviderMock
      .mockRejectedValueOnce(new Error("Flash unavailable"))
      .mockResolvedValueOnce(voiced());

    await generateLanguageAudio({ language: "sv", text: "Var ligger tågstationen?" });

    expect(requestedModels()).toStrictEqual([FLASH, MAI_VOICE]);
  });

  it("tries the only model that speaks a language twice", async () => {
    generateSpeechWithProviderMock
      .mockRejectedValueOnce(new Error("Flash unavailable"))
      .mockResolvedValueOnce(voiced());

    const result = await generateLanguageAudio({ language: "ug", text: "ياخشىمۇسىز" });

    expect(result.error).toBeNull();
    expect(requestedModels()).toStrictEqual([FLASH, FLASH]);
  });

  it("falls back when a model's audio is silent", async () => {
    silentFrom(FLASH);

    const result = await generateLanguageAudio({ language: "fr", text: "Bonjour" });

    expect(result.data?.provenance.model).toBe(FLASH_LITE);
    expect(requestedModels()).toStrictEqual([FLASH, FLASH_LITE]);
  });

  it("gives an explicitly requested model a second attempt", async () => {
    silentFrom(MAI_VOICE);

    const result = await generateLanguageAudio({ language: "en", model: MAI_VOICE, text: "fruit" });

    expect(result.error).toBeNull();
    expect(requestedModels()).toStrictEqual([MAI_VOICE, MAI_VOICE]);
  });

  it("rejects oversized audio for a short text before decoding it", async () => {
    generateSpeechWithProviderMock.mockResolvedValue({
      audio: new Uint8Array(18 * 48_000 + 1025),
      providerMetadata: {},
    });

    const result = await generateLanguageAudio({ language: "en", model: FLASH, text: "fruit" });

    expect(result.data).toBeNull();
    expect(result.error?.message).toContain("returned oversized audio");
    expect(decodeSpeechWavMock).not.toHaveBeenCalled();
  });

  it.each([
    {
      charactersPerSecond: 3,
      language: "zh",
      sentence: "我们星期六下午两点在公园见面，然后一起去吃饭。",
    },
    {
      charactersPerSecond: 3,
      language: "ja",
      sentence: "土曜日の午後二時に公園で会って、一緒にご飯を食べましょう。",
    },
    {
      charactersPerSecond: 4,
      language: "ko",
      sentence: "토요일 오후 두 시에 공원에서 만나서 같이 밥을 먹어요. ",
    },
    {
      charactersPerSecond: 7,
      language: "he",
      sentence: "ניפגש בשבת בשתיים בצהריים בפארק ונאכל ביחד. ",
    },
    {
      charactersPerSecond: 7,
      language: "hi",
      sentence: "हम शनिवार को दोपहर दो बजे पार्क में मिलेंगे और साथ में खाना खाएंगे। ",
    },
  ])(
    "keeps a $language passage read slowly at a learner's pace",
    async ({ charactersPerSecond, language, sentence }) => {
      const passage = sentence.repeat(7);
      const seconds = Math.ceil(passage.length / charactersPerSecond);

      generateSpeechWithProviderMock.mockResolvedValue({
        audio: new Uint8Array(44 + seconds * 48_000),
        providerMetadata: {},
      });

      const result = await generateLanguageAudio({ language, text: passage });

      expect(result.error).toBeNull();
      expect(requestedModels()).toHaveLength(1);
    },
  );

  it("rejects a passage read after its instructions, naming each model's failure", async () => {
    const passage = "我们星期六下午两点在公园见面，然后一起去吃饭。".repeat(7);
    const instructionsSeconds = 50;
    const seconds = Math.ceil(passage.length / 4) + instructionsSeconds;

    generateSpeechWithProviderMock.mockResolvedValue({
      audio: new Uint8Array(44 + seconds * 48_000),
      providerMetadata: {},
    });

    const result = await generateLanguageAudio({ language: "zh", text: passage });

    expect(requestedModels()).toStrictEqual([FLASH, FLASH_LITE, MAI_VOICE]);

    for (const model of [FLASH, FLASH_LITE, MAI_VOICE]) {
      expect(result.error?.message).toContain(`${model} returned oversized audio`);
    }
  });

  it("names each model whose request failed when none voices the text", async () => {
    generateSpeechWithProviderMock.mockRejectedValue(new Error("unavailable"));

    const result = await generateLanguageAudio({ language: "zh", text: "你好" });

    expect(result.error?.message).toContain(
      `${FLASH}: unavailable; ${FLASH_LITE}: unavailable; ${MAI_VOICE}: unavailable`,
    );
  });

  it("names a provider's failure by its kind and status, never the text it quoted", async () => {
    generateSpeechWithProviderMock.mockRejectedValue(
      Object.assign(new Error("Invalid request: 你好"), {
        name: "AI_APICallError",
        requestBodyValues: { input: "你好" },
        statusCode: 400,
      }),
    );

    const result = await generateLanguageAudio({ language: "zh", text: "你好" });

    expect(result.error?.message).toContain(`${FLASH}: AI_APICallError (status 400)`);
    expect(result.error?.message).not.toContain("你好");
  });

  it("gives a digit a syllable's time in every script", async () => {
    await generateLanguageAudio({ language: "en", text: "1".repeat(60) });
    await generateLanguageAudio({ language: "hi", text: "१".repeat(60) });

    expect(decodeSpeechWavMock.mock.calls.map(([input]) => input.maxSeconds)).toStrictEqual([
      24, 24,
    ]);
  });

  it("lets a long passage play longer than a word", async () => {
    const passage = "Una frase lunga. ".repeat(25).trim();

    await generateLanguageAudio({ language: "it", text: passage });

    expect(decodeSpeechWavMock).toHaveBeenCalledExactlyOnceWith({
      audio: wavAudio,
      maxSeconds: Math.ceil(passage.length / 8),
      model: FLASH,
    });

    await generateLanguageAudio({ language: "it", text: "Ciao" });

    expect(decodeSpeechWavMock).toHaveBeenLastCalledWith({
      audio: wavAudio,
      maxSeconds: 18,
      model: FLASH,
    });
  });
});

describe(planClipVoicing, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    writeWordIpaMock.mockResolvedValue(wordIpa({ englishIpa: "neɪm", ipa: "ˈnaːmə" }));
  });

  it("voices a clip again with the models that haven't voiced it", async () => {
    const plan = await planClipVoicing({ language: "it", skipModels: [FLASH], text: "vivo in" });

    expect(plan).toStrictEqual({
      lookAlike: null,
      models: [FLASH_LITE, MAI_VOICE],
      owesEndingCheck: true,
    });
  });

  it("voices a clip again with the same model when no other speaks its words", async () => {
    const plan = await planClipVoicing({ language: "de", skipModels: [FLASH], text: "Name" });

    expect(plan).toStrictEqual({
      lookAlike: { englishIpa: "neɪm", ipa: "ˈnaːmə" },
      models: [FLASH, FLASH, FLASH],
      owesEndingCheck: true,
    });
  });

  it("owes no ending check for a sentence, or when a learner waits on the clip", async () => {
    const sentence = await planClipVoicing({ language: "it", text: "Vivo in Italia." });
    const waited = await planClipVoicing({ checkEnding: false, language: "it", text: "vivo in" });

    expect(sentence.owesEndingCheck).toBe(false);
    expect(waited.owesEndingCheck).toBe(false);
  });
});
