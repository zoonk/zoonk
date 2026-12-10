import "server-only";
import { getAppLocale } from "@/i18n/locale";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExampleExam } from "@/lib/public/examples/exams";
import {
  type WritingPrompt,
  type WritingResult,
  readWritingPrompt,
} from "@zoonk/core/exams/essays/writing-contract";
import { getExtracted } from "next-intl/server";

/** One criterion's comment, as its card in the result shows it: the passage and what would help. */
export type DemoCriterionCard = {
  example: string;
  id: string;
  name: string;
  quote: string;
  text: string;
  title: string;
};

/** An essay on an exam that has one, graded by level on each criterion, as a rewrite comes back. */
export type DemoWritingStory = {
  cards: readonly DemoCriterionCard[];
  exam: string;
  grade: WritingResult;
  prompt: WritingPrompt;
  text: string;
};

export async function getWritingStory(): Promise<DemoWritingStory> {
  const [t, locale, goals] = await Promise.all([
    getExtracted("marketing"),
    getAppLocale(),
    getExampleGoals(),
  ]);

  const exam = getExampleExam({ firstGoal: goals["exam-prep"], locale, part: "essay" });

  const criterion = {
    answer: t({
      description: "A criterion an example essay is graded on, on a public page.",
      message: "Answers the question",
    }),
    arguments: t({
      description: "A criterion an example essay is graded on, on a public page.",
      message: "Arguments and evidence",
    }),
    language: t({
      description:
        "[writing-criterion] A criterion an example essay is graded on, on a public page: how well the language is used.",
      id: "exampleEssayCriterionLanguage",
      message: "Language",
    }),
    structure: t({
      description: "A criterion an example essay is graded on, on a public page.",
      message: "Structure",
    }),
  };

  const opening = t({
    description:
      "Part of an example essay on a public page about writing feedback. Write it naturally in your language: it's an essay a student in your country would write.",
    message:
      "Cities should close their centers to cars. Streets without traffic are safer and quieter, and people walk and stay longer.",
  });

  const evidence = t({
    description:
      "Part of an example essay on a public page about writing feedback. Write it naturally in your language: it's an essay a student in your country would write.",
    message: "Some shop owners are afraid of losing customers, but this is not really a problem.",
  });

  const closing = t({
    description:
      "Part of an example essay on a public page about writing feedback. Write it naturally in your language: it's an essay a student in your country would write.",
    message:
      "To make the change fair, buses should run more often, and people who need a car to get around should still be able to drive in.",
  });

  const text = [opening, evidence, closing].join("\n\n");

  const cards: DemoCriterionCard[] = [
    {
      example: t({
        description: "A suggestion on an example essay on a public page about writing feedback.",
        message: "Name a city that closed its center to cars, and say what happened to its shops.",
      }),
      id: "arguments",
      name: criterion.arguments,
      quote: evidence,
      text: t({
        description: "A comment on an example essay on a public page about writing feedback.",
        message:
          "This answers the strongest objection with an opinion. Give a reason or a fact that shows it.",
      }),
      title: t({
        description: "The title of a comment on an example essay, on a public page.",
        message: "Back up your answer to the objection",
      }),
    },
    {
      example: t({
        description: "A suggestion on an example essay on a public page about writing feedback.",
        message: "Start with “Closing the center brings three changes:” and name them.",
      }),
      id: "structure",
      name: criterion.structure,
      quote: opening,
      text: t({
        description: "A comment on an example essay on a public page about writing feedback.",
        message: "Your opening states the thesis. Say how the essay will argue it, too.",
      }),
      title: t({
        description: "The title of a comment on an example essay, on a public page.",
        message: "Say where the essay is going",
      }),
    },
    {
      example: t({
        description: "A suggestion on an example essay on a public page about writing feedback.",
        message:
          "Swap “people who need a car to get around” for “residents with reduced mobility”.",
      }),
      id: "language",
      name: criterion.language,
      quote: closing,
      text: t({
        description: "A comment on an example essay on a public page about writing feedback.",
        message: "Clear and correct. A more precise word in places would read more formally.",
      }),
      title: t({
        description: "The title of a comment on an example essay, on a public page.",
        message: "Choose the precise word",
      }),
    },
  ];

  const [focus] = cards;

  const grade: WritingResult = {
    criteria: [
      { comment: "", id: "answer", level: "complete", name: criterion.answer, quote: null },
      ...cards.map((card) => ({
        comment: card.text,
        id: card.id,
        level: card.id === "arguments" ? ("partial" as const) : ("strong" as const),
        name: card.name,
        quote: card.quote,
      })),
    ],
    errors: [],
    ignoredFrom: null,
    kind: "levels",
    nextStep: focus
      ? {
          criterionId: focus.id,
          example: focus.example,
          kind: "criterion",
          quote: focus.quote,
          text: focus.text,
          title: focus.title,
        }
      : null,
    progress: { fixed: ["structure"], persists: [] },
    zeroReason: null,
  };

  const prompt: WritingPrompt = readWritingPrompt({
    criteria: grade.criteria.map(({ id, name }) => ({ id, name, points: null })),
    keySource: "practiceKey",
    lines: null,
    minimumWords: 0,
    points: null,
    taskKey: "demo",
    title: t({
      description: "The question of an example essay on a public page about writing feedback.",
      message: "Should cities close their centers to cars?",
    }),
    unit: "answer",
  });

  return { cards, exam: exam.label, grade, prompt, text };
}
