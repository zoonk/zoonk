import { changesLine } from "@zoonk/ai/tasks/grading/changes-line";
import { assessPronunciation } from "@zoonk/ai/tasks/language/assess-pronunciation";
import { transcribeWithAzureSpeech } from "@zoonk/ai/tasks/language/azure-speech-transcript";
import { romanizeSpeech } from "@zoonk/ai/tasks/language/romanize-speech";
import {
  NO_SPEECH_CHECK_MODEL,
  transcribeSpeech,
} from "@zoonk/ai/tasks/language/transcribe-speech";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { expectJudgedWith } from "../../../_test-utils/pronunciation-judge";
import { hearSpokenSentence } from "./hear-spoken-sentence";

vi.mock("@zoonk/ai/tasks/grading/changes-line");
vi.mock("@zoonk/ai/tasks/language/assess-pronunciation");
vi.mock("@zoonk/ai/tasks/language/transcribe-speech");
vi.mock("@zoonk/ai/tasks/language/azure-speech-transcript");
vi.mock("@zoonk/ai/tasks/language/romanize-speech");

const recording = {
  audio: { bytes: new Uint8Array(), mediaType: "audio/webm" },
  userId: "speaker",
};

/** The second transcriber answers `second`; the default one answers `first`. */
function transcribers({ first, second }: { first: string | Error; second?: string | Error }) {
  vi.mocked(transcribeSpeech).mockImplementation(async ({ model }) => {
    const text = model === NO_SPEECH_CHECK_MODEL ? second : first;

    if (text === undefined) {
      throw new Error(`No transcript for ${model}`);
    }

    if (text instanceof Error) {
      throw text;
    }

    return { data: { text } } as Awaited<ReturnType<typeof transcribeSpeech>>;
  });
}

function transcribe(text: string) {
  transcribers({ first: text, second: text });
}

function readsAloudAs(sound: string) {
  vi.mocked(romanizeSpeech).mockResolvedValue({ data: { sound } } as Awaited<
    ReturnType<typeof romanizeSpeech>
  >);
}

function recognizerHears(text: string | Error) {
  if (text instanceof Error) {
    vi.mocked(transcribeWithAzureSpeech).mockRejectedValue(text);
    return;
  }

  vi.mocked(transcribeWithAzureSpeech).mockResolvedValue({ data: { text } } as Awaited<
    ReturnType<typeof transcribeWithAzureSpeech>
  >);
}

function verdict(text: string, correct: boolean) {
  vi.mocked(assessPronunciation).mockResolvedValue({
    data: {
      transcript: text,
      words: [{ heard: null, issue: null, status: correct ? "correct" : "different", text }],
    },
  } as Awaited<ReturnType<typeof assessPronunciation>>);
}

/** The recording has "Bene, grazie.", and maybe "Arrivederci." after it. */
function hearsLast(status: "correct" | "missed") {
  vi.mocked(assessPronunciation).mockResolvedValue({
    data: {
      transcript: "Bene, grazie.",
      words: ["Bene,", "grazie.", "Arrivederci."].map((text, index) => ({
        heard: null,
        issue: null,
        status: index === 2 ? status : "correct",
        text,
      })),
    },
  } as Awaited<ReturnType<typeof assessPronunciation>>);
}

function fromMemory(saysIt: boolean | Error, otherLines: string[] = []) {
  return {
    otherLines,
    saysTheMeaning: vi.fn(async () => {
      if (saysIt instanceof Error) {
        throw saysIt;
      }

      return saysIt;
    }),
  };
}

