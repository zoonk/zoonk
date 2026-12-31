import { type PublishedAlphabetLesson } from "@zoonk/ai/tasks/language/alphabet-lesson";
import { describe, expect, it } from "vitest";
import { type ReadingCheck, checkReadingFix, checkReadingLesson } from "./reading-lesson-validator";

type Letter = PublishedAlphabetLesson["letters"][number];

function letter(symbol: string, readingAid: string, audioText = symbol): Letter {
  return {
    audioText,
    forms: [],
    pronunciation: `Like ${readingAid}; you'll hear ${audioText} (${readingAid}).`,
    readingAid,
    symbol,
  };
}

const CYRILLIC: PublishedAlphabetLesson = {
  canDo: "Read and say в, о and к.",
  description: "Your first Russian letters.",
  intro: [{ text: "Read left to right.", title: "Direction" }],
  letters: [letter("в", "v", "ва"), letter("о", "o"), letter("к", "k", "ка")],
  summary: ["Read one letter at a time."],
  title: "First Russian letters",
};

function failures(checks: readonly ReadingCheck[]): string[] {
  return checks.flatMap((check) => (check.passed ? [] : [check.problem]));
}

function withLetter(lesson: PublishedAlphabetLesson, index: number, changes: Partial<Letter>) {
  return {
    ...lesson,
    letters: lesson.letters.map((current, position) =>
      position === index ? { ...current, ...changes } : current,
    ),
  };
}

function checkRussian(lesson: PublishedAlphabetLesson) {
  return failures(checkReadingLesson({ lesson, targetLanguage: "ru" }));
}

describe(checkReadingLesson, () => {
  it("passes a lesson whose letters are all real and whole", () => {
    expect(checkRussian(CYRILLIC)).toStrictEqual([]);
  });

  it("fails a repeated or Latin symbol, a missing audio text and a syllable the cue never shows", () => {
    expect(
      checkRussian({
        ...CYRILLIC,
        letters: [
          letter("в", "v", "ва"),
          letter("в", "v"),
          { ...letter("o", "o"), audioText: " " },
          { ...letter("к", "k"), audioText: "ко" },
        ],
      }),
    ).toStrictEqual([
      "Two letters share a symbol.",
      "A symbol is empty or written in Latin letters.",
      "A letter has no text for its audio.",
      "A card plays a syllable its sound cue never shows.",
    ]);
  });

  it("asks a connected script for its joining forms, and lets only scripts with final forms have them", () => {
    const forms = [{ label: "final", symbol: "ך" }];
    const hebrew = withLetter(CYRILLIC, 0, { forms, symbol: "כ" });

    expect(failures(checkReadingLesson({ lesson: CYRILLIC, targetLanguage: "ar" }))).toContain(
      "A connected script's letters have no joining forms.",
    );

    expect(checkRussian(withLetter(CYRILLIC, 0, { forms }))).toStrictEqual([
      "Letters of a script without positional forms have forms.",
    ]);

    expect(failures(checkReadingLesson({ lesson: hebrew, targetLanguage: "he" }))).toStrictEqual(
      [],
    );
  });
});

function checkFix(fixed: PublishedAlphabetLesson, lesson = CYRILLIC) {
  return failures(checkReadingFix({ fixed, lesson, targetLanguage: "ru" }));
}

describe(checkReadingFix, () => {
  it("rejects a fix that breaks what the lesson had right", () => {
    expect(checkFix(withLetter(CYRILLIC, 1, { readingAid: " " }))).toStrictEqual([
      "A letter's romanization has no Latin letters.",
      "A screen was lost when the lesson's steps were built.",
    ]);
  });

  it("keeps a fix of a lesson that was published with a flaw of its own", () => {
    const silent = withLetter(CYRILLIC, 0, { readingAid: "’" });
    const canDo = "Read and say в, о, к.";

    expect(checkRussian(silent)).toStrictEqual(["A letter's romanization has no Latin letters."]);
    expect(checkFix({ ...silent, canDo }, silent)).toStrictEqual([]);
  });
});
