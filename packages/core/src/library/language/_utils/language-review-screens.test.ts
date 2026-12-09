import { describe, expect, it } from "vitest";
import { languageLessonDraft } from "../_test-utils/language-lesson-draft";
import { listDigitTileScreens, listLanguageReviewScreens } from "./language-review-screens";

describe(listDigitTileScreens, () => {
  it("points at every tile screen of a sentence that writes a number in digits", () => {
    const base = languageLessonDraft();

    const content = languageLessonDraft({
      sentences: base.sentences.map((sentence, index) =>
        index === 1
          ? {
              ...sentence,
              sentence: "The deposit is 500 dollars",
              translation: "A caução é 500 dólares",
            }
          : sentence,
      ),
    });

    const params = { content, learnerLanguage: "pt", targetLanguage: "en" };
    const screens = listLanguageReviewScreens(params);
    const flagged = listDigitTileScreens(params);

    expect(flagged.length).toBeGreaterThan(0);

    for (const { screen, sentence } of flagged) {
      expect(sentence).toBe("The deposit is 500 dollars");
      expect(JSON.stringify(screens[screen]?.content)).toContain("500");
    }
  });

  it("flags nothing when numbers are written in words", () => {
    expect(
      listDigitTileScreens({
        content: languageLessonDraft(),
        learnerLanguage: "pt",
        targetLanguage: "en",
      }),
    ).toStrictEqual([]);
  });
});
