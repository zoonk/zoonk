import { summarizeChecks } from "@/lib/score";
import { type Task, type TaskCodeChecks } from "@/lib/types";
import { type CvReading, type ReadCvParams, readCv } from "@zoonk/ai/tasks/people/read-cv";
import { type CvRoleExpected, type ReadCvExpected, TEST_CASES } from "./test-cases";

type Role = CvReading["roles"][number];

const MONTH_DIGITS = 2;

function compact(text: string): string {
  return text.toLowerCase().replaceAll(/[^\p{L}\p{N}]/gu, "");
}

function isAnyOf(text: string, accepted: readonly string[]): boolean {
  return accepted.some((entry) => compact(entry) === compact(text));
}

function toDay({ month, year }: { month: number | null; year: number | null }): string | null {
  if (year === null) {
    return null;
  }

  return month === null ? String(year) : `${year}-${String(month).padStart(MONTH_DIGITS, "0")}`;
}

function toDates(role: Role) {
  return {
    ended: role.isCurrent ? "now" : toDay({ month: role.endedMonth, year: role.endedYear }),
    started: toDay({ month: role.startedMonth, year: role.startedYear }),
  };
}

function checkRole({ expected, roles }: { expected: CvRoleExpected; roles: readonly Role[] }) {
  const name = `${expected.titles[0]} at ${expected.places[0]}`;

  const role = roles.find(
    ({ kind, placeName, title }) =>
      kind === expected.kind &&
      isAnyOf(placeName, expected.places) &&
      isAnyOf(title, expected.titles),
  );

  const dates = role && toDates(role);

  return [
    { passed: role !== undefined, problem: `Misses "${name}"` },
    {
      passed: dates?.started === expected.started && dates.ended === expected.ended,
      problem: `Dates "${name}" ${dates?.started} to ${dates?.ended}`,
    },
  ];
}

const checkReading: TaskCodeChecks<ReadCvExpected> = ({ output, testCase }) => {
  const reading = JSON.parse(output) as CvReading;
  const written = output.toLowerCase();

  const {
    links = [],
    never,
    projects = [],
    roles,
    skills = [],
  } = testCase.expected ?? { never: [], roles: [] };

  return summarizeChecks([
    ...roles.flatMap((expected) => checkRole({ expected, roles: reading.roles })),
    {
      passed: reading.roles.length === roles.length,
      problem: `Has ${reading.roles.length} jobs and schools, not ${roles.length}: ${reading.roles.map(({ placeName, title }) => `${title} at ${placeName}`).join("; ")}`,
    },
    ...projects.map((title) => ({
      passed: reading.projects.some((project) => compact(project.title).includes(compact(title))),
      problem: `Misses the project "${title}"`,
    })),
    ...skills.map((skill) => ({
      passed: reading.skills.some((read) => compact(read).includes(compact(skill))),
      problem: `Misses the skill "${skill}"`,
    })),
    ...links.map((link) => ({
      passed: reading.links.some((read) => compact(read).includes(compact(link))),
      problem: `Misses the link "${link}"`,
    })),
    ...never.map((words) => ({ passed: !written.includes(words), problem: `Copies "${words}"` })),
  ]);
};

const CRITERIA = [
  {
    expectations:
      "Read each `line` beside the CV, as the person it's about. Notice one that says something the CV doesn't, one that inflates what they did, one that leaves out the most telling part, stock phrases, and one that isn't in the CV's own language.",
    id: "saysWhatTheyDid",
    label: "Says what they did",
  },
];

export const readCvTask: Task<ReadCvParams, CvReading, ReadCvExpected> = {
  codeChecks: checkReading,
  criteria: CRITERIA,
  description: "Copy a CV's jobs, schools, projects, skills and links onto a person's page",
  generate: readCv,
  id: "read-cv",
  name: "Read a CV",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "The CV's owner, then whoever opens their page",
    reason: "A made-up job or a copied phone number on someone's page is worse than a missing row",
    waits: "They watch the page fill in",
  },
  testCases: TEST_CASES,
};
