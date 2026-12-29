import { describe, expect, it } from "vitest";
import { usesWord } from "../../../language/words/find-words";
import { languageLessonDraft } from "../_test-utils/language-lesson-draft";
import { type LessonScreen, orderLessonScreens } from "./lesson-order";

const [WORD] = languageLessonDraft().words;
const [SENTENCE] = languageLessonDraft().sentences;

function line([sentence, translation]: [string, string]) {
  return { ...SENTENCE!, sentence, translation };
}

const WORDS = ["Hallo", "Ich heiße", "Tschüss"].map((word) => ({ ...WORD!, word }));
const INTRODUCTION = line(["Hallo, ich heiße Mia", "Oi, eu me chamo Mia"]);

function firstLesson() {
  return orderLessonScreens({
    chats: {
      answer: [line(["Tschüss, Ben", "Tchau, Ben"])],
      conversation: [INTRODUCTION, line(["Tschüss, Ben", "Tchau, Ben"])],
    },
    content: {
      ...languageLessonDraft(),
      keyLine: INTRODUCTION.sentence,
      names: { forms: [], learner: "Mia", other: "Ben" },
      sentences: [
        line(["Hallo, Ben", "Oi, Ben"]),
        line(["Ich heiße Mia", "Eu me chamo Mia"]),
        INTRODUCTION,
      ],
      words: WORDS,
    },
    place: { firstLesson: 1, learnerLanguage: "pt", level: "A1–A2", targetLanguage: "de" },
  });
}

function countMade(screens: readonly LessonScreen[], word: string) {
  return screens.filter(
    (screen) =>
      "line" in screen &&
      screen.kind !== "hear" &&
      usesWord({ language: "de", line: screen.line.sentence, word }),
  ).length;
}

describe("the lines a lesson asks for again", () => {
  it("has a newcomer make hello and their name three times, and closes on the two together", () => {
    const screens = firstLesson();

    expect(countMade(screens, "Hallo")).toBeGreaterThanOrEqual(3);
    expect(countMade(screens, "Ich heiße")).toBeGreaterThanOrEqual(3);
    expect(screens.length).toBeLessThanOrEqual(14);
    expect(screens.at(-1)).toMatchObject({ kind: "say", line: INTRODUCTION });
  });

  it("brings a line back only after other screens, in a form it hasn't had, outside a chat", () => {
    const screens = firstLesson();

    const places = Map.groupBy(
      screens.flatMap((screen, at) => ("line" in screen ? [{ at, screen }] : [])),
      ({ screen }) => screen.line.sentence,
    );

    for (const shown of places.values()) {
      const gaps = shown.slice(1).map(({ at }, index) => at - (shown[index]?.at ?? 0));
      const alone = shown.filter(({ screen }) => screen.kind !== "reply");

      expect(gaps.every((gap) => gap >= 3)).toBe(true);
      expect(new Set(alone.map(({ screen }) => screen.kind)).size).toBe(alone.length);
    }

    const replies = screens.flatMap((screen, at) =>
      screen.kind === "reply" && screen.chat === "conversation" ? [at] : [],
    );

    expect(replies).toStrictEqual([replies[0], (replies[0] ?? 0) + 1]);
  });

  it("uses a word right after its card even when only the chat has a line for it", () => {
    const reply = line(["Gut, danke", "Bem, obrigada"]);

    const screens = orderLessonScreens({
      chats: { conversation: [reply, line(["Tschüss, Ben", "Tchau, Ben"])] },
      content: {
        ...languageLessonDraft(),
        keyLine: "Hallo, Ben",
        names: { forms: [], learner: "Mia", other: "Ben" },
        sentences: [line(["Hallo, Ben", "Oi, Ben"])],
        words: ["Hallo", "Gut, danke"].map((word) => ({ ...WORD!, word })),
      },
      place: { firstLesson: 2, learnerLanguage: "pt", level: "A1–A2", targetLanguage: "de" },
    });

    const card = screens.findIndex((screen) => screen.kind === "card" && screen.index === 1);

    expect(screens[card + 1]).toMatchObject({ kind: "build", line: reply });
  });
});
