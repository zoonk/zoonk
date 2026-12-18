import { scoreWithCodeChecks } from "@/lib/code-checked-score";
import { type Criterion, type TaskCodeChecks, type TaskScorer } from "@/lib/types";
import { type LanguageLessonActivities } from "@zoonk/ai/tasks/language/language-lesson";
import { cleanLanguageActivities } from "@zoonk/core/library/language/_utils/clean-language-lesson";
import { listDroppedLanguageActivities } from "@zoonk/core/library/language/_utils/language-lesson-activities";
import { CONVERSATION_CRITERION } from "../language-lesson/criteria";
import {
  type LanguageLessonActivitiesExpected,
  type LanguageLessonActivitiesInput,
} from "./test-cases";

const TEMPLATES = ["conversation", "patternTable"] as const;

export const LANGUAGE_LESSON_ACTIVITIES_CRITERIA: Criterion[] = [
  {
    expectations: `Every target-language line, reply and form is grammatical, natural and in the requested variant, and every translation has exactly its meaning. Explanations say only true things. In a table, every model and answer form is right for its row. Score at most 5 for a wrong form, a wrong translation or a false reason.`,
    id: "accuracy",
    label: "Accuracy",
  },
  {
    expectations: `The screens build on this lesson as it stands: its words, sentences and tip, at its level, with the polite or informal form its situation calls for. ${CONVERSATION_CRITERION} A table practices the tip's own set of endings; a filled-in row of a form the tip doesn't show, there to make four rows, is fine. Score at most 6 for a screen that teaches something the lesson didn't or accepts only one of two natural answers.`,
    id: "fitsLesson",
    label: "Fits the lesson",
  },
  {
    expectations: `Text in the learner's language (partner, cue, prompt, explanation, meanings) is short, natural and in that language, and target-language fields hold no learner-language words.`,
    id: "style",
    label: "Language and style",
  },
];

function parseActivities(output: string): LanguageLessonActivities | null {
  try {
    return JSON.parse(output) as LanguageLessonActivities;
  } catch {
    return null;
  }
}

export const checkLanguageLessonActivities: TaskCodeChecks<LanguageLessonActivitiesExpected> = ({
  output,
  testCase,
}) => {
  const input = testCase.userInput as LanguageLessonActivitiesInput;
  const activities = parseActivities(output);

  if (!activities) {
    const problems = ["The output isn't a table and a conversation."];
    return { blockingProblems: problems, judgedOutput: output, passed: 0, problems, total: 1 };
  }

  const misplaced = TEMPLATES.flatMap((template) => {
    const expected = testCase.expected?.[template];
    const written = Boolean(activities[template]);

    if (expected === undefined || expected === written) {
      return [];
    }

    return [
      expected ? `The lesson needs a ${template}.` : `The lesson has no place for a ${template}.`,
    ];
  });

  const dropped = listDroppedLanguageActivities({
    content: cleanLanguageActivities(activities, input.targetLanguage),
    targetLanguage: input.targetLanguage,
  });

  const problems = [...misplaced, ...dropped];

  return {
    judgedOutput: output,
    passed: TEMPLATES.length - Math.min(problems.length, TEMPLATES.length),
    problems,
    total: TEMPLATES.length,
  };
};

export const scoreLanguageLessonActivities: TaskScorer<LanguageLessonActivitiesExpected> = ({
  criteria,
  output,
  testCase,
}) =>
  scoreWithCodeChecks({
    check: (value) => checkLanguageLessonActivities({ output: value, testCase }),
    criteria,
    output,
    testCase,
  });
