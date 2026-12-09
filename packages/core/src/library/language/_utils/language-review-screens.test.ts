import { describe, expect, it } from "vitest";
import { languageDialogue, languageLessonDraft } from "../_test-utils/language-lesson-draft";
import {
  listDigitTileScreens,
  listEchoedReplyScreens,
  listLanguageReviewScreens,
} from "./language-review-screens";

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

describe(listEchoedReplyScreens, () => {
  const lines = [
    { speaker: "them" as const, text: "Is the rent monthly?", translation: "O aluguel é mensal?" },
  ];

  it("points at the dialogue screen when only the best reply repeats the last line", () => {
    const base = languageDialogue();
    const [best, ...others] = base.replies;

    const params = {
      content: languageLessonDraft({
        dialogue: languageDialogue({
          lines,
          replies: [
            { ...best!, text: "Yes, the rent is monthly" },
            ...others.map((reply) => ({ ...reply, text: "I like the kitchen" })),
          ],
        }),
      }),
      learnerLanguage: "pt",
      targetLanguage: "en",
    };

    const [flagged] = listEchoedReplyScreens(params);
    const screens = listLanguageReviewScreens(params);

    expect(flagged).toMatchObject({ reply: "Yes, the rent is monthly", word: "rent" });
    expect(JSON.stringify(screens[flagged!.screen]?.content)).toContain("dialogueSimulator");
  });

  it("flags nothing when the other replies stay on the subject", () => {
    const base = languageDialogue();
    const [best, ...others] = base.replies;

    expect(
      listEchoedReplyScreens({
        content: languageLessonDraft({
          dialogue: languageDialogue({
            lines,
            replies: [
              { ...best!, text: "Yes, the rent is monthly" },
              ...others.map((reply) => ({ ...reply, text: "No, the rent is weekly" })),
            ],
          }),
        }),
        learnerLanguage: "pt",
        targetLanguage: "en",
      }),
    ).toStrictEqual([]);
  });
});
