import { scoreWithCodeChecks } from "@/lib/code-checked-score";
import { defineScoreCategories } from "@/lib/score-categories";
import { type TaskCodeChecks, type TaskScorer } from "@/lib/types";
import { type LanguageLessonTip } from "@zoonk/ai/tasks/language/language-lesson";
import { cleanLanguageTip } from "@zoonk/core/library/language/_utils/clean-language-lesson";
import { toMarkedParts } from "@zoonk/core/library/language/_utils/grammar-tip";
import { type LanguageLessonTipInput } from "./test-cases";

export const LANGUAGE_LESSON_TIP_SCORE_CATEGORIES = defineScoreCategories([
  {
    expectations: `Every target-language sentence is grammatical, natural and in the lesson's variant, every translation has exactly its meaning, and every step line says only true things about both languages. A crossed-out mistake is really wrong in the target language and its sentence corrects only that. Score at most 5 for a false rule, a wrong translation, or a crossed-out sentence that is in fact acceptable.`,
    id: "accuracy",
    label: "Accuracy",
    weight: 40,
  },
  {
    expectations: `The steps teach the same pattern and facts as the published tip, including its mistake, and what the practice asks, nothing more; each step says one thing its sentence shows, with the pattern's part marked (for an ending, the whole word that carries it, its line naming the ending), and sentences come from the tip's examples or the lesson where one fits. Score at most 6 for a dropped fact the practice needs, an added rule, or a mark on the wrong words.`,
    id: "sameTip",
    label: "Same tip, as steps",
    weight: 40,
  },
  {
    expectations: `Read on a phone, each step is one short line in the learner's language, in everyday words, that a tired learner takes in at a glance; the sentence, not the line, carries the example. Score at most 6 when a step line runs to two sentences or explains with jargon.`,
    id: "glance",
    label: "Reads at a glance",
    weight: 20,
  },
]);

function parseTip(output: string): LanguageLessonTip | null {
  try {
    return JSON.parse(output) as LanguageLessonTip;
  } catch {
    return null;
  }
}

/** What production cleans away or can't draw: too few steps, a mark not in its sentence, two mistakes. */
export const checkLanguageLessonTip: TaskCodeChecks = ({ output, testCase }) => {
  const input = testCase.userInput as LanguageLessonTipInput;
  const written = parseTip(output);

  if (!written) {
    const problems = ["The output isn't a tip."];
    return { blockingProblems: problems, judgedOutput: output, passed: 0, problems, total: 1 };
  }

  const tip = cleanLanguageTip({
    sameLanguage: input.learnerLanguage === input.targetLanguage,
    targetLanguage: input.targetLanguage,
    tip: written.tip,
  });

  const unmarked = tip.steps.flatMap((step, index) =>
    step.mistake || toMarkedParts(step).some((part) => part.mark)
      ? []
      : [`Step ${index + 1} marks nothing in its sentence.`],
  );

  const problems = [
    ...(tip.steps.length < 2 || tip.steps.length > 3
      ? [`The tip has ${tip.steps.length} steps after cleaning; it needs 2 or 3.`]
      : []),
    ...(written.tip.steps.filter((step) => step.mistake).length > 1
      ? ["More than one step crosses out a mistake."]
      : []),
    ...tip.steps.flatMap((step, index) =>
      step.text.includes("`") ? [`Step ${index + 1}'s line uses backticks.`] : [],
    ),
    ...unmarked,
  ];

  return { judgedOutput: output, passed: 4 - Math.min(problems.length, 4), problems, total: 4 };
};

export const scoreLanguageLessonTip: TaskScorer = ({ output, testCase }) =>
  scoreWithCodeChecks({
    check: (value) => checkLanguageLessonTip({ output: value, testCase }),
    output,
    scoreCategories: LANGUAGE_LESSON_TIP_SCORE_CATEGORIES,
    testCase,
  });
