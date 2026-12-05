import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import {
  type SkillLevel,
  type SkillLevelsParams,
  type SkillMainMode,
  type SkillMode,
  classifySkillLevels,
} from "@zoonk/ai/tasks/language/skill-levels";
import { type CefrLevel } from "@zoonk/utils/cefr";
import { TEST_CASES } from "./test-cases";

export type SkillLevelsExpected = {
  levels: Record<string, CefrLevel>;
  modes: Record<string, SkillMainMode>;
};

type SkillTags = { levels: SkillLevel[]; modes: SkillMode[] };

const MIN_SCORE = 6;
const SCORE_RANGE = 4;

function parseTags(
  output: string,
): { levels: Map<string, string>; modes: Map<string, string> } | null {
  try {
    const parsed = JSON.parse(output) as Partial<SkillTags>;

    return {
      levels: new Map((parsed.levels ?? []).map((skill) => [skill.id, skill.level])),
      modes: new Map((parsed.modes ?? []).map((skill) => [skill.id, skill.mode])),
    };
  } catch {
    return null;
  }
}

function checkLabels({
  expected,
  given,
  name,
}: {
  expected: Record<string, string>;
  given: ReadonlyMap<string, string>;
  name: string;
}) {
  const labeled = Object.entries(expected);
  const wrong = labeled.filter(([id, label]) => given.get(id) !== label);

  const misses = wrong
    .map(([id, label]) => `${id} (${given.get(id) ?? "none"}, expected ${label})`)
    .join(", ");

  return {
    right: labeled.length - wrong.length,
    summary: `${name} ${labeled.length - wrong.length}/${labeled.length} right${misses ? `. Wrong: ${misses}` : ""}`,
    total: labeled.length,
  };
}

/**
 * Scores the labeled skills' levels and modes together, each label one point; a skill the model
 * left untagged counts as wrong. The conclusion reports levels and modes apart, so level accuracy
 * reads as it did before modes were asked.
 */
const scoreSkillLevels: TaskScorer<SkillLevelsExpected> = ({ output, testCase }) => {
  const tags = parseTags(output);
  const expected = testCase.expected;

  if (!tags || !expected || Object.keys(expected.levels).length === 0) {
    return createFixedScore({ conclusion: "Invalid output", score: MIN_SCORE });
  }

  const levels = checkLabels({ expected: expected.levels, given: tags.levels, name: "Levels" });
  const modes = checkLabels({ expected: expected.modes, given: tags.modes, name: "Modes" });

  return createFixedScore({
    conclusion: `${levels.summary}. ${modes.summary}`,
    score: MIN_SCORE + (SCORE_RANGE * (levels.right + modes.right)) / (levels.total + modes.total),
  });
};

export const skillLevelsTask: Task<
  Omit<SkillLevelsParams, "model">,
  SkillTags,
  SkillLevelsExpected
> = {
  description:
    "Place each language skill at the lower or upper level of its CEFR band and name its main mode",
  generate: classifySkillLevels,
  id: "skill-levels",
  name: "Skill levels",
  priorities: {
    distribution: "shared",
    first: "cost",
    reads: "Code tags language skills with levels and main modes",
    reason: "Code checks the tag; the cheapest that placed as well as top models",
    waits: "Nobody: after a goal build or in a daily sweep",
  },
  score: scoreSkillLevels,
  testCases: TEST_CASES,
};
