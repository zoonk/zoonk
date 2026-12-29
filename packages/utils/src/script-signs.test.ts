import { describe, expect, it } from "vitest";
import { TTS_SUPPORTED_LANGUAGE_CODES, usesNonLatinScript } from "./languages";
import { countReadingLessons } from "./reading-lessons";
import { listBasicSigns } from "./script-sign-sets";
import { listSigns, pickReadingSigns } from "./script-signs";

const LEARNER = "en";
/**
 * Japanese goes on into kanji, so its kana have to be done well before a beginner's last chapter.
 */
const KANA_LESSONS = 14;

function takeCourse(targetLanguage: string) {
  const planned = countReadingLessons({ readerLanguage: LEARNER, targetLanguage });
  const lessons = Number.isFinite(planned) ? planned : KANA_LESSONS;

  const taught: string[][] = [];

  for (let lesson = 1; lesson <= lessons; lesson += 1) {
    const { signs } = pickReadingSigns({
      learnerLanguage: LEARNER,
      lesson,
      targetLanguage,
      taught: taught.flat(),
      words: [],
    });

    taught.push(signs.map(({ symbol }) => symbol));
  }

  return taught;
}

function listReadWords(targetLanguage: string, words: string[]): string[] {
  return pickReadingSigns({
    learnerLanguage: LEARNER,
    lesson: 1,
    targetLanguage,
    taught: [],
    words,
  }).words;
}

describe(pickReadingSigns, () => {
  it.each(
    TTS_SUPPORTED_LANGUAGE_CODES.filter(
      (language) => usesNonLatinScript(language) && listBasicSigns(language) !== null,
    ),
  )(
    "leaves no sign of the script untaught by the last lesson, or taught twice, in %s",
    (language) => {
      const lessons = takeCourse(language);
      const read = new Set(listSigns({ language, text: lessons.flat().join(" ") }));

      expect((listBasicSigns(language) ?? []).filter((sign) => !read.has(sign))).toStrictEqual([]);
      expect(new Set(lessons.flat()).size).toBe(lessons.flat().length);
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
