import { format } from "node:util";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { blockTestGatewayFetch } from "../../_utils/block-test-gateway-fetch";
import { type captureAiGeneration } from "../../provenance/ai-generation-sink";
import { type convertWavToMp3 } from "./convert-wav-to-mp3";
import { generateLanguageAudio } from "./generate-language-audio";
import { type generateSpeechWithProvider } from "./speech-provider";

const {
  captureAiGenerationMock,
  checkClipEndingMock,
  checkWordPronunciationMock,
  convertWavToMp3Mock,
  generateSpeechWithProviderMock,
  logErrorMock,
  writeWordIpaMock,
} = vi.hoisted(() => ({
  captureAiGenerationMock: vi.fn<typeof captureAiGeneration>(),
  checkClipEndingMock: vi.fn(),
  checkWordPronunciationMock: vi.fn(),
  convertWavToMp3Mock: vi.fn<typeof convertWavToMp3>(),
  generateSpeechWithProviderMock: vi.fn<typeof generateSpeechWithProvider>(),
  logErrorMock: vi.fn(),
  writeWordIpaMock: vi.fn(),
}));

vi.mock("server-only", () => ({}));

vi.mock("./generate-language-audio-alphabet-symbol.prompt.md", () => ({
  default: "This audio is for one card in an alphabet lesson.",
}));

vi.mock("./convert-wav-to-mp3", () => ({ convertWavToMp3: convertWavToMp3Mock }));

vi.mock("./speech-provider", () => ({
  generateSpeechWithProvider: generateSpeechWithProviderMock,
}));

vi.mock("../language/word-ipa", () => ({ writeWordIpa: writeWordIpaMock }));

vi.mock("../language/check-word-pronunciation", () => ({
  checkWordPronunciation: checkWordPronunciationMock,
}));

vi.mock("./check-clip-ending", () => ({ checkClipEnding: checkClipEndingMock }));

vi.mock("@zoonk/utils/logger", () => ({ logError: logErrorMock }));

vi.mock("../../provenance/ai-generation-sink", () => ({
  captureAiGeneration: captureAiGenerationMock,
}));

