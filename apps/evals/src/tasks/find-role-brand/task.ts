import { createFixedScore } from "@/lib/score";
import { type Task } from "@/lib/types";
import { type RoleBrandParams, findRoleBrand } from "@zoonk/ai/tasks/research/find-role-brand";
import { TEST_CASES } from "./test-cases";

type Output = { website: string | null };

export const findRoleBrandTask: Task<RoleBrandParams, Output, { domain: string | null }> = {
  description:
    "Find an employer or school's own site only when the name and location identify one.",
  generate: findRoleBrand,
  id: "find-role-brand",
  name: "Find a company or school",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "The website reader and every person with the same employer or school",
    reason: "A wrong link attributes a job to the wrong company",
    waits: "Nobody waits for a match",
  },
  score: ({ output, testCase }) => {
    const { website } = JSON.parse(output) as Output;
    const got = website ? new URL(website).hostname.replace(/^www\./u, "") : null;
    const expected = testCase.expected?.domain;

    if (got === expected) {
      return createFixedScore({ conclusion: got ?? "Correctly empty", score: 10 });
    }

    return got
      ? createFixedScore({ conclusion: `Wrong domain: ${got}`, score: 1 })
      : createFixedScore({ conclusion: "Missed", score: 6 });
  },
  testCases: TEST_CASES,
};
