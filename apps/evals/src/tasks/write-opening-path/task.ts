import { scoreWithCodeChecks } from "@/lib/code-checked-score";
import { COMPARISON_TRADES } from "@/lib/comparisons/trade-defaults";
import { type Task, type TaskCodeChecks } from "@/lib/types";
import {
  type BrandAnswer,
  findPathFlaws,
  getOpeningLessons,
} from "@zoonk/ai/tasks/brands/brand-answer-rules";
import {
  type WriteOpeningPathParams,
  writeOpeningPath,
} from "@zoonk/ai/tasks/brands/write-opening-path";
import { checkBrandPath } from "../_fixtures/check-brand-path";
import { PLAIN_LANGUAGE_CRITERION } from "../plain-language-criterion";
import { type OpeningPathExpected, TEST_CASES } from "./test-cases";

const checkOpening: TaskCodeChecks<OpeningPathExpected> = (run) => {
  const { cultureLessons } = run.testCase.userInput as WriteOpeningPathParams;
  const words = run.testCase.expected?.interview ?? [];

  return checkBrandPath({
    ...run,
    findFlaws: ({ lessons }) => {
      const last = lessons.at(-1)?.title.toLowerCase() ?? "";

      return [
        ...findPathFlaws({ lessons, ...getOpeningLessons(cultureLessons.length) }),
        ...(words.some((word) => last.includes(word)) ? [] : ["It doesn't end in an interview."]),
      ];
    },
  });
};

const CRITERIA = [
  {
    expectations:
      "Read the lessons in order as someone who applies for this job. Notice a main part of the work the posting names and no lesson practices, a lesson about the job or the industry instead of the work, one that repeats a culture lesson, one that teaches what `applicantsKnow` says they already have, one too hard for someone who starts from zero when it's null, one about what no lesson can give (years, papers, languages, who they are), and an interview that asks about something never practiced.",
    id: "readyForTheJob",
    label: "Gets them ready for the job",
  },
  {
    expectations:
      "Notice a product feature, a tool or a habit the posting and the pages don't show, a promise of a job, an interview or a result, and an interview said to be the company's real questions.",
    id: "trueToPages",
    label: "True to the posting and the pages",
  },
  PLAIN_LANGUAGE_CRITERION,
];

export const writeOpeningPathTask: Task<WriteOpeningPathParams, BrandAnswer, OpeningPathExpected> =
  {
    codeChecks: checkOpening,
    criteria: CRITERIA,
    description: "Write the lessons that prepare someone for one job, ending in an interview",
    generate: writeOpeningPath,
    id: "write-opening-path",
    latencyBudget: { p50: 8, p95: 14 },
    name: "Prepare for a job",
    priorities: {
      comparison: {
        criteria: { plainLanguage: "counts", readyForTheJob: "counts", trueToPages: "counts" },
        preference: "canBlock",
        trade: COMPARISON_TRADES.shared,
        weights: { trueToPages: 3 },
      },
      distribution: "shared",
      first: "quality",
      reads: "Everyone who prepares for this job, and the company",
      reason: "Written once for each job, and every lesson paid for after it follows this list",
      waits: "The first person who prepares for the job watches the titles arrive",
    },
    score: ({ criteria, output, testCase }) =>
      scoreWithCodeChecks({
        check: (value) => checkOpening({ output: value, testCase }),
        criteria,
        output,
        testCase,
      }),
    testCases: TEST_CASES,
  };
