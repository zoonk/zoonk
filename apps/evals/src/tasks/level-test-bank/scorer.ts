import { scoreWithCodeChecks } from "@/lib/code-checked-score";
import { type TaskScoreResult, type TaskScorer, type TestCase } from "@/lib/types";
import { findPlainTextProblems } from "@zoonk/ai/tasks/language/learner-text";
import { type LevelTestQuestion } from "@zoonk/ai/tasks/language/level-test-bank";
import {
  LEVEL_TEST_LEVELS,
  LEVEL_TEST_PASSAGE_WORDS,
  LEVEL_TEST_SKILLS,
} from "@zoonk/ai/tasks/language/level-test-levels";
import { countWords } from "@zoonk/utils/string";
import { type Finding, reviewedFinding } from "./reviewed-questions";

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
    findings,
    judgedOutput: JSON.stringify({
      ...bank,
      questions: questions.map(({ itemLocator, question }) => ({ ...question, itemLocator })),
    }),
    keyFlawLocators: questions.map(({ itemLocator }) => itemLocator),
    passed: groups.filter((group) => group.length === 0).length,
    problems,
    total: groups.length,
  };
}

function applyFindings(judged: TaskScoreResult, findings: Finding[]): TaskScoreResult {
  const problems = [
    ...(judged.problems ?? []),
    ...findings.map(({ criterion, problem, severity }) => ({ criterion, problem, severity })),
  ];

  const flaws = new Map((judged.keyFlaws ?? []).map((flaw) => [flaw.itemLocator, flaw]));

  for (const { keyFlaw } of findings) {
    if (keyFlaw) {
      flaws.set(keyFlaw.itemLocator, keyFlaw);
    }
  }

  const major = problems.filter(({ severity }) => severity === "major");
  const wrongKey = flaws.size > 0 || major.some(({ criterion }) => criterion === "answers");
  const ceiling = Math.min(wrongKey ? 4 : 10, major.length > 0 ? 5 : 10);

  return {
    ...judged,
    itemsScored: Math.max(judged.itemsScored ?? 0, flaws.size),
    keyFlaws: [...flaws.values()],
    problems,
    score: judged.score === null ? null : Math.min(judged.score, ceiling),
  };
}

export const scoreLevelTestBank: TaskScorer = async ({ criteria, output, testCase }) => {
  const checks = checkLevelTestBank({ output, testCase });
  const judged = await scoreWithCodeChecks({ check: () => checks, criteria, output, testCase });

  return applyFindings(judged, checks.findings);
};
