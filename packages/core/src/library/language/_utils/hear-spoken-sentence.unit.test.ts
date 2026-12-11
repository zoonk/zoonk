import { assessPronunciation } from "@zoonk/ai/tasks/language/assess-pronunciation";
import { transcribeWithAzureSpeech } from "@zoonk/ai/tasks/language/azure-speech-transcript";
import {
  NO_SPEECH_CHECK_MODEL,
  transcribeSpeech,
} from "@zoonk/ai/tasks/language/transcribe-speech";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { expectJudgedWith, judgeHears } from "../../../_test-utils/pronunciation-judge";
import { matchSpokenAnswer } from "../spoken-answer-match";
import { hearSpokenSentence } from "./hear-spoken-sentence";

vi.mock("@zoonk/ai/tasks/language/assess-pronunciation");
vi.mock("@zoonk/ai/tasks/language/transcribe-speech");
vi.mock("@zoonk/ai/tasks/language/azure-speech-transcript");

const recording = {
  audio: { bytes: new Uint8Array(), mediaType: "audio/webm" },
  userId: "speaker",
};

/** The no-speech check's model answers `second`; any other call answers `first`. */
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

/** The no-speech check hears speech here; its own text is never graded. */
function transcribe(text: string) {
  transcribers({ first: text, second: "mm" });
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
      expect(matchSpokenAnswer({ expected, heard, language }).isCorrect).toBe(false);
    },
  );

  it.each([
    ["es", "Hola.", "Ola.", undefined],
    ["sr", "инјекција", "injekcija", undefined],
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

  it.each([true, false])(
    "uses the recording when only the opening word is missing from the transcript (said: %s)",
    async (said) => {
      const expected = "Ho tempo.";
      const transcript = said ? expected : "Tempo.";
      transcribe("Tempo.");

      vi.mocked(assessPronunciation).mockResolvedValue({
        data: {
          transcript,
          words: [
            { heard: null, issue: null, status: said ? "correct" : "missed", text: "Ho" },
            { heard: null, issue: null, status: "correct", text: "tempo." },
          ],
        },
      } as Awaited<ReturnType<typeof assessPronunciation>>);

      const result = await hearSpokenSentence({ ...recording, expected, language: "it" });

      expectJudgedWith(
        expect.objectContaining({ audio: recording.audio.bytes, expectedText: expected }),
      );

      expect(result.transcript).toBe(transcript);
      expect(result.match.isCorrect).toBe(said);
    },
  );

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
    ).rejects.toThrow("audio unavailable");

    expect(assessPronunciation).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["one listen", ["different", "correct"], true, "Dalla finestra"],
    ["both listens", ["different", "different"], false, "Alla finestra"],
  ] as const)(
    "marks a word wrong only when %s hear it wrong",
    async (_, firstWord, isCorrect, transcript) => {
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
      expect(result.transcript).toBe(transcript);
    },
  );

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

  it.each([true, false])(
    "keeps the transcript of the listen that heard speech when both flag as much (silence first: %s)",
    async (silenceFirst) => {
      transcribe("Alla.");

      const listens = [
        { heard: null, status: "missed" as const, transcript: "" },
        { heard: "Alla", status: "different" as const, transcript: "Alla" },
      ];

      for (const { heard, status, transcript } of silenceFirst ? listens : listens.toReversed()) {
        vi.mocked(assessPronunciation).mockResolvedValueOnce({
          data: { transcript, words: [{ heard, issue: null, status, text: "Dalla" }] },
        } as Awaited<ReturnType<typeof assessPronunciation>>);
      }

      const result = await hearSpokenSentence({ ...recording, expected: "Dalla", language: "it" });

      expect(result.transcript).toBe("Alla");
      expect(result.match).toMatchObject({ isCorrect: false, normalizedHeard: "alla" });
    },
  );

  it.each(["thorough"] as const)(
    "hears no speech when both transcribers hear no words, whatever the judge says (%s)",
    async (check) => {
      transcribers({ first: "", second: "" });
      verdict("obrigado", true);

      const result = await hearSpokenSentence({
        ...recording,
        check,
        expected: "obrigado",
        language: "pt",
      });

      expect(result.transcript).toBe("");
      expect(result.match).toMatchObject({ isCorrect: false, normalizedHeard: "" });
    },
  );

  it.each(["thorough"] as const)(
    "lets the judge grade a short word only the no-speech check heard (%s)",
    async (check) => {
      transcribers({ first: "", second: "mam" });
      verdict("vin", true);

      const result = await hearSpokenSentence({
        ...recording,
        check,
        expected: "vin",
        language: "fr",
      });

      expectJudgedWith(expect.not.objectContaining({ transcriberHeard: expect.anything() }));

      expect(result.match.isCorrect).toBe(true);
    },
  );

  it.each(["thorough"] as const)(
    "hears no speech when the transcriber writes a stray word the no-speech check doesn't hear (%s)",
    async (check) => {
      transcribers({ first: "Uno.", second: "" });
      verdict("Abito a Milano.", true);

      const result = await hearSpokenSentence({
        ...recording,
        check,
        expected: "Abito a Milano.",
        language: "it",
      });

      expect(result.match).toMatchObject({ isCorrect: false, normalizedHeard: "" });
    },
  );

  it.each([
    ["fast", "", new Error("unavailable"), "vin"],
    ["thorough", new Error("unavailable"), new Error("unavailable"), "Abito a Milano."],
    ["fast", "Uno.", new Error("unavailable"), "Abito a Milano."],
  ] as const)(
    "doesn't grade a recording the no-speech check couldn't hear (%s, first %s)",
    async (check, first, second, expected) => {
      transcribers({ first, second });
      verdict(expected, true);

      await expect(
        hearSpokenSentence({ ...recording, check, expected, language: "it" }),
      ).rejects.toThrow("couldn't listen");
    },
  );

  it.each([
    ["fast", "Abito a Milano.", true],
    ["thorough", "Abito a Milano.", true],
    ["fast", "Abito a Milan.", false],
    ["thorough", "", false],
  ] as const)(
    "grades without waiting for a no-speech check it doesn't need (%s, heard %j)",
    async (check, heard, isCorrect) => {
      const noSpeechCheck = Promise.withResolvers<Awaited<ReturnType<typeof transcribeSpeech>>>();

      vi.mocked(transcribeSpeech).mockImplementation(async ({ model }) =>
        model === NO_SPEECH_CHECK_MODEL
          ? noSpeechCheck.promise
          : ({ data: { text: heard } } as Awaited<ReturnType<typeof transcribeSpeech>>),
      );

      judgeHears({
        transcript: heard,
        words: ["Abito", "a", "Milano."].map((text) => ({
          heard: null,
          issue: null,
          status: isCorrect || text !== "Milano." ? "correct" : "different",
          text,
        })),
      });

      const result = await hearSpokenSentence({
        ...recording,
        check,
        expected: "Abito a Milano.",
        language: "it",
      });

      noSpeechCheck.resolve({ data: { text: "" } } as Awaited<ReturnType<typeof transcribeSpeech>>);

      expect(result.match.isCorrect).toBe(isCorrect);
    },
  );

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

  it.each(["thorough"] as const)(
    "hears no speech in a sound too short for a sentence the transcriber heard nothing of (%s)",
    async (check) => {
      transcribers({ first: "", second: "啊。" });
      verdict("Abito a Milano.", true);

      const result = await hearSpokenSentence({
        ...recording,
        check,
        expected: "Abito a Milano.",
        language: "it",
      });

      expect(result.match).toMatchObject({ isCorrect: false, normalizedHeard: "" });
      expect(assessPronunciation).not.toHaveBeenCalled();
    },
  );

  it("clears a flagged word Azure's recognizer heard in its place and keeps one it heard otherwise", async () => {
    const expected = "Dalla finestra si vede la strada.";
    transcribe("Alla finestra si vede la strada.");
    recognizerHears("Dalla finestra si vede la strata.");

    judgeHears({
      transcript: "Alla finestra si vede la strata.",
      words: [
        { heard: "Alla", issue: null, status: "different", text: "Dalla" },
        { heard: null, issue: null, status: "correct", text: "finestra" },
        { heard: null, issue: null, status: "correct", text: "si" },
        { heard: null, issue: null, status: "correct", text: "vede" },
        { heard: null, issue: null, status: "correct", text: "la" },
        { heard: "strata", issue: "sound", status: "different", text: "strada." },
      ],
    });

    const result = await hearSpokenSentence({ ...recording, expected, language: "it" });

    expect(result.match.words.filter((word) => word.status !== "correct")).toStrictEqual([
      { heard: "strata", status: "different", text: "strada." },
    ]);

    expect(result.match).toMatchObject({ isCorrect: false, score: 5 / 6 });
  });

  it.each(["thorough"] as const)(
    "accepts a sentence Azure's recognizer heard whole without asking the judge (%s)",
    async (check) => {
      transcribe("Bill had put down his book.");
      recognizerHears("Bill hunt put down his book.");

      const result = await hearSpokenSentence({
        ...recording,
        check,
        expected: "Bill hunt put down his book",
        language: "en",
      });

      expect(result).toMatchObject({
        match: { isCorrect: true, score: 1 },
        transcript: "Bill hunt put down his book.",
      });

      expect(assessPronunciation).not.toHaveBeenCalled();
    },
  );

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
});