describe(hearSpokenSentence, () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it.each([
    ["zh", "我叫林芳", "我叫林方", "Wǒ jiào Lín Fāng"],
    ["sr", "Људи пију чај.", "Ljudi piju čaj.", undefined],
    ["ja", "なつきです。", "ナツキです。", undefined],
  ])(
    "accepts the same recorded reading in %s and preserves the transcript",
    async (language, expected, heard, romanization) => {
      transcribe(heard);
      const result = await hearSpokenSentence({ ...recording, expected, language, romanization });

      expect(result.transcript).toBe(heard);
      expect(result.match).toMatchObject({ isCorrect: true, score: 1 });

      expect(
        result.match.words.every((word) => word.status === "correct" && word.heard === null),
      ).toBe(true);

      expect(assessPronunciation).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["es", "Hola.", "Ola.", undefined],
    ["zh", "我有三个哥哥", "我有3个哥哥", "Wǒ yǒu sān gè gēge"],
    ["zh", "航", "行", "háng"],
    ["zh", "我叫善平", "我叫单平", "Wǒ jiào Shàn Píng"],
  ])(
    "lets the recording decide a %s transcript that differs from the sentence",
    async (language, expected, heard, romanization) => {
      transcribe(heard);
      verdict(expected, true);
      const result = await hearSpokenSentence({ ...recording, expected, language, romanization });

      expectJudgedWith(
        expect.objectContaining({ expectedText: expected, transcriberHeard: heard }),
      );

      expect(result.match.isCorrect).toBe(true);
    },
  );

  it.each([["zh", "王明", "汪明", "Wáng Míng"]])(
    "trusts a transcript with other Mandarin tones (%s %s)",
    async (language, expected, heard, romanization) => {
      transcribe(heard);
      const result = await hearSpokenSentence({ ...recording, expected, language, romanization });

      expect(result.match.isCorrect).toBe(false);
      expect(assessPronunciation).not.toHaveBeenCalled();
    },
  );

  it("gives the learner a tiny word every transcriber dropped", async () => {
    transcribe("Tempo.");

    const result = await hearSpokenSentence({
      ...recording,
      expected: "Ho tempo.",
      language: "it",
    });

    expect(result.match.isCorrect).toBe(true);
    expect(assessPronunciation).not.toHaveBeenCalled();
  });

  it.each([true, false])(
    "grades the authored surname reading from the audio (%s)",
    async (correct) => {
      const expected = "我姓单";
      const romanization = "Wǒ xìng Shàn";
      transcribers({ first: expected });
      verdict(expected, correct);

      const result = await hearSpokenSentence({
        ...recording,
        expected,
        language: "zh",
        romanization,
      });

      expect(result.match.isCorrect).toBe(correct);

      expectJudgedWith(expect.objectContaining({ romanization }));
    },
  );

  it("does not award an ambiguous surname on spelling alone during an audio checker outage", async () => {
    vi.mocked(assessPronunciation).mockRejectedValue(new Error("audio unavailable"));
    transcribe("我姓單");

    await expect(
      hearSpokenSentence({
        ...recording,
        expected: "我姓单",
        language: "zh",
        romanization: "Wǒ xìng Shàn",
      }),
    ).rejects.toThrow("could hear the recording");

    expect(assessPronunciation).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["one listen", ["different", "correct"], true],
    ["both listens", ["different", "different"], false],
  ] as const)("marks a word wrong only when %s hear it wrong", async (_, firstWord, isCorrect) => {
    transcribe("Alla finestra.");

    for (const status of firstWord) {
      vi.mocked(assessPronunciation).mockResolvedValueOnce({
        data: {
          transcript: status === "correct" ? "Dalla finestra" : "Alla finestra",
          words: [
            { heard: status === "correct" ? null : "Alla", issue: null, status, text: "Dalla" },
            { heard: null, issue: null, status: "correct", text: "finestra." },
          ],
        },
      } as Awaited<ReturnType<typeof assessPronunciation>>);
    }

    const result = await hearSpokenSentence({
      ...recording,
      expected: "Dalla finestra.",
      language: "it",
    });

    expect(result.match).toMatchObject({ isCorrect, score: isCorrect ? 1 : 0.5 });
    expect(result.transcript).toBe("Alla finestra.");
  });

  it("grades with the listen that answered when the other fails", async () => {
    transcribe("Alla finestra.");
    verdict("Dalla finestra.", true);
    vi.mocked(assessPronunciation).mockRejectedValueOnce(new Error("judge timed out"));

    const result = await hearSpokenSentence({
      ...recording,
      expected: "Dalla finestra.",
      language: "it",
    });

    expect(result.match.isCorrect).toBe(true);
  });

  it("hears no speech when both transcribers hear no words, whatever the judge says", async () => {
    transcribers({ first: "", second: "" });
    verdict("obrigado", true);

    const result = await hearSpokenSentence({ ...recording, expected: "obrigado", language: "pt" });

    expect(result.transcript).toBe("");
    expect(result.match).toMatchObject({ isCorrect: false, normalizedHeard: "" });
  });

  it("lets the judge grade a short word only the no-speech check heard", async () => {
    transcribers({ first: "", second: "mam" });
    verdict("vin", true);

    const result = await hearSpokenSentence({ ...recording, expected: "vin", language: "fr" });

    expectJudgedWith(expect.not.objectContaining({ transcriberHeard: expect.anything() }));

    expect(result.match.isCorrect).toBe(true);
  });

  it.each([
    ["a stray word the other transcriber doesn't hear", { first: "Uno.", second: "" }],
    ["a stray word while the other is down", { first: "Uno.", second: new Error("unavailable") }],
    ["a sound too short for a sentence", { first: "", second: "啊。" }],
  ])("hears no speech in %s", async (_, heard) => {
    transcribers(heard);
    verdict("Abito a Milano.", true);

    const result = await hearSpokenSentence({
      ...recording,
      expected: "Abito a Milano.",
      language: "it",
    });

    expect(result.match).toMatchObject({ isCorrect: false, normalizedHeard: "" });
    expect(assessPronunciation).not.toHaveBeenCalled();
  });

  it("doesn't grade a recording nobody could listen to", async () => {
    transcribers({ first: new Error("unavailable"), second: new Error("unavailable") });

    await expect(
      hearSpokenSentence({ ...recording, expected: "Abito a Milano.", language: "it" }),
    ).rejects.toThrow("Nobody could listen");
  });

  it("grades a transcript with the sentence's words even when the no-speech check fails", async () => {
    transcribers({ first: "Abito a Milano.", second: new Error("unavailable") });

    const result = await hearSpokenSentence({
      ...recording,
      expected: "Abito a Milano.",
      language: "it",
    });

    expect(result.match.isCorrect).toBe(true);
    expect(assessPronunciation).not.toHaveBeenCalled();
  });

  it("takes a line whose every word one listener or another heard", async () => {
    transcribe("Alla finestra si vede la strada.");
    recognizerHears("Dalla finestra si vede la strata.");

    const result = await hearSpokenSentence({
      ...recording,
      expected: "Dalla finestra si vede la strada.",
      language: "it",
    });

    expect(result.match.isCorrect).toBe(true);
  });

  it("accepts a sentence Azure's recognizer heard whole without asking the judge", async () => {
    transcribe("Bill had put down his book.");
    recognizerHears("Bill hunt put down his book.");

    const result = await hearSpokenSentence({
      ...recording,
      expected: "Bill hunt put down his book",
      language: "en",
    });

    expect(result).toMatchObject({
      match: { isCorrect: true, score: 1 },
      transcript: "Bill hunt put down his book.",
    });

    expect(assessPronunciation).not.toHaveBeenCalled();
  });

  it("lets the judge grade a surname's reading even when Azure's recognizer spelled it right", async () => {
    const expected = "我姓单";
    transcribers({ first: expected });
    recognizerHears(expected);
    verdict(expected, false);

    const result = await hearSpokenSentence({
      ...recording,
      expected,
      language: "zh",
      romanization: "Wǒ xìng Shàn",
    });

    expect(result.match.isCorrect).toBe(false);
    expect(assessPronunciation).toHaveBeenCalledTimes(2);
  });

  it("grades without Azure's recognizer when it fails", async () => {
    transcribe("Alla finestra.");
    recognizerHears(new Error("Azure Speech answered 503"));
    verdict("Dalla finestra.", false);

    const result = await hearSpokenSentence({
      ...recording,
      expected: "Dalla finestra.",
      language: "it",
    });

    expect(result.match.isCorrect).toBe(false);
  });

  it.each([
    ["another sentence", "Добар дан. Како сте?", "Како се зовете?", "Kako se zovete?", 0],
    ["one word of three", "Где је апотека?", "Апотека.", "apoteka", 1 / 3],
  ])("tells at once a line forgotten: %s", async (_, expected, first, second, score) => {
    transcribers({ first, second });

    const result = await hearSpokenSentence({
      ...recording,
      expected,
      fromMemory: fromMemory(false),
      language: "sr",
    });

    expect(result.match).toMatchObject({ isCorrect: false, score });
    expect(result.match.words.every((word) => word.status !== "different")).toBe(true);
    expect(assessPronunciation).not.toHaveBeenCalled();
  });

  it.each([
    ["what they heard is close to the line", "it", "Sono stanca.", "Sono stanco."],
    ["it's written in numbers", "pt", "Vinte e cinco", "25"],
    ["nobody could tell how characters sound", "ja", "私はスズキです", "わたしは鈴木"],
  ])("lets the recording decide when %s", async (_, language, expected, heard) => {
    transcribe(heard);
    verdict(expected, true);

    await hearSpokenSentence({ ...recording, expected, fromMemory: fromMemory(false), language });

    expectJudgedWith(expect.objectContaining({ transcriberHeard: heard }));
  });

  it.each([
    ["one of two words", "it", "Un caffè, per favore.", "Un tè, per favore.", ["caffè,"]],
    ["its greeting", "it", "Buongiorno, Anna.", "Buonasera, Anna.", ["Buongiorno,"]],
    ["the end", "de", "Gut, danke. Und Ihnen?", "Gut, danke.", ["Und", "Ihnen?"]],
    ["one word in Mandarin", "zh", "我想要一杯咖啡。", "我想要一杯茶。", ["我想要一杯咖啡。"]],
  ])(
    "tells at once a line every transcriber heard the same way without %s",
    async (_, language, expected, heard, wrong) => {
      transcribe(heard);

      const result = await hearSpokenSentence({
        ...recording,
        expected,
        language,
        romanization: language === "zh" ? "Wǒ xiǎng yào yì bēi kāfēi" : undefined,
      });

      const flagged = result.match.words.filter((word) => word.status !== "correct");

      expect(flagged.map((word) => word.text)).toStrictEqual(wrong);
      expect(result.match.score).toBeGreaterThan(0);
      expect(assessPronunciation).not.toHaveBeenCalled();
    },
  );

  it("gives the learner the doubt when transcribers hear different things like the line", async () => {
    transcribers({ first: "Vigni, grazie.", second: "Benny, grazie." });

    const result = await hearSpokenSentence({
      ...recording,
      expected: "Bene, grazie.",
      language: "it",
    });

    expect(result.match.isCorrect).toBe(true);
    expect(assessPronunciation).not.toHaveBeenCalled();
  });

  it("asks the recording for words nobody wrote down beside one that was hard to make out", async () => {
    transcribers({ first: "Vigni, grazie.", second: "Benny, grazie." });
    recognizerHears("Behne, grazie.");
    const line = { ...recording, expected: "Bene, grazie. Arrivederci.", language: "it" };

    hearsLast("missed");
    const { match } = await hearSpokenSentence(line);

    expect(match.words.filter((word) => word.status !== "correct")).toStrictEqual([
      { heard: null, status: "missed", text: "Arrivederci." },
    ]);

    hearsLast("correct");

    await expect(hearSpokenSentence(line)).resolves.toMatchObject({ match: { isCorrect: true } });

    expect(assessPronunciation).toHaveBeenCalledWith(expect.objectContaining({ asksIfSaid: true }));
  });

  it("gives the learner the doubt when the judge doesn't answer in time", async () => {
    vi.useFakeTimers();
    transcribe("Sono stanco.");
    vi.mocked(assessPronunciation).mockReturnValue(new Promise(() => {}));

    const hearing = hearSpokenSentence({ ...recording, expected: "Sono stanca.", language: "it" });
    await vi.runAllTimersAsync();
    vi.useRealTimers();

    await expect(hearing).resolves.toMatchObject({ match: { isCorrect: true } });
  });

  const japanese = {
    ...recording,
    expected: "もういちど おねがいします",
    language: "ja",
    romanization: "mōichido onegaishimasu",
  };

  it("takes a Japanese line written in kanji, by its sound", async () => {
    transcribe("もう一度お願いします。");
    readsAloudAs("mōichido onegaishimasu");

    await expect(hearSpokenSentence(japanese)).resolves.toMatchObject({
      match: { isCorrect: true },
    });

    expect(assessPronunciation).not.toHaveBeenCalled();
  });

  it("tells which Japanese word was another, with how it sounds", async () => {
    transcribe("ゆっくりお願いします。");
    readsAloudAs("yukkuri onegaishimasu");

    await expect(hearSpokenSentence(japanese)).resolves.toMatchObject({
      match: {
        isCorrect: false,
        words: [
          { heard: "yukkuri", status: "different", text: "もういちど" },
          { heard: null, status: "correct", text: "おねがいします" },
        ],
      },
      transcriptRomanization: "yukkuri onegaishimasu",
    });

    expect(assessPronunciation).not.toHaveBeenCalled();
  });

  it("tells how a Japanese line with its words turned around sounds", async () => {
    transcribe("お願いします、もう一度。");
    readsAloudAs("onegaishimasu, mōichido");
    vi.mocked(changesLine).mockResolvedValue(true);

    await expect(hearSpokenSentence(japanese)).resolves.toMatchObject({
      match: { isCorrect: false },
      transcriptRomanization: "onegaishimasu, mōichido",
    });
  });

  it("writes how a missed line sounds from the line itself when it has every word", async () => {
    transcribe("Меня зовут Анна.");

    const result = await hearSpokenSentence({
      ...recording,
      expected: "Здравствуйте, меня зовут Анна.",
      language: "ru",
      romanization: "Zdravstvuyte, menya zovut Anna.",
    });

    expect(result.match.isCorrect).toBe(false);
    expect(result.transcriptRomanization).toBe("menya zovut Anna");
    expect(romanizeSpeech).not.toHaveBeenCalled();
  });

  it("takes another right line said from memory, and only then", async () => {
    transcribers({ first: "Хвала.", second: "Hvala." });
    verdict("Хвала вам", false);

    const line = { ...recording, expected: "Хвала вам", language: "sr" };

    await expect(
      hearSpokenSentence({ ...line, fromMemory: fromMemory(false, ["Хвала"]) }),
    ).resolves.toMatchObject({
      match: { isCorrect: true, words: [{ status: "correct" }, { status: "missed" }] },
    });

    await expect(hearSpokenSentence(line)).resolves.toMatchObject({ match: { isCorrect: false } });
  });

  it("takes other words with the line's meaning from memory, judged once for all who heard them", async () => {
    transcribers({ first: "Mi scusi, che ora è?", second: "Mi scusi, che ora è." });
    const memory = fromMemory(true);

    const result = await hearSpokenSentence({
      ...recording,
      expected: "Scusi, che ore sono?",
      fromMemory: memory,
      language: "it",
    });

    expect(result.match).toMatchObject({ isCorrect: true, score: 1 });
    expect(result.match.words.some((word) => word.status !== "correct")).toBe(true);
    expect(memory.saysTheMeaning).toHaveBeenCalledOnce();
    expect(assessPronunciation).not.toHaveBeenCalled();
  });

  it("gives the learner the doubt when nobody could judge other words from memory", async () => {
    transcribe("Mi scusi, che ora è?");

    await expect(
      hearSpokenSentence({
        ...recording,
        expected: "Scusi, che ore sono?",
        fromMemory: fromMemory(new Error("no answer")),
        language: "it",
      }),
    ).resolves.toMatchObject({ match: { isCorrect: true } });
  });

  it("never reads a line's meaning in letters its language isn't written in", async () => {
    const said = "はじめまして、私はアンナじゃないです。";
    transcribers({ first: said, second: "Hazi Memash Tegwatashiwa, Anna Jenni death." });
    readsAloudAs("hajimemashite, watashi-wa anna ja nai desu");
    vi.mocked(changesLine).mockResolvedValue(true);

    const result = await hearSpokenSentence({
      ...recording,
      expected: "はじめまして、 わたしは アンナです",
      fromMemory: { otherLines: [], saysTheMeaning: async (heard) => heard !== said },
      language: "ja",
      romanization: "hajimemashite, watashi-wa anna-desu",
    });

    expect(result).toMatchObject({ match: { isCorrect: false }, transcript: said });
  });

  it.each([
    ["it", "Ciao, Marco", "Marco, ciao.", undefined],
    ["ja", "たなかさん、 こんにちは", "こんにちは、田中さん。", "tanaka-san, konnichiwa"],
  ])(
    "takes a greeting and a name read in the other order as the line (%s)",
    async (language, expected, heard, romanization) => {
      transcribe(heard);
      readsAloudAs("konnichiwa, tanaka-san");

      const result = await hearSpokenSentence({ ...recording, expected, language, romanization });

      expect(result.match).toMatchObject({ isCorrect: true, score: 1 });
      expect(result.match.words.every((word) => word.status === "correct")).toBe(true);
      expect(assessPronunciation).not.toHaveBeenCalled();
    },
  );

  describe.each([
    ["in view", undefined],
    ["from memory", fromMemory(false)],
  ])("a line said turned around, %s", (_, memory) => {
    it.each([
      ["with a not", "it", "Voglio il caffè", "Non voglio il caffè.", "Non voglio il caffè."],
      ["without its not", "sr", "Не желим воду", "Желим воду.", "Želim vodu."],
      ["with another number", "it", "Vorrei due caffè", "Vorrei 3 caffè.", "Vorrei 3 caffè."],
      [
        "with its steps swapped",
        "it",
        "Gira a sinistra, gira a destra",
        "Gira a destra, gira a sinistra.",
        "Gira destra, gira sinistra.",
      ],
    ])(
      "is wrong %s, with nobody to judge the recording",
      async (__, language, expected, ...said) => {
        transcribers({ first: said[0] ?? "", second: said[1] });
        vi.mocked(changesLine).mockResolvedValue(true);
        vi.mocked(assessPronunciation).mockRejectedValue(new Error("audio unavailable"));

        const result = await hearSpokenSentence({
          ...recording,
          expected,
          fromMemory: memory,
          language,
        });

        expect(result.match.isCorrect).toBe(false);
        expect(result.match.score).toBeLessThan(1);
        expect(said).toContain(result.transcript);
      },
    );
  });

  it("marks only the number that came out as another", async () => {
    transcribe("Vorrei 3 caffè.");
    vi.mocked(changesLine).mockResolvedValue(true);

    const { match } = await hearSpokenSentence({
      ...recording,
      expected: "Vorrei due caffè",
      language: "it",
    });

    expect(match.words.map((word) => word.status)).toStrictEqual([
      "correct",
      "different",
      "correct",
    ]);
  });

  it.each([
    ["a filler and a please", "Ehm, vorrei due caffè, per favore."],
    ["a number nobody could judge", "Vorrei 2 caffè."],
  ])("takes the line with %s when every judge is down", async (_, heard) => {
    transcribe(heard);
    vi.mocked(changesLine).mockRejectedValue(new Error("unavailable"));
    vi.mocked(assessPronunciation).mockRejectedValue(new Error("audio unavailable"));

    await expect(
      hearSpokenSentence({ ...recording, expected: "Vorrei due caffè", language: "it" }),
    ).resolves.toMatchObject({ match: { isCorrect: true, score: 1 }, transcript: heard });
  });

  it("says which words of the line another right one with a number left out", async () => {
    transcribe("2 caffè per favore.");

    const { match } = await hearSpokenSentence({
      ...recording,
      expected: "Vorrei due caffè",
      fromMemory: fromMemory(true),
      language: "it",
    });

    expect(match).toMatchObject({
      isCorrect: true,
      words: [{ status: "missed" }, { status: "correct" }, { status: "correct" }],
    });
  });
});
