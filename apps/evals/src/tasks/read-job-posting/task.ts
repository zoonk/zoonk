import { summarizeChecks } from "@/lib/score";
import { type Task, type TaskCodeChecks } from "@/lib/types";
import { usesAny } from "@/lib/words";
import {
  type ReadJobPosting,
  type ReadJobPostingParams,
  readJobPosting,
} from "@zoonk/ai/tasks/brands/read-job-posting";
import { isSameList } from "@zoonk/utils/same-list";
import { type ReadJobPostingExpected, TEST_CASES } from "./test-cases";

function checkLines({
  expected,
  reading,
}: {
  expected: ReadJobPostingExpected;
  reading: ReadJobPosting;
}) {
  const words = reading.lines.map(({ text }) => text).join("\n");

  return [
    ...Object.entries(expected.lines ?? {}).flatMap(([section, starts]) =>
      starts.map((start) => {
        const line = reading.lines.find(({ text }) => text.includes(start));

        return {
          passed: line?.section === section,
          problem: `"${start}" is ${line ? `in ${line.section}` : "missing"}, not in ${section}`,
        };
      }),
    ),
    ...(expected.absent ?? []).map((word) => ({
      passed: !usesAny(words, [word]),
      problem: `Shows "${word}"`,
    })),
  ];
}

function checkKnown({
  expected,
  reading,
}: {
  expected: ReadJobPostingExpected;
  reading: ReadJobPosting;
}) {
  const known = reading.applicantsKnow ?? "";

  return [
    ...(expected.applicantsKnow === undefined
      ? []
      : [
          {
            passed: expected.applicantsKnow
              ? usesAny(known, expected.applicantsKnow)
              : known === "",
            problem: `Says applicants already know "${reading.applicantsKnow}"`,
          },
        ]),
    ...(expected.unknown ?? []).map((word) => ({
      passed: !usesAny(known, [word]),
      problem: `Says applicants already know "${word}"`,
    })),
  ];
}

const checkReading: TaskCodeChecks<ReadJobPostingExpected> = ({ output, testCase }) => {
  const reading = JSON.parse(output) as ReadJobPosting;
  const expected = testCase.expected ?? { title: null };

  return summarizeChecks([
    { passed: reading.title === expected.title, problem: `Read the title as "${reading.title}"` },
    ...(["place", "language"] as const).flatMap((field) =>
      expected[field] === undefined
        ? []
        : [
            {
              passed: reading[field] === expected[field],
              problem: `Read the ${field} as "${reading[field]}"`,
            },
          ],
    ),
    ...(expected.products
      ? [
          {
            passed: isSameList(reading.products, expected.products),
            problem: `Read the products as "${reading.products.join(", ")}"`,
          },
        ]
      : []),
    ...Object.entries(expected.facts ?? {}).map(([fact, value]) => ({
      passed: Object.entries(reading.facts).some(([name, read]) => name === fact && read === value),
      problem: `Read ${fact} as "${Object.entries(reading.facts).find(([name]) => name === fact)?.[1]}"`,
    })),
    ...checkLines({ expected, reading }),
    ...checkKnown({ expected, reading }),
  ]);
};

const CRITERIA = [
  {
    expectations:
      "Read the page, then only the lines. Notice something the page says about the job that no line has, a line under a section where nobody would look for it, a heading or a piece of the website shown as a line, and a person's name or number.",
    id: "saysEverything",
    label: "Says everything the posting says",
  },
  {
    expectations:
      "Read only `applicantsKnow`, as someone who has to write lessons for whoever applies. Notice something the page doesn't require and the sentence says they have (a plus, something taught there, what such jobs usually ask), a requirement that's missing or put lower or higher than the page puts it, and a duty of the job taken for something they can already do, and one that says a language they speak or who the person is. It has to be null when the page lets anyone start.",
    id: "startsRight",
    label: "Says where applicants start",
  },
];

export const readJobPostingTask: Task<
  ReadJobPostingParams,
  ReadJobPosting,
  ReadJobPostingExpected
> = {
  codeChecks: checkReading,
  criteria: CRITERIA,
  description: "Say whether a company's page is one open job, and sort its own lines and facts",
  generate: readJobPosting,
  id: "read-job-posting",
  name: "Read a job posting",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Everyone who opens the job, and the company",
    reason: "Read once for each posting, and shown under the company's name",
    waits: "Nobody: a company's jobs page is read once a day",
  },
  testCases: TEST_CASES,
};
