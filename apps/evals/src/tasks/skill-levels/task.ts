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

const scoreSkillLevels: TaskScorer<SkillLevelsExpected> = ({ output, testCase }) => {
  // Outputs saved before the task named modes have none.
  const tags = JSON.parse(output) as Pick<SkillTags, "levels"> & Partial<SkillTags>;
  const expected = testCase.expected;

  if (!expected || Object.keys(expected.levels).length === 0) {
    return createFixedScore({ conclusion: "Invalid output", score: MIN_SCORE });
  }

  const levels = checkLabels({
    expected: expected.levels,
    given: new Map(tags.levels.map((skill) => [skill.id, skill.level])),
    name: "Levels",
  });

  const modes = checkLabels({
    expected: expected.modes,
    given: new Map((tags.modes ?? []).map((skill) => [skill.id, skill.mode])),
    name: "Modes",
  });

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
