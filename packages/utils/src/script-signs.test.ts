import { describe, expect, it } from "vitest";
import { TTS_SUPPORTED_LANGUAGE_CODES, usesNonLatinScript } from "./languages";
import { countReadingLessons } from "./reading-lessons";
import { listBasicSigns } from "./script-sign-sets";
import { countBasicSignLessons, listSigns, pickReadingSigns } from "./script-signs";

const LEARNER = "en";
/** The longest script for its lessons is Bashkir's, 42 letters in four. */
const MOST_SIGNS = 11;

/** Every lesson's signs, picked in the order the lessons are written. */
function takeCourse({
  targetLanguage,
  writes = (lessons) => lessons,
}: {
  targetLanguage: string;
  writes?: (lessons: readonly number[]) => readonly number[];
}) {
  const pair = { readerLanguage: LEARNER, targetLanguage };
  const planned = countReadingLessons(pair);
  const count = Number.isFinite(planned) ? planned : countBasicSignLessons(pair);
  const lessons = Array.from({ length: count }, (_, index) => index + 1);
  const picks = new Map<number, string[]>();

  for (const lesson of writes(lessons)) {
    const { signs } = pickReadingSigns({
      learnerLanguage: LEARNER,
      lesson,
      picks,
      targetLanguage,
      words: [],
    });

    picks.set(
      lesson,
      signs.map(({ symbol }) => symbol),
    );
  }

  return lessons.map((lesson) => picks.get(lesson) ?? []);
}

function listReadWords(targetLanguage: string, words: string[]): string[] {
  return pickReadingSigns({
    learnerLanguage: LEARNER,
    lesson: 1,
    picks: new Map(),
    targetLanguage,
    words,
  }).words;
}

describe(pickReadingSigns, () => {
  it.each(
    TTS_SUPPORTED_LANGUAGE_CODES.filter(
      (language) => usesNonLatinScript(language) && listBasicSigns(language) !== null,
    ),
  )(
    "teaches the whole script a few signs at a time, none twice, in whatever order lessons are written, in %s",
    (language) => {
      const ahead = [4, 3, 2, 1];

      const courses = [
        takeCourse({ targetLanguage: language }),
        takeCourse({
          targetLanguage: language,
          writes: (lessons) => [...ahead, ...lessons.slice(ahead.length)],
        }),
        takeCourse({
          targetLanguage: language,
          writes: ([first = 1, ...rest]) => [first, ...rest.slice(-1), ...rest.slice(0, -1)],
        }),
      ];

      for (const lessons of courses) {
        const read = new Set(listSigns({ language, text: lessons.flat().join(" ") }));

        expect((listBasicSigns(language) ?? []).filter((sign) => !read.has(sign))).toStrictEqual(
          [],
        );

        expect(new Set(lessons.flat()).size).toBe(lessons.flat().length);
        expect(Math.max(...lessons.map((signs) => signs.length))).toBeLessThanOrEqual(MOST_SIGNS);
      }
    },
  );

  it("starts from words the learner already says, whole ones they can read at the end", () => {
    expect(listReadWords("ar", ["مرحبا", "شكرا"])).toStrictEqual(["شكرا", "مرحبا"]);
    expect(listReadWords("hi", ["नमस्ते"])).toStrictEqual(["नमस्ते"]);
    expect(listReadWords("ko", ["안녕하세요"])).toStrictEqual(["안녕하세요"]);
    expect(listReadWords("th", ["สวัสดี"])).toStrictEqual(["สวัสดี"]);
    expect(listReadWords("zh", ["你好", "谢谢"])).toStrictEqual(["你好", "谢谢"]);
    expect(listReadWords("ja", ["日本", "こんにちは"])).toStrictEqual(["こんにちは"]);
  });
});
