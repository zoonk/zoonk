import { describe, expect, it } from "vitest";
import { inReaderScript } from "./in-reader-script";

const latin = { language: "sr", script: "Latn" as const };

describe(inReaderScript, () => {
  it("writes stored text in the reader's script and keeps ids, links and keys", () => {
    const read = inReaderScript(
      {
        audioUrl: "https://cdn.test/чај.mp3",
        id: "distractor:чај",
        options: [{ id: "a", text: "Чај" }],
        words: { чај: "tea" },
      },
      latin,
    );

    expect(read).toStrictEqual({
      audioUrl: "https://cdn.test/чај.mp3",
      id: "distractor:чај",
      options: [{ id: "a", text: "Čaj" }],
      words: { чај: "tea" },
    });
  });

  it("keeps an alphabet screen and the learner's own words as written", () => {
    const alphabet = { content: { letters: ["Љ"] }, kind: "alphabet" };

    const read = inReaderScript(
      { answer: { kind: "typedAnswer", text: "чај" }, steps: [alphabet] },
      { ...latin, learnerText: (key, holder) => key === "text" && holder.kind === "typedAnswer" },
    );

    expect(read).toStrictEqual({ answer: { kind: "typedAnswer", text: "чај" }, steps: [alphabet] });
  });

  it("drops a romanization its text no longer needs, whatever sits beside it", () => {
    const read = inReaderScript(
      {
        romanizations: { мир: "mir" },
        word: { romanization: "čaj", translation: "お茶", word: "чај" },
      },
      latin,
    );

    expect(read).toStrictEqual({
      romanizations: null,
      word: { romanization: null, translation: "お茶", word: "čaj" },
    });
  });

  it("changes nothing for a reader of the stored script or another language", () => {
    const stored = { romanization: "čaj", word: "чај" };

    expect(inReaderScript(stored, { language: "sr", script: "Cyrl" })).toBe(stored);
    expect(inReaderScript(stored, { language: "ru", script: "Latn" })).toBe(stored);
    expect(inReaderScript(stored, { language: null, script: "Latn" })).toBe(stored);
  });

  describe("a Serbian grammar tip", () => {
    const tip = {
      language: "sr",
      steps: [
        {
          mistake: "Ја је студент",
          parts: [{ text: "Ја " }, { mark: true, text: "сам" }, { text: " студент" }],
          romanization: "Ja sam student",
          text: "Use “sam” with “ja”",
          translation: "I am a student",
        },
        {
          parts: [{ text: "Ти " }, { mark: true, text: "си" }, { text: " студент" }],
          romanization: "Ti si student",
          text: "Use “si” with “ti”",
          translation: "You are a student",
        },
      ],
    };

    it("writes every part and the mistake in Latin letters and leaves out the romanization", () => {
      expect(inReaderScript({ tip }, latin)).toStrictEqual({
        tip: {
          language: "sr",
          steps: [
            {
              mistake: "Ja je student",
              parts: [{ text: "Ja " }, { mark: true, text: "sam" }, { text: " student" }],
              text: "Use “sam” with “ja”",
              translation: "I am a student",
            },
            {
              parts: [{ text: "Ti " }, { mark: true, text: "si" }, { text: " student" }],
              text: "Use “si” with “ti”",
              translation: "You are a student",
            },
          ],
        },
      });
    });

    it("keeps the tip as stored for a reader of Cyrillic", () => {
      expect(inReaderScript({ tip }, { ...latin, script: "Cyrl" })).toStrictEqual({ tip });
    });
  });
});
