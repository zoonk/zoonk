import { summarizeChecks } from "@/lib/score";
import { type Task, type TaskCodeChecks } from "@/lib/types";
import {
  type MatchOpeningSkillsParams,
  matchOpeningSkills,
} from "@zoonk/ai/tasks/brands/match-opening-skills";
import { type MatchOpeningSkillsExpected, TEST_CASES } from "./test-cases";

type MatchedLines = { lines: number[][] };

const checkMatches: TaskCodeChecks<MatchOpeningSkillsExpected> = ({ output, testCase }) => {
  const { lines } = JSON.parse(output) as MatchedLines;
  const { lines: asked, skills } = testCase.userInput as MatchOpeningSkillsParams;
  const toNames = (places: readonly number[]) => places.map((place) => skills[place]?.name);

  return summarizeChecks(
    (testCase.expected ?? []).flatMap(({ may = [], must = [] }, index) => {
      const named = lines[index] ?? [];
      const wrong = named.filter((skill) => ![...may, ...must].includes(skill));
      const lost = must.filter((skill) => !named.includes(skill));

      return [
        {
          passed: wrong.length === 0,
          problem: `"${asked[index]}" is wrongly met by ${toNames(wrong).join(", ")}`,
        },
        {
          passed: lost.length < Math.max(1, must.length),
          problem: `"${asked[index]}" lost its skill`,
        },
      ];
    }),
  );
};

export const matchOpeningSkillsTask: Task<
  MatchOpeningSkillsParams,
  MatchedLines,
  MatchOpeningSkillsExpected
> = {
  codeChecks: checkMatches,
  description: "Say which of a job's skills are what each line of its posting asks for",
  generate: matchOpeningSkills,
  id: "match-opening-skills",
  name: "Match a job's requirements to its skills",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Everyone who opens the job, as a check beside what they already learned",
    reason:
      "A wrong match tells someone they have what they don't, and one short call covers a job",
    waits: "Nobody: the person is in the job's first lesson",
  },
  testCases: TEST_CASES,
};
