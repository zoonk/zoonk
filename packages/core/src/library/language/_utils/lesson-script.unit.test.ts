import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { describe, expect, it } from "vitest";
import { languageConversation, languageLessonDraft } from "../_test-utils/language-lesson-draft";
import { buildLanguageActivities } from "./language-lesson-activities";
import { listLessonScriptProblems } from "./lesson-script";

function serbianLesson(overrides: Partial<LanguageLessonContent> = {}): LanguageLessonContent {
  return {
    conversation: null,
    description: "Pergunte quanto é o aluguel",
    patternTable: null,
    practice: [
      {
        answer: "је",
        distractors: ["су", "си"],
        feedback: "Uz „kirija” ide „је”.",
        question: null,
        template: "Колико [BLANK] кирија?",
      },
    ],
    sentences: [
      {
        distractors: ["су"],
        explanation: "Pitanje o ceni.",
        romanization: null,
        sentence: "Колико је кирија? То је кирија",
        speakingPrompt: null,
        translation: "Quanto é o aluguel?",
        translationDistractors: ["são"],
      },
    ],
    summary: ["Perguntar o aluguel"],
    tip: {
      steps: [
        {
          marks: [],
          mistake: null,
          romanization: null,
          sentence: "Колико кошта?",
          text: "",
          translation: "Quanto custa?",
        },
      ],
      title: "",
    },
    words: [
      {
        distractors: ["депозит"],
        note: null,
        pronunciation: "ki-ri-ja",
        romanization: null,
        tip: null,
        translation: "o aluguel",
        word: "кирија",
      },
    ],
    writing: {
      answers: ["Колико је кирија?"],
      keyPoints: ["Pergunta o aluguel"],
      prompt: "Pergunte",
    },
    ...overrides,
  };
}

describe(listLessonScriptProblems, () => {
  it("finds nothing in a Serbian lesson written in Cyrillic, with a repeated word", () => {
    expect(
      listLessonScriptProblems({ content: serbianLesson(), targetLanguage: "sr" }),
    ).toStrictEqual([]);
  });

  it("names a Latin word in a Serbian distractor", () => {
    const [word] = serbianLesson().words;

    const problems = listLessonScriptProblems({
      content: serbianLesson({ words: [{ ...word!, distractors: ["depozit"] }] }),
      targetLanguage: "sr",
    });

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('"depozit"');
  });

  it("names two choices of one screen that read the same in Latin", () => {
    const [item] = serbianLesson().practice;

    const problems = listLessonScriptProblems({
      content: serbianLesson({
        practice: [{ ...item!, answer: "инјекција", distractors: ["ињекција"] }],
      }),
      targetLanguage: "sr",
    });

    expect(problems[0]).toContain('"инјекција" and "ињекција"');
  });

  it("checks nothing for a language written in one script", () => {
    expect(
      listLessonScriptProblems({ content: languageLessonDraft(), targetLanguage: "en" }),
    ).toStrictEqual([]);
  });

  it("leaves out a Serbian conversation written in Latin letters", () => {
    const conversation = languageConversation();
    conversation.turns[0]!.them.text = "Ja сам из Бразила";

    const built = buildLanguageActivities({
      content: { conversation, patternTable: null },
      targetLanguage: "sr",
    });

    expect(
      listLessonScriptProblems({ content: serbianLesson({ conversation }), targetLanguage: "sr" }),
    ).toStrictEqual([]);

    expect(built.conversation.content).toBeNull();
    expect(built.conversation.issues.join(" ")).toContain('"Ja"');
  });
});
