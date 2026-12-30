import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { type LanguageLessonPlace } from "@zoonk/ai/tasks/language/language-lesson-stage";
import { describe, expect, it } from "vitest";
import { usesWord } from "../../../language/words/find-words";
import { languageLessonDraft } from "../_test-utils/language-lesson-draft";
import { type LessonScreen, orderLessonScreens } from "./lesson-order";

const [WORD] = languageLessonDraft().words;
const [SENTENCE] = languageLessonDraft().sentences;
const PLACE = { learnerLanguage: "pt", level: "A2", targetLanguage: "de" };

function line([sentence, translation]: [string, string]) {
  return { ...SENTENCE!, sentence, translation };
}

const WORDS = ["ich möchte", "einen Tee", "auch"].map((word) => ({ ...WORD!, word }));

const SENTENCES = [
  line(["Ich möchte einen Saft", "Eu queria um suco"]),
  line(["Einen Tee, bitte", "Um chá, por favor"]),
  line(["Auch einen Saft, bitte", "Um suco também, por favor"]),
  line(["Ich möchte auch einen Tee", "Eu também queria um chá"]),
];

type LessonChats = Parameters<typeof orderLessonScreens>[0]["chats"];

const CHATS: LessonChats = {
  answer: [line(["Ja, auch einen Tee", "Sim, um chá também"])],
  conversation: [
    line(["Einen Saft, bitte", "Um suco, por favor"]),
    line(["Nein, einen Tee, bitte", "Não, um chá, por favor"]),
    line(["Danke, auch einen Saft", "Obrigado, um suco também"]),
  ],
};

function order({
  chats = CHATS,
  content = {},
  place = {},
}: {
  chats?: LessonChats;
  content?: Partial<LanguageLessonContent>;
  place?: Partial<LanguageLessonPlace>;
} = {}) {
  return orderLessonScreens({
    chats,
    content: {
      ...languageLessonDraft(),
      keyLine: "Ich möchte auch einen Tee",
      sentences: SENTENCES,
      words: WORDS,
      writing: { answers: ["Ich möchte einen Saft"], keyPoints: ["Pede um suco"], prompt: "Peça" },
      ...content,
    },
    place: { ...PLACE, ...place },
  });
}

function kinds(screens: readonly LessonScreen[]) {
  return screens.map(({ kind }) => kind);
}

describe(orderLessonScreens, () => {
  it("meets each word just before the first line that needs it, and ends on what's said from memory", () => {
    const screens = order();

    expect(kinds(screens)).toStrictEqual([
      "card",
      "build",
      "card",
      "hear",
      "card",
      "reply",
      "tip",
      "blank",
      "build",
      "hear",
      "reply",
      "reply",
      "reply",
      "say",
      "write",
      "say",
    ]);

    const met = new Set<number>();

    const early = screens.flatMap((screen) => {
      if (screen.kind === "card") {
        met.add(screen.index);
      }

      return "line" in screen
        ? WORDS.filter(
            ({ word }, index) =>
              usesWord({ language: "de", line: screen.line.sentence, word }) && !met.has(index),
          ).map(({ word }) => `${word} in ${screen.line.sentence}`)
        : [];
    });

    expect(early).toStrictEqual([]);
    expect(screens.at(-1)).toMatchObject({ inView: false, line: SENTENCES[3] });
  });

  it("lets a complete newcomer read the line they say, and never asks them to type", () => {
    const screens = order({
      chats: { conversation: CHATS.conversation },
      place: { firstLesson: 1, level: "A1–A2" },
    });

    expect(kinds(screens)).not.toContain("write");

    const said = screens.flatMap((screen) => (screen.kind === "say" ? [screen.inView] : []));

    expect(new Set(said)).toStrictEqual(new Set([true]));
  });

  it("has a beginner build a line whose meaning would be more to put together", () => {
    const [first, second, ...rest] = SENTENCES;
    const translation = "Um chá sem açúcar e bem quente, por favor";
    const long = { ...second!, translation };

    const screens = order({ content: { sentences: [first!, long, ...rest] } });

    const uses = screens.flatMap((screen) =>
      "line" in screen && screen.line === long ? screen.kind : [],
    );

    expect(uses).toContain("build");
    expect(uses).not.toContain("hear");
  });

  it("plays a chapter's last lesson as two chats around what goes wrong", () => {
    const screens = order({
      chats: { conversation: CHATS.conversation, secondConversation: CHATS.answer },
      content: { sentences: SENTENCES.slice(0, 3), tip: null, words: [] },
      place: { scene: true },
    });

    expect(kinds(screens)).toStrictEqual([
      "hear",
      "build",
      "reply",
      "reply",
      "reply",
      "hear",
      "reply",
      "say",
      "write",
      "say",
    ]);
  });

  it("gives an advanced learner no tiles to build from", () => {
    const screens = order({
      chats: {},
      content: {
        rewrites: [
          { answers: ["Einen Tee, bitte"], keyPoints: ["Pede"], prompt: "Peça a um garçom" },
          { answers: ["Ich möchte einen Saft"], keyPoints: ["Pede"], prompt: "Peça a um amigo" },
        ],
      },
      place: { level: "C1" },
    });

    expect(kinds(screens)).not.toContain("build");
    expect(kinds(screens)).not.toContain("hear");
    expect(kinds(screens)).toContain("rewrite");
  });
});
