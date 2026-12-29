import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { describe, expect, it } from "vitest";
import { languageLessonDraft } from "../_test-utils/language-lesson-draft";
import { listHardToSayProblems, listTheirLongLineProblems } from "./lesson-lengths";

const EMPTY: LanguageLessonContent = {
  ...languageLessonDraft(),
  answer: null,
  conversation: null,
  sentences: [],
  words: [],
};

const [WORD] = languageLessonDraft().words;
const [SENTENCE] = languageLessonDraft().sentences;
const PLACE = { learnerLanguage: "pt", level: "A1", targetLanguage: "de" };
const THIRD = { ...PLACE, firstLesson: 3 };

function hardToTeach({
  inputs,
  romanization,
  word,
}: {
  inputs: Parameters<typeof listHardToSayProblems>[0]["inputs"];
  romanization?: string;
  word: string;
}) {
  const words = [{ ...WORD!, romanization: romanization ?? null, word }];
  return listHardToSayProblems({ content: { ...EMPTY, words }, inputs });
}

describe(listHardToSayProblems, () => {
  it("asks for a shorter phrase by its sounds, since one tile can hold ten", () => {
    const inputs = { ...THIRD, targetLanguage: "ja" };

    expect(
      hardToTeach({
        inputs,
        romanization: "mōichido onegaishimasu",
        word: "もういちど おねがいします",
      }),
    ).toStrictEqual([expect.stringContaining("takes 12 beats")]);

    expect(
      hardToTeach({
        inputs: { ...inputs, firstLesson: null },
        romanization: "mōichido onegaishimasu",
        word: "もういちど おねがいします",
      }),
    ).toStrictEqual([]);

    expect(
      hardToTeach({
        inputs,
        romanization: "mōsukoshi yukkuri onegaishimasu",
        word: "もうすこし ゆっくり おねがいします",
      }),
    ).toStrictEqual([expect.stringContaining("takes 16 beats")]);

    expect(
      hardToTeach({ inputs, romanization: "kikitoremasen-deshita", word: "ききとれませんでした" }),
    ).toStrictEqual([expect.stringContaining("has the word “kikitoremasen-deshita”")]);

    expect(hardToTeach({ inputs: THIRD, word: "Wie bitte?" })).toStrictEqual([]);

    expect(
      hardToTeach({ inputs: THIRD, word: "Könnten Sie das bitte wiederholen?" }),
    ).toStrictEqual([expect.stringContaining("takes 10 syllables")]);
  });

  it("holds the lines of a course's first chapters to less than later ones, and none from B1 up", () => {
    const long = { ...SENTENCE!, sentence: "Einen Kaffee ohne Zucker, bitte. Und Wasser" };
    const content = { ...EMPTY, sentences: [long] };

    const problems = (inputs: object) =>
      listHardToSayProblems({ content, inputs: { ...PLACE, ...inputs } });

    expect(problems({ earlyChapter: true })).toStrictEqual([
      expect.stringContaining("takes 13 syllables"),
    ]);

    expect(problems({})).toStrictEqual([]);
    expect(problems({ earlyChapter: true, level: "B1" })).toStrictEqual([]);
  });
});

function theirLine({ inputs, ...them }: { inputs: object; romanization?: string; text: string }) {
  const turn = {
    cue: "Despeça-se.",
    reply: SENTENCE!,
    them: { romanization: null, translation: "Preciso ir", ...them },
  };

  return listTheirLongLineProblems({
    content: { ...EMPTY, conversation: { partner: "Vizinho", turns: [turn] } },
    inputs: { ...THIRD, chapterWords: ["さようなら", "Auf Wiedersehen"], ...inputs },
  });
}

describe(listTheirLongLineProblems, () => {
  it("keeps what a newcomer hears as short as what they say", () => {
    const inputs = { targetLanguage: "ja" };
    const long = [expect.stringContaining("too much for a newcomer")];

    expect(
      theirLine({
        inputs,
        romanization: "sorosoro shitsurei shimasu. sayōnara",
        text: "そろそろ しつれい します。 さようなら",
      }),
    ).toStrictEqual(long);

    expect(
      theirLine({
        inputs,
        romanization: "shitsureishimasu. sayōnara",
        text: "しつれいします。 さようなら",
      }),
    ).toStrictEqual([]);

    expect(theirLine({ inputs: {}, text: "Ich muss los. Auf Wiedersehen" })).toStrictEqual([]);
  });
});
