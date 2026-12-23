import { type TestCase } from "@/lib/types";
import { findPlainTextProblems } from "@zoonk/ai/tasks/language/learner-text";
import { type LevelTestQuestion } from "@zoonk/ai/tasks/language/level-test-bank";
import {
  LEVEL_TEST_LEVELS,
  LEVEL_TEST_PASSAGE_WORDS,
  LEVEL_TEST_SKILLS,
} from "@zoonk/ai/tasks/language/level-test-levels";
import { countWords } from "@zoonk/utils/string";
import { reviewedFinding } from "./reviewed-questions";

const OPTIONS_PER_QUESTION = 4;

function checkQuestion({
  question,
  index,
  userInput,
}: {
  question: LevelTestQuestion;
  index: number;
  userInput: TestCase["userInput"];
}) {
  const { answerIndex, level, options, passage, skill } = question;
  const { max, min } = LEVEL_TEST_PASSAGE_WORDS[level][skill];
  const words = countWords(passage);
  const itemLocator = `questions[${index}]`;
  const label = `${itemLocator} (${level} ${skill})`;

  const problems = [
    options.length !== OPTIONS_PER_QUESTION &&
      `${label}: ${options.length} options instead of ${OPTIONS_PER_QUESTION}.`,
    new Set(options.map((option) => option.trim())).size !== options.length &&
      `${label}: two options are the same.`,
    ...findPlainTextProblems(question).map((problem) => `${label}: ${problem}`),
    (!Number.isInteger(answerIndex) || answerIndex < 0 || answerIndex >= options.length) &&
      `${label}: answer index ${answerIndex} is out of range.`,
    words < min && `${label}: the text has ${words} words, under ${min}.`,
    words > max && `${label}: the text has ${words} words, over ${max}.`,
  ].filter((problem) => typeof problem === "string");

  const finding = reviewedFinding({ itemLocator, question, userInput });

  return { finding, itemLocator, problems, question };
}

export function checkLevelTestBank({ output, testCase }: { output: string; testCase: TestCase }) {
  const bank = JSON.parse(output) as { questions: LevelTestQuestion[] };

  const questions = bank.questions.map((question, index) =>
    checkQuestion({ index, question, userInput: testCase.userInput }),
  );

  const groups = LEVEL_TEST_LEVELS.flatMap((level) =>
    LEVEL_TEST_SKILLS.map((skill) => {
      const group = questions.filter(
        ({ question }) => question.level === level && question.skill === skill,
      );

      return group.length > 0
        ? group.flatMap(({ finding, problems }) =>
            finding ? [...problems, finding.problem] : problems,
          )
        : [`${level} ${skill}: no questions.`];
    }),
  );

  const findings = questions.flatMap(({ finding }) => finding ?? []);
  const problems = groups.flat();
  const criteria = new Set(findings.map((finding) => finding.criterion));

  if (problems.length > findings.length) {
    criteria.add("calibration");
  }

  return {
    blockingProblems: questions.length === 0 ? ["No placement question passed its check."] : [],
    criteria: [...criteria],
    keyFlawLocators: questions.map(({ itemLocator }) => itemLocator),
    keySolveOutput: JSON.stringify({
      ...bank,
      questions: questions.map(({ itemLocator, question }) => ({ ...question, itemLocator })),
    }),
    passed: groups.filter((group) => group.length === 0).length,
    problems,
    total: groups.length,
  };
}
