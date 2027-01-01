import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { describe, expect, it } from "vitest";
import { withOneSpelling } from "./one-spelling";

function lesson(overrides: Partial<LanguageLessonContent>): LanguageLessonContent {
  return {
    conversation: null,
    description: "Ask for a drink.",
    names: null,
    patternTable: null,
    practice: [],
    sentences: [],
    tip: null,
    words: [],
    writing: null,
    ...overrides,
  };
}

function line({ romanization, text }: { romanization: string; text: string }) {
  return {
    distractors: [],
    explanation: "Say it at the counter.",
    romanization,
    sentence: text,
    speakingPrompt: null,
    translation: "Please",
    translationDistractors: [],
  };
}

function spell({
  chapter,
  language,
  lines,
}: {
  chapter: { romanization: string; text: string };
  language: string;
  lines: { romanization: string; text: string }[];
}) {
  const { sentences } = withOneSpelling({
    content: lesson({ sentences: lines.map((item) => line(item)) }),
    place: {
      chapterWording: [{ ...chapter, translation: "Please" }],
      chapterWords: [chapter.text],
      learnerLanguage: "en",
      level: "A1",
      targetLanguage: language,
    },
  });

  return sentences.map(({ romanization, sentence }) => `${sentence} (${romanization})`);
}

describe(withOneSpelling, () => {
  it("writes a word's sound as the chapter first did, whatever its case, spaces and long vowels", () => {
    expect(
      spell({
        chapter: { romanization: "onegaishimasu", text: "おねがいします" },
        language: "ja",
        lines: [
          { romanization: "Kōhī, onegai shimasu", text: "コーヒー、 おねがい します" },
          { romanization: "koohii-mo, Onegaishimasu.", text: "コーヒーも、おねがいします。" },
        ],
      }),
    ).toStrictEqual([
      "コーヒー、 おねがいします (kōhī, onegaishimasu)",
      "コーヒーも、 おねがいします。 (koohii-mo, onegaishimasu.)",
    ]);
  });

  it("leaves a particle that ends in the vowel the next word starts with", () => {
    expect(
      spell({
        chapter: { romanization: "onegaishimasu", text: "おねがいします" },
        language: "ja",
        lines: [{ romanization: "kōhī o onegai shimasu", text: "コーヒー を おねがい します" }],
      }),
    ).toStrictEqual(["コーヒー を おねがいします (kōhī o onegaishimasu)"]);
  });

  it.each([
    ["th", { romanization: "maa", text: "มา" }, { romanization: "máa", text: "ม้า" }],
    ["hi", { romanization: "kam", text: "कम" }, { romanization: "kām", text: "काम" }],
    ["he", { romanization: "sham", text: "שָׁם" }, { romanization: "sam", text: "שָׂם" }],
    ["he", { romanization: "sham", text: "שם" }, { romanization: "sam", text: "שם" }],
  ])(
    "keeps two words told apart by a mark, a dot or a long vowel (%s)",
    (language, chapter, other) => {
      expect(spell({ chapter, language, lines: [other] })).toStrictEqual([
        `${other.text} (${other.romanization})`,
      ]);
    },
  );

  it("spells a word one way wherever its mark is written", () => {
    expect(
      spell({
        chapter: { romanization: "shukran", text: "شكرًا" },
        language: "ar",
        lines: [{ romanization: "šukran", text: "شكراً" }],
      }),
    ).toStrictEqual(["شكراً (shukran)"]);
  });

  it("keeps two readings of one character apart", () => {
    expect(
      spell({
        chapter: { romanization: "hǎo", text: "好" },
        language: "zh",
        lines: [{ romanization: "hào", text: "好" }],
      }),
    ).toStrictEqual(["好 (hào)"]);
  });
});
