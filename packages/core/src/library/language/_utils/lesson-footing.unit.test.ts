import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { describe, expect, it } from "vitest";
import { cleanWrittenLanguageLesson } from "../write-language-lesson-content";
import { listFirstLessonProblems, listNameProblems, listUnshownLines } from "./lesson-footing";
import { listUnshownForms } from "./shown-forms";

function card(word: string, translation: string): LanguageLessonContent["words"][number] {
  return {
    distractors: [],
    note: null,
    pronunciation: word,
    romanization: null,
    tip: null,
    translation,
    word,
  };
}

function line({
  sentence,
  translation,
  ...rest
}: { sentence: string; translation: string } & Partial<
  LanguageLessonContent["sentences"][number]
>): LanguageLessonContent["sentences"][number] {
  return {
    distractors: [],
    explanation: "Assim se diz.",
    romanization: null,
    sentence,
    speakingPrompt: null,
    translation,
    translationDistractors: [],
    ...rest,
  };
}

function tipStep(sentence: string): NonNullable<LanguageLessonContent["tip"]>["steps"][number] {
  return {
    marks: [],
    mistake: null,
    romanization: null,
    sentence,
    text: "Com quem você não conhece",
    translation: "Bom dia",
  };
}

const PLACE = { learnerLanguage: "pt", level: "A1", targetLanguage: "de" };

/** A made-up third lesson of a German course, whose every line is made of phrases it shows. */
function thirdLesson(overrides: Partial<LanguageLessonContent> = {}): LanguageLessonContent {
  return {
    conversation: {
      partner: "Vizinha",
      turns: [
        {
          cue: "Diga bom dia a Lena.",
          reply: line({ sentence: "Guten Morgen, Lena", translation: "Bom dia, Lena" }),
          them: { romanization: null, text: "Guten Morgen!", translation: "Bom dia!" },
        },
        {
          cue: "Diga que vai bem e agradeça.",
          reply: line({ sentence: "Gut, danke", translation: "Bem, obrigado" }),
          them: { romanization: null, text: "Wie geht’s?", translation: "Tudo bem?" },
        },
      ],
    },
    description: "Pergunte como alguém está",
    moments: [
      {
        alsoRight: [],
        answer: "Guten Morgen",
        distractors: [],
        feedback: "Até umas dez horas se diz isso.",
        moment: "São oito da manhã. O que você diz?",
      },
    ],
    names: { forms: [], learner: null, other: "Lena" },
    passage: null,
    patternTable: null,
    practice: [],
    sentences: [
      line({ sentence: "Guten Morgen, Lena", translation: "Bom dia, Lena" }),
      line({
        sentence: "Gut, danke",
        speakingPrompt: "Diga que vai bem.",
        translation: "Bem, obrigado",
      }),
      line({ sentence: "Wie geht’s, Lena?", translation: "Tudo bem, Lena?" }),
      line({ sentence: "Danke, Lena", translation: "Obrigado, Lena" }),
    ],
    tip: { steps: [tipStep("Guten Morgen"), tipStep("Wie geht’s?")], title: "Bom dia e tudo bem" },
    words: [
      card("Guten Morgen", "bom dia"),
      card("Wie geht’s?", "tudo bem?"),
      card("gut", "bem"),
      card("danke", "obrigado"),
    ],
    writing: {
      answers: ["Gut, danke."],
      keyPoints: ["Diz que vai bem"],
      prompt: "Escreva: Bem, obrigado.",
    },
    ...overrides,
  };
}

const THIRD = { ...PLACE, firstLesson: 3 };

describe(listFirstLessonProblems, () => {
  it("lets a newcomer's lesson through only when every line is made of what it showed", () => {
    expect(listFirstLessonProblems({ content: thirdLesson(), inputs: THIRD })).toStrictEqual([]);

    const content = thirdLesson();
    const [first, ...rest] = content.sentences;

    const asksTooMuch = {
      ...content,
      sentences: [
        line({ sentence: "Guten Morgen, wie heißt du?", translation: first?.translation ?? "" }),
        ...rest,
      ],
    };

    const problems = listFirstLessonProblems({ content: asksTooMuch, inputs: THIRD });

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("“wie heißt du”");
  });

  it("refuses writing a line never built and building a line of one word", () => {
    const content = thirdLesson();

    const problems = listFirstLessonProblems({
      content: {
        ...content,
        sentences: [
          line({ sentence: "Danke", translation: "Obrigado" }),
          ...content.sentences.slice(1),
        ],
        writing: { answers: ["Danke, gut"], keyPoints: ["Agradece"], prompt: "Agradeça a Lena." },
      },
      inputs: THIRD,
    });

    expect(problems).toStrictEqual([
      expect.stringContaining("“Danke” is built from a single tile"),
      expect.stringContaining("“Danke, gut”, which the learner hasn't built"),
    ]);
  });
});

