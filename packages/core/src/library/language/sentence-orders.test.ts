import { checkSentenceOrders } from "@zoonk/ai/tasks/language/check-sentence-orders";
import { describe, expect, it, vi } from "vitest";
import { checkOrderCandidates, toOrderCandidates } from "./sentence-orders";

const SENTENCE = {
  distractors: [],
  sentence: "Plants grow in many places",
  translation: "Plants grow in many places",
  translationDistractors: [],
};

type Reviewed = Awaited<ReturnType<typeof checkSentenceOrders>>["data"]["sentences"];

function mockReview(sentences: Reviewed) {
  vi.mocked(checkSentenceOrders).mockResolvedValue({
    data: { sentences },
    provenance: {} as never,
    systemPrompt: "",
    usage: {} as never,
    userPrompt: "",
  });
}

describe(checkOrderCandidates, () => {
  it("keeps the original candidate at each approved position without an echoed text", async () => {
    mockReview([{ sentenceKeep: [false, true], translationKeep: [true, false] }]);

    await expect(
      checkOrderCandidates({
        candidates: [
          {
            otherOrders: ['"In many places plants grow"', "Plants  in many places grow"],
            otherTranslationOrders: [
              '"Em muitos lugares plantas crescem"',
              "Plantas em muitos lugares crescem",
            ],
          },
        ],
        learnerLanguage: "pt",
        sentences: [{ ...SENTENCE, translation: "Plantas crescem em muitos lugares" }],
        targetLanguage: "en",
      }),
    ).resolves.toStrictEqual([
      {
        otherOrders: ["Plants in many places grow"],
        otherTranslationOrders: ["em muitos lugares Plantas crescem"],
      },
    ]);
  });

  it.each<[string, Reviewed, string]>([
    ["missing sentence", [], "one result per requested sentence"],
    [
      "missing sentence verdict",
      [{ sentenceKeep: [true], translationKeep: [true, false] }],
      "judge every candidate",
    ],
    [
      "missing translation verdict",
      [{ sentenceKeep: [true, false], translationKeep: [true] }],
      "judge every candidate",
    ],
  ])("rejects a %s", async (_name, verdicts, error) => {
    mockReview(verdicts);

    await expect(
      checkOrderCandidates({
        candidates: [
          {
            otherOrders: ["In many places plants grow", "Plants in many places grow"],
            otherTranslationOrders: [
              "Em muitos lugares plantas crescem",
              "Plantas em muitos lugares crescem",
            ],
          },
        ],
        learnerLanguage: "pt",
        sentences: [{ ...SENTENCE, translation: "Plantas crescem em muitos lugares" }],
        targetLanguage: "en",
      }),
    ).rejects.toThrow(error);
  });

  it("in the learner's own language, reviews the sentence's orders once and gives them to the translation", async () => {
    const candidates = toOrderCandidates({
      generated: { sentences: [{ otherOrders: ["In many places plants grow"] }] },
      languages: { learnerLanguage: "en", targetLanguage: "en" },
      sentences: [SENTENCE],
    });

    mockReview([{ sentenceKeep: [true] }]);

    await expect(
      checkOrderCandidates({
        candidates,
        learnerLanguage: "en",
        sentences: [SENTENCE],
        targetLanguage: "en",
      }),
    ).resolves.toStrictEqual([
      {
        otherOrders: ["in many places Plants grow"],
        otherTranslationOrders: ["in many places Plants grow"],
      },
    ]);

    expect(vi.mocked(checkSentenceOrders).mock.calls[0]?.[0].sentences).toStrictEqual([
      {
        sentence: SENTENCE.sentence,
        sentenceCandidates: ["In many places plants grow"],
        translation: SENTENCE.translation,
        translationCandidates: [],
      },
    ]);
  });

  it("keeps an approved translation built with a distractor tile or without a dropped pronoun", async () => {
    const sentence = {
      distractors: [],
      sentence: "Ho preso l'autobus",
      translation: "Eu peguei o ônibus",
      translationDistractors: ["tomei", "trem"],
    };

    const languages = { learnerLanguage: "pt", targetLanguage: "it" };

    const candidates = toOrderCandidates({
      generated: {
        sentences: [
          {
            otherOrders: [],
            otherTranslationOrders: ["Eu tomei o ônibus", "Peguei o ônibus", "Eu peguei o metrô"],
          },
        ],
      },
      languages,
      sentences: [sentence],
    });

    expect(candidates[0]?.otherTranslationOrders).toStrictEqual([
      "Eu tomei o ônibus",
      "Peguei o ônibus",
    ]);

    mockReview([{ sentenceKeep: [], translationKeep: [true, true] }]);

    await expect(
      checkOrderCandidates({ ...languages, candidates, sentences: [sentence] }),
    ).resolves.toStrictEqual([
      { otherOrders: [], otherTranslationOrders: ["Eu tomei o ônibus", "peguei o ônibus"] },
    ]);
  });
});