function logged() {
  return logErrorMock.mock.calls.map((args) => format(...args)).join("\n");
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
    convertWavToMp3Mock.mockResolvedValue({ audio: mp3Audio, durationSeconds: 2.5 });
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
      abortSignal: expect.any(AbortSignal),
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
    convertWavToMp3Mock
      .mockRejectedValueOnce(new Error(`${FLASH} returned silent audio`))
      .mockResolvedValue({ audio: mp3Audio, durationSeconds: 1 });

    checkClipEndingMock.mockResolvedValue(endingHeard("speech"));

    const result = await generateLanguageAudio({ language: "it", text: "vivo in" });

    expect(result.data?.provenance.model).toBe(FLASH_LITE);
    expect(requestedModels()).toStrictEqual([FLASH, FLASH_LITE, MAI_VOICE]);
  });

  it("records every voicing it paid for once, keeping the kept one's provenance on the clip", async () => {
    convertWavToMp3Mock
      .mockRejectedValueOnce(new Error(`${FLASH} returned silent audio`))
      .mockResolvedValue({ audio: mp3Audio, durationSeconds: 2.5 });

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

  it("keeps the provenance of the first flagged clip when every model adds to it", async () => {
    checkClipEndingMock.mockResolvedValue(endingHeard("speech"));

    const result = await generateLanguageAudio({ language: "it", text: "vivo in" });

    expect(captured()).toHaveLength(3);
    expect(result.data?.provenance).toBe(captured()[0]?.provenance);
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

  it("keeps an open phrase's clip when the ending check can't run", async () => {
    checkClipEndingMock.mockRejectedValue(new Error("Gemini unavailable"));

    const result = await generateLanguageAudio({ language: "it", text: "vivo in" });

    expect(result.error).toBeNull();
    expect(requestedModels()).toStrictEqual([FLASH]);
  });

  it.each([
    ["a question", "es", "Hola, ¿qué tal?"],
    ["a sentence in a script with its own full stop", "hi", "यह मेरा घर है।"],
    ["a passage", "it", "Una frase lunga. Un'altra frase."],
  ])("never checks the ending of %s", async (_, language, text) => {
    await generateLanguageAudio({ language, text });

    expect(checkClipEndingMock).not.toHaveBeenCalled();
  });

  it("gives a word English spells the same its IPA, on Gemini Flash only", async () => {
    writeWordIpaMock.mockResolvedValue(wordIpa({ englishIpa: "neɪm", ipa: "ˈnaːmə" }));
    generateSpeechWithProviderMock.mockRejectedValue(new Error("unavailable"));

    await generateLanguageAudio({ language: "de", text: "Name" });

    expect(writeWordIpaMock).toHaveBeenCalledExactlyOnceWith({ language: "de", word: "Name" });
    expect(firstRequest().instructions).toContain("Pronounce it /ˈnaːmə/.");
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

  it("fails a look-alike word every model read the English way, to voice it again later", async () => {
    writeWordIpaMock.mockResolvedValue(wordIpa({ englishIpa: "neɪm", ipa: "ˈnaːmə" }));
    checkWordPronunciationMock.mockResolvedValue(heardAs("unclear"));

    const result = await generateLanguageAudio({ language: "de", text: "Name" });

    expect(result.data).toBeNull();
    expect(result.error?.message).toContain("didn't read the word with its language's sounds");
    expect(result.error?.message).not.toContain("Name");
    expect(logged()).not.toMatch(/Name|naːmə/u);
  });

  it("logs no word or what was heard when a look-alike word's checks fail", async () => {
    writeWordIpaMock.mockResolvedValue(wordIpa({ englishIpa: "neɪm", ipa: "ˈnaːmə" }));
    checkWordPronunciationMock.mockRejectedValue(failedWithAnswer('{"heard":"naːmə"}'));

    await generateLanguageAudio({ language: "de", text: "Name" });

    writeWordIpaMock.mockRejectedValue(failedWithAnswer('{"ipa":"ˈnaːmə"}'));

    await generateLanguageAudio({ language: "de", text: "Name" });

    expect(logErrorMock).toHaveBeenCalledWith(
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

    expect(firstRequest().instructions).not.toContain("Pronounce it");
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

  it("voices a look-alike word English says with the same sounds like any other word", async () => {
    writeWordIpaMock.mockResolvedValue(wordIpa({ englishIpa: "æn", ipa: "ˈæn" }));
    generateSpeechWithProviderMock.mockRejectedValue(new Error("unavailable"));

    await generateLanguageAudio({ language: "fi", text: "än" });

    expect(firstRequest().instructions).not.toContain("Pronounce it");
    expect(requestedModels()).toStrictEqual([FLASH, MAI_VOICE]);
    expect(checkWordPronunciationMock).not.toHaveBeenCalled();
  });

  it("still voices a word whose IPA couldn't be written", async () => {
    writeWordIpaMock.mockRejectedValue(new Error("IPA unavailable"));

    const result = await generateLanguageAudio({ language: "nl", text: "fruit" });

    expect(result.error).toBeNull();
    expect(firstRequest().instructions).not.toContain("Pronounce it");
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

    expect(call.instructions).toContain("pronounced according to Italiano phonology");
  });

  it("names English too, without the look-alike words reminder", async () => {
    await generateLanguageAudio({ language: "en", text: "fruit" });
    const call = firstRequest();

    expect(call.instructions).toContain("The following text is US English.");
    expect(call.instructions).not.toContain("phonology");
  });

  it("keeps the alphabet card's instructions between the reminder and the read-aloud line", async () => {
    await generateLanguageAudio({ language: "ja", text: "あ", usage: "alphabetSymbol" });
    const call = firstRequest();
    const { instructions } = call;

    expect(instructions.indexOf("phonology")).toBeLessThan(instructions.indexOf("alphabet lesson"));

    expect(instructions.indexOf("alphabet lesson")).toBeLessThan(
      instructions.indexOf("The following text is"),
    );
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
    expect(result.error?.message).toBe("Gemini unavailable");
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
    convertWavToMp3Mock
      .mockRejectedValueOnce(new Error(`${FLASH} returned silent audio`))
      .mockResolvedValueOnce({ audio: mp3Audio, durationSeconds: 1 });

    const result = await generateLanguageAudio({ language: "fr", text: "Bonjour" });

    expect(result.data?.provenance.model).toBe(FLASH_LITE);
    expect(requestedModels()).toStrictEqual([FLASH, FLASH_LITE]);
  });

  it("gives an explicitly requested model a second attempt", async () => {
    convertWavToMp3Mock
      .mockRejectedValueOnce(new Error(`${MAI_VOICE} returned silent audio`))
      .mockResolvedValueOnce({ audio: mp3Audio, durationSeconds: 1 });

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
    expect(convertWavToMp3Mock).not.toHaveBeenCalled();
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

    expect(result.error?.message).toContain("returned oversized audio");
    expect(requestedModels()).toStrictEqual([FLASH, FLASH_LITE, MAI_VOICE]);

    for (const model of [FLASH, FLASH_LITE, MAI_VOICE]) {
      expect(logged()).toContain(`${model} returned oversized audio`);
    }
  });

  it("names each model whose request failed when none voices the text", async () => {
    generateSpeechWithProviderMock.mockRejectedValue(new Error("unavailable"));

    await generateLanguageAudio({ language: "zh", text: "你好" });

    expect(logged()).toContain(
      `${FLASH}: unavailable; ${FLASH_LITE}: unavailable; ${MAI_VOICE}: unavailable`,
    );
  });

  it("gives a digit a syllable's time in every script", async () => {
    await generateLanguageAudio({ language: "en", text: "1".repeat(60) });
    await generateLanguageAudio({ language: "hi", text: "१".repeat(60) });

    expect(convertWavToMp3Mock.mock.calls.map(([input]) => input.maxSeconds)).toStrictEqual([
      24, 24,
    ]);
  });

  it("lets a long passage play longer than a word", async () => {
    const passage = "Una frase lunga. ".repeat(25).trim();

    await generateLanguageAudio({ language: "it", text: passage });

    expect(convertWavToMp3Mock).toHaveBeenCalledExactlyOnceWith({
      audio: wavAudio,
      maxSeconds: Math.ceil(passage.length / 8),
      model: FLASH,
    });

    await generateLanguageAudio({ language: "it", text: "Ciao" });

    expect(convertWavToMp3Mock).toHaveBeenLastCalledWith({
      audio: wavAudio,
      maxSeconds: 18,
      model: FLASH,
    });
  });
});
