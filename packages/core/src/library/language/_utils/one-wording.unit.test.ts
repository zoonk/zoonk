import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { describe, expect, it } from "vitest";
import { withOneWording } from "./one-wording";
import { listWordingProblems } from "./wording-problems";

const PLACE = { firstLesson: 2, learnerLanguage: "pt", level: "A1", targetLanguage: "de" };

const CHAPTER = {
  chapterWording: [
    {
      pronunciation: "ICH RRAI-sse",
      romanization: null,
      text: "Ich heiße",
      translation: "Eu me chamo",
    },
    { pronunciation: "bis BALT", romanization: null, text: "Bis bald", translation: "Até logo" },
    {
      pronunciation: "GUT DÂN-que UNT Í-nen",
      romanization: null,
      text: "Gut, danke. Und Ihnen?",
      translation: "Bem, obrigada. E o senhor?",
    },
    {
      explanation: "Diga isso a quem vai ver de novo.",
      romanization: null,
      text: "Bis bald, Ben",
      translation: "Até logo, Ben",
    },
  ],
  chapterWords: ["Ich heiße", "Bis bald", "Gut, danke. Und Ihnen?"],
};

function sentence(text: string, translation: string): LanguageLessonContent["sentences"][number] {
  return {
    distractors: [],
    explanation: "Assim se diz.",
    romanization: null,
    sentence: text,
    speakingPrompt: null,
    translation,
    translationDistractors: [],
  };
}

function lesson(overrides: Partial<LanguageLessonContent> = {}): LanguageLessonContent {
  return {
    conversation: null,
    description: "Despeça-se.",
    names: { forms: [], learner: "Mia", other: "Ben" },
    patternTable: null,
    practice: [],
    sentences: [],
    tip: null,
    words: [],
    writing: null,
    ...overrides,
  };
}

function chat({ reply, them }: { reply: [string, string]; them: [string, string] }) {
  const [text, translation] = them;

  return {
    partner: "Seu novo vizinho",
    turns: [
      {
        cue: "Despeça-se.",
        reply: sentence(...reply),
        them: { romanization: null, text, translation },
      },
    ],
  };
}

describe(withOneWording, () => {
  it("gives a line back as the chapter first showed it: its order, its meaning and why it's said", () => {
    const { answer, writing } = withOneWording({
      content: lesson({
        answer: chat({
          reply: ["Ben, bis bald", "Ben, até breve"],
          them: ["Bis bald, Mia", "Até"],
        }),
        writing: { answers: ["Bis bald, Ben"], keyPoints: [], prompt: "Até breve, Ben" },
      }),
      place: { ...PLACE, ...CHAPTER },
    });

    expect(answer?.turns[0]?.reply).toMatchObject({
      explanation: "Diga isso a quem vai ver de novo.",
      sentence: "Bis bald, Ben",
      translation: "Até logo, Ben",
    });

    expect(writing?.prompt).toBe("Até logo, Ben");
  });

  it("keeps a question apart from the line that repeats it", () => {
    const { sentences } = withOneWording({
      content: lesson({ sentences: [sentence("Bis bald, Ben?", "Até logo, Ben?")] }),
      place: { ...PLACE, ...CHAPTER },
    });

    expect(sentences[0]).toMatchObject({
      sentence: "Bis bald, Ben?",
      translation: "Até logo, Ben?",
    });
  });

  it("lets the other person speak as themselves", () => {
    const { conversation } = withOneWording({
      content: lesson({
        conversation: chat({
          reply: ["Gut, danke", "Tudo bem"],
          them: ["Gut, danke. Und Ihnen?", "Bem, obrigado. E a senhora?"],
        }),
      }),
      place: { ...PLACE, ...CHAPTER },
    });

    expect(conversation?.turns[0]?.reply.translation).toBe("Bem, obrigada");
    expect(conversation?.turns[0]?.them.translation).toBe("Bem, obrigado. E a senhora?");
  });

  it("spells a word's sound as its first card did, inside another phrase too", () => {
    const card = {
      distractors: [],
      note: null,
      romanization: null,
      tip: null,
      translation: "Não entendo",
      word: "Ich verstehe nicht",
    };

    const { words } = withOneWording({
      content: lesson({
        words: [
          { ...card, pronunciation: "IRR fer-XTÊ-e NIRRT" },
          { ...card, pronunciation: "IRR fer-XTÊ-e", word: "Ich verstehe es nicht" },
        ],
      }),
      place: { ...PLACE, ...CHAPTER },
    });

    expect(words.map(({ pronunciation }) => pronunciation)).toStrictEqual([
      "ICH fer-XTÊ-e NIRRT",
      "IRR fer-XTÊ-e",
    ]);
  });

  it("joins a card's word that a line cut in two, with its reading", () => {
    const card = {
      distractors: [],
      note: null,
      pronunciation: "tah-nah-kah-dess",
      romanization: "tanaka-desu",
      tip: null,
      translation: "I'm Tanaka",
      word: "たなかです",
    };

    const { sentences } = withOneWording({
      content: lesson({
        sentences: [
          {
            ...sentence("こんにちは、 たなか です", "Hello, I'm Tanaka"),
            romanization: "konnichiwa, tanaka desu",
          },
          { ...sentence("わたしは ゆい です", "I'm Yui"), romanization: "watashi-wa yui desu" },
        ],
        words: [card],
      }),
      place: { firstLesson: 1, learnerLanguage: "en", level: "A1", targetLanguage: "ja" },
    });

    expect(sentences.map((line) => [line.sentence, line.romanization])).toStrictEqual([
      ["こんにちは、 たなかです", "konnichiwa, tanaka-desu"],
      ["わたしは ゆい です", "watashi-wa yui desu"],
    ]);
  });

  it("leaves lessons above a beginner's as they're written", () => {
    const content = lesson({ sentences: [sentence("Ben, bis bald", "Ben, até breve")] });
    const place = { ...PLACE, ...CHAPTER, firstLesson: null, level: "B1" };

    expect(withOneWording({ content, place })).toBe(content);
  });
});

describe(listWordingProblems, () => {
  it("names a line that translates a taught phrase another way, once per phrase", () => {
    const problems = listWordingProblems({
      content: lesson({
        sentences: [
          sentence("Hallo. Ich heiße Mia", "Oi. Meu nome é Mia"),
          sentence("Ich heiße Mia", "Eu me chamo Mia"),
        ],
      }),
      place: { ...PLACE, ...CHAPTER },
    });

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("“Ich heiße” as “Eu me chamo”");
  });

  it("reads the same meaning in the other person's own gender", () => {
    const problems = listWordingProblems({
      content: lesson({
        conversation: chat({
          reply: ["Bis bald, Ben", "Até logo, Ben"],
          them: ["Gut, danke. Und Ihnen?", "Bem, obrigado. E a senhora?"],
        }),
      }),
      place: { ...PLACE, ...CHAPTER },
    });

    expect(problems).toStrictEqual([]);
  });

  it("takes a known phrase inside a longer thing the other person says for that other thing", () => {
    const [inside, apart] = (
      [
        ["Also bis bald dann", "Então nos vemos em breve"],
        ["Ich muss los. Bis bald, Mia!", "Preciso ir. Até breve, Mia!"],
      ] as const
    ).map(([text, translation]) =>
      listWordingProblems({
        content: lesson({
          conversation: chat({
            reply: ["Bis bald, Ben", "Até logo, Ben"],
            them: [text, translation],
          }),
        }),
        place: { ...PLACE, ...CHAPTER },
      }),
    );

    expect(inside).toStrictEqual([]);
    expect(apart).toHaveLength(1);
  });
});
