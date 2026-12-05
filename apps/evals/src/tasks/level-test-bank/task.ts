import { COMPARISON_TRADES } from "@/lib/comparisons/trade-defaults";
import { type Task } from "@/lib/types";
import {
  checkLevelTestQuestions,
  findLevelTestQuestionProblem,
} from "@zoonk/ai/tasks/language/check-level-test-questions";
import {
  type LevelTestQuestion,
  generateLevelTestBank,
} from "@zoonk/ai/tasks/language/level-test-bank";
import { readCriteria } from "../plain-language-criterion";
import { LEVEL_TEST_BANK_SCORE_CATEGORIES } from "./score-categories";
import { checkLevelTestBank, scoreLevelTestBank } from "./scorer";
import { type LevelTestBankEvalInput, TEST_CASES } from "./test-cases";

/** A few per level and skill, so a judge reads every level of a bank side by side. */
const QUESTIONS_PER_SKILL = 2;

async function generateBank({ productionCheck, ...input }: LevelTestBankEvalInput) {
  const generated = await generateLevelTestBank({
    ...input,
    questionsPerSkill: QUESTIONS_PER_SKILL,
  });

  if (!productionCheck) {
    return generated;
  }

  const kept = await Promise.all(
    [...Map.groupBy(generated.data.questions, (question) => question.level).values()].map(
      async (questions) => {
        const { data } = await checkLevelTestQuestions({
          learnerLanguage: input.learnerLanguage,
          questions,
          targetLanguage: input.targetLanguage,
        });

        return questions.filter(
          (question, index) =>
            !findLevelTestQuestionProblem({ check: data.checks[index] ?? null, question }),
        );
      },
    ),
  );

  return { ...generated, data: { questions: kept.flat() } };
}

export const levelTestBankTask: Task<LevelTestBankEvalInput, { questions: LevelTestQuestion[] }> = {
  codeChecks: checkLevelTestBank,
  criteria: readCriteria(LEVEL_TEST_BANK_SCORE_CATEGORIES),
  description:
    "Write the placement test bank's questions for a language pair, 2 reading and 2 listening per level from A1 to C2 (the bank holds 12 of each, written by the same prompt): code checks, then a judge",
  generate: generateBank,
  id: "level-test-bank",
  name: "Level test bank",
  priorities: {
    comparison: {
      criteria: { answers: "counts", calibration: "counts", language: "counts" },
      preference: "canBlock",
      trade: COMPARISON_TRADES.shared,
      weights: { answers: 3 },
    },
    distribution: "shared",
    first: "quality",
    reads: "A learner takes the placement test",
    reason: "One bank per language pair places every learner of the pair",
    waits: "Prepared ahead in a workflow, before a learner needs it",
  },
  requiresAnswerKeyCheck: true,
  score: scoreLevelTestBank,
  scoreCategories: LEVEL_TEST_BANK_SCORE_CATEGORIES,
  testCases: TEST_CASES,
};
