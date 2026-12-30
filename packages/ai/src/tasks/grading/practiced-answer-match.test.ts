import { describe, expect, it } from "vitest";
import { matchPracticedAnswer } from "./practiced-answer-match";

function gradeTyped({
  accepted,
  taught = [],
  typed,
  ...rest
}: {
  accepted: string[];
  language: string;
  taught?: string[];
  typed: string;
}) {
  return matchPracticedAnswer({
    ...rest,
    acceptedAnswers: accepted,
    answer: typed,
    sampleAnswer: accepted[0] ?? "",
    taughtForms: taught,
  });
}

describe(matchPracticedAnswer, () => {
  it("takes an answer that only misses accents, and shows how it's written", () => {
    const schoen = { accepted: ["Das ist schön."], language: "de" };

    expect(gradeTyped({ ...schoen, typed: "das ist schön" })).toStrictEqual({ spelling: null });

    expect(gradeTyped({ ...schoen, typed: "das ist schon" })).toStrictEqual({
      spelling: "Das ist schön.",
    });

    expect(gradeTyped({ ...schoen, typed: "das ist schoen" })).toStrictEqual({
      spelling: "Das ist schön.",
    });

    expect(
      gradeTyped({ accepted: ["Tôi đi chợ"], language: "vi", typed: "toi di cho" }),
    ).toStrictEqual({ spelling: "Tôi đi chợ" });

    expect(gradeTyped({ ...schoen, typed: "das ist schwer" })).toBeNull();
  });

  it("leaves it to the model when the word without its accent is another the lesson teaches", () => {
    const answer = { accepted: ["El té"], language: "es", typed: "el te" };

    expect(gradeTyped(answer)).toStrictEqual({ spelling: "El té" });
    expect(gradeTyped({ ...answer, taught: ["Te llamo"] })).toBeNull();
  });

  it("takes the romanization, without tone marks or spacing, and kana for kanji, showing the script", () => {
    const tea = {
      accepted: ["お茶を 飲みます", "おちゃを のみます", "ochao nomimasu"],
      language: "ja",
    };

    const shown = { spelling: "お茶を 飲みます" };

    expect(gradeTyped({ ...tea, typed: "お茶を飲みます" })).toStrictEqual({ spelling: null });

    expect(gradeTyped({ ...tea, typed: "おちゃをのみます。" })).toStrictEqual(shown);
    expect(gradeTyped({ ...tea, typed: "Ocha o nomimasu" })).toStrictEqual(shown);

    expect(
      gradeTyped({ accepted: ["谢谢", "xièxie"], language: "zh", typed: "xie xie" }),
    ).toStrictEqual({ spelling: "谢谢" });

    expect(gradeTyped({ accepted: ["谢谢", "xièxie"], language: "zh", typed: "xi xi" })).toBeNull();
  });

  it.each([
    ["ja", ["3時です。", "3-ji desu"], "3ji desu", "5 ji desu"],
    ["ru", ["Мне 20 лет.", "Mne 20 let"], "mne 20 let", "Mne 75 let"],
    ["ja", ["おばあさん", "obāsan"], "obaasan", "obasan"],
    ["ja", ["ありがとう", "arigatō"], "arigatou", "arigato"],
    ["zh", ["你好", "nǐ hǎo"], "ni3 hao3", "ni4 hao3"],
    ["zh", ["买", "mǎi"], "mai3", "mai"],
  ])(
    "takes a romanization in %s only with its numbers, tones and long vowels: %s",
    (language, accepted, right, unsure) => {
      const taught = ["卖", "mài"];

      expect(gradeTyped({ accepted, language, taught, typed: right })).toStrictEqual({
        spelling: accepted[0],
      });

      expect(gradeTyped({ accepted, language, taught, typed: unsure })).toBeNull();
    },
  );
});
