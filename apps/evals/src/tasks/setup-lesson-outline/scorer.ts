import { getTestCaseLanguage } from "@/lib/case-languages";
import { createFixedScore } from "@/lib/score";
import { type TaskScorer } from "@/lib/types";
import { findVerbFormProblems } from "@/lib/verb-form";
import { countScreenCharacters } from "@zoonk/ai/tasks/_utils/screen-length";
import { SETUP_LENGTHS } from "@zoonk/ai/tasks/curriculum/setup-lesson-outline";
import { countWords } from "@zoonk/utils/string";

export type SetupLessonOutlineExpected = { device: string; tool: string };

type SetupOutline = {
  canDo: string;
  description: string;
  estimatedMinutes: number;
  skill: string;
  title: string;
};

const MAX_DESCRIPTION_WORDS = 35;
const MIN_MINUTES = 3;
const MAX_MINUTES = 5;
const MIN_SCORE = 1;
const MAX_SCORE = 10;

function parseOutline(output: string): SetupOutline | null {
  try {
    return JSON.parse(output) as SetupOutline;
  } catch {
    return null;
  }
}

function getProblems({
  expected,
  language,
  outline,
}: {
  expected: SetupLessonOutlineExpected;
  language: string | null;
  outline: SetupOutline;
}): string[] {
  const japanese = language === "ja";

  const count = japanese ? countScreenCharacters : countWords;
  const unit = japanese ? "characters" : "words";
  const skillLimit = SETUP_LENGTHS.skill[unit];
  const actionLimit = SETUP_LENGTHS.canDo[unit];
  const measure = japanese ? "weighted characters" : "words";
  const forms = findVerbFormProblems({ language, texts: [outline.canDo, outline.skill] });

  const tool = new RegExp(expected.tool, "iu");
  const device = new RegExp(expected.device, "iu");

  return [
    !tool.test(outline.title) && `The title "${outline.title}" doesn't name the tool.`,
    !device.test(outline.title) && `The title "${outline.title}" doesn't name the device.`,
    (!tool.test(outline.skill) || count(outline.skill) > skillLimit) &&
      `The skill "${outline.skill}" should name the tool in up to ${skillLimit} ${measure}.`,
    (outline.canDo.trim() === "" || count(outline.canDo) > actionLimit) &&
      `The can-do line "${outline.canDo}" should be up to ${actionLimit} ${measure}.`,
    countWords(outline.description) > MAX_DESCRIPTION_WORDS &&
      `The description runs ${countWords(outline.description)} words; it should be one sentence.`,
    (outline.estimatedMinutes < MIN_MINUTES || outline.estimatedMinutes > MAX_MINUTES) &&
      `The lesson takes ${outline.estimatedMinutes} minutes instead of 3 to 5.`,
    forms.length > 0 && forms.join(" "),
  ].filter((problem) => typeof problem === "string");
}

const RULE_COUNT = 7;

export const scoreSetupLessonOutline: TaskScorer<SetupLessonOutlineExpected> = ({
  output,
  testCase,
}) => {
  const outline = parseOutline(output);

  if (!outline || !testCase.expected) {
    return createFixedScore({ conclusion: "The output isn't a setup outline.", score: MIN_SCORE });
  }

  const problems = getProblems({
    expected: testCase.expected,
    language: getTestCaseLanguage(testCase),
    outline,
  });

  const passRate = (RULE_COUNT - problems.length) / RULE_COUNT;

  return createFixedScore({
    conclusion: problems.length === 0 ? "Every rule passed." : problems.join(" "),
    score: MIN_SCORE + (MAX_SCORE - MIN_SCORE) * passRate,
  });
};