describe(listNameProblems, () => {
  const inputs = { ...THIRD, chapterLines: ["Hallo, Lena", "Ich bin Mia", "Hallo, ich bin Mia"] };

  it("keeps the learner and the other person who they were in the chapter's first lesson", () => {
    const content = thirdLesson({ names: { forms: [], learner: "Mia", other: "Lena" } });
    const [first, ...rest] = content.sentences;

    expect(listNameProblems({ content, inputs })).toStrictEqual([]);

    const swapped = listNameProblems({
      content: {
        ...content,
        names: { forms: ["Lenas"], learner: "Mia", other: "Tom" },
        sentences: [
          line({ sentence: "Guten Morgen, Mia", translation: "Bom dia, Mia" }),
          line({ sentence: "Tag, ich bin Mia", translation: first?.translation ?? "" }),
          ...rest,
        ],
      },
      inputs,
    });

    expect(swapped).toStrictEqual([
      expect.stringContaining("The learner says “Guten Morgen, Mia”"),
      expect.stringContaining("“Lenas” is neither"),
      expect.stringContaining("“Tom” is nobody"),
    ]);
  });

  it("takes somebody new who says their own name in the lesson's chat, under a label of their own", () => {
    const content = thirdLesson({ names: { forms: [], learner: "Mia", other: "Tom" } });
    const { conversation } = content;

    const turns = conversation?.turns.map((turn, index) =>
      index === 0 ? { ...turn, them: { ...turn.them, text: "Ich bin Tom." } } : turn,
    );

    const problemsUnder = (partner: string) =>
      listNameProblems({
        content: {
          ...content,
          conversation: conversation && turns ? { ...conversation, partner, turns } : null,
        },
        inputs: { ...inputs, theirLines: [{ partner: "Sua nova vizinha", text: "Hallo, Mia" }] },
      });

    expect(problemsUnder("Outro vizinho")).toStrictEqual([]);

    expect(problemsUnder("Sua nova vizinha")).toStrictEqual([
      expect.stringContaining("“Sua nova vizinha” is what the chapter calls somebody else"),
    ]);
  });
});

describe(listUnshownLines, () => {
  it("reads a form only as it was shown, and only in what a later beginner has to produce", () => {
    const content = thirdLesson({
      names: null,
      sentences: [
        line({ sentence: "Ich gehe nach Hause", translation: "Vou para casa" }),
        line({ sentence: "Du gehst nach Hause", translation: "Você vai para casa" }),
      ],
    });

    const lines = listUnshownLines({
      content: {
        ...content,
        conversation: {
          partner: "Lena",
          turns: [
            {
              cue: "Diga aonde você vai.",
              reply: line({ sentence: "Ich gehe nach Hause", translation: "Vou para casa" }),
              them: { romanization: null, text: "Was machst du?", translation: "O que vai fazer?" },
            },
          ],
        },
        writing: null,
      },
      inputs: { ...PLACE, chapterLines: ["Ich gehe nach Hause"], chapterWords: ["nach Hause"] },
    });

    expect(lines).toStrictEqual([{ forms: ["du gehst"], line: "Du gehst nach Hause" }]);
  });

  it("takes a Korean name with the word that makes it polite as the name", () => {
    const content = {
      ...thirdLesson(),
      conversation: null,
      moments: [],
      names: { forms: [], learner: "안나", other: "수아" },
      sentences: [line({ sentence: "수아 씨, 안녕하세요", translation: "Olá, Sua" })],
      tip: null,
      words: [card("안녕하세요", "olá")],
      writing: null,
    };

    expect(
      listUnshownLines({ content, inputs: { ...PLACE, firstLesson: 2, targetLanguage: "ko" } }),
    ).toStrictEqual([]);
  });
});

function listUncovered(text: string, shown: string[], names: string[] = []) {
  return listUnshownForms({ line: text, names, shown });
}

describe(listUnshownForms, () => {
  it("covers scripts without spaces, names with an ending, and never a piece of another word", () => {
    expect(listUncovered("わたしは ゆきです", ["わたしは", "です"], ["ゆき"])).toStrictEqual([]);
    expect(listUncovered("我喝茶", ["我", "茶"])).toStrictEqual(["喝"]);
    expect(listUncovered("저는 유나예요", ["저는", "예요"], ["유나"])).toStrictEqual([]);
    expect(listUncovered("Ich bin nicht müde", ["ich", "bin", "müde"])).toStrictEqual(["nicht"]);
  });
});

describe("a beginner's wrong options", () => {
  it("come only from shown words, never the ones the writer says are right or another form of the answer", () => {
    const content = thirdLesson();

    const lesson = cleanWrittenLanguageLesson({
      content: {
        ...content,
        moments: content.moments?.map((moment) => ({ ...moment, alsoRight: ["Wie geht’s?"] })),
        words: [...content.words, card("guten Tag", "boa tarde")],
      },
      inputs: { ...PLACE, writerInput: { ...THIRD, chapterWords: ["Tschüss"] } },
    });

    const shown = new Set(
      ["Guten", "Morgen", "Wie", "geht’s", "gut", "danke", "Tag", "Tschüss"].map((word) =>
        word.toLowerCase(),
      ),
    );

    const [morning, fine] = lesson?.sentences ?? [];

    expect(lesson?.moments?.[0]?.distractors).toStrictEqual(["gut", "danke", "guten Tag"]);

    for (const { distractors } of [
      morning,
      fine,
      ...(lesson?.conversation?.turns ?? []).map((turn) => turn.reply),
    ].flatMap((row) => row ?? [])) {
      expect(distractors.length).toBeGreaterThan(0);
      expect(distractors.filter((tile) => !shown.has(tile.toLowerCase()))).toStrictEqual([]);
    }

    expect(morning?.distractors.map((tile) => tile.toLowerCase())).not.toContain("gut");
  });

  it("keep a Japanese name and its ending in one tile, as the lesson's lines do", () => {
    const lesson = cleanWrittenLanguageLesson({
      content: thirdLesson({
        conversation: null,
        moments: [],
        names: null,
        sentences: [
          line({ sentence: "さとうです", translation: "Sou Sato" }),
          line({ sentence: "こんにちは、 たなかさん", translation: "Olá, Tanaka" }),
        ],
        tip: { steps: [tipStep("さとうです"), tipStep("こんにちは")], title: "Quem é você" },
        words: [card("さとうです", "sou Sato"), card("こんにちは", "olá")],
        writing: null,
      }),
      inputs: { ...PLACE, targetLanguage: "ja", writerInput: THIRD },
    });

    expect(lesson?.sentences.at(-1)?.distractors).toStrictEqual(["さとうです"]);
  });
});
