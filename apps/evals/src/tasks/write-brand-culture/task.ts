import { scoreWithCodeChecks } from "@/lib/code-checked-score";
import { COMPARISON_TRADES } from "@/lib/comparisons/trade-defaults";
import { type Task, type TaskCodeChecks } from "@/lib/types";
import {
  type BrandAnswer,
  CULTURE_LESSONS,
  findPathFlaws,
} from "@zoonk/ai/tasks/brands/brand-answer-rules";
import {
  type WriteBrandCultureParams,
  writeBrandCulture,
} from "@zoonk/ai/tasks/brands/write-brand-culture";
import { type BrandPathExpected, checkBrandPath } from "../_fixtures/check-brand-path";
import { PLAIN_LANGUAGE_CRITERION } from "../plain-language-criterion";
import { TEST_CASES } from "./test-cases";

const checkCulture: TaskCodeChecks<BrandPathExpected> = (run) =>
  checkBrandPath({
    ...run,
    findFlaws: ({ lessons }) => findPathFlaws({ ...CULTURE_LESSONS, lessons }),
  });

const CRITERIA = [
  {
    expectations:
      "Notice a lesson about the company instead of a way of working, one that asks to recite a value, one with no ordinary moment at work in it, and two that practice the same moment.",
    id: "practicesTheWay",
    label: "Practices how they work",
  },
  {
    expectations:
      "Notice a value, a habit or a rule the pages don't state, a promise of a job or an interview, and a claim about how the company picks people.",
    id: "trueToPages",
    label: "True to the company's pages",
  },
  PLAIN_LANGUAGE_CRITERION,
];

export const writeBrandCultureTask: Task<WriteBrandCultureParams, BrandAnswer, BrandPathExpected> =
  {
    codeChecks: checkCulture,
    criteria: CRITERIA,
    description: "Write the 2 or 3 lessons on how a company works that all its jobs share",
    generate: writeBrandCulture,
    id: "write-brand-culture",
    latencyBudget: { p50: 8, p95: 14 },
    name: "Teach how a company works",
    priorities: {
      comparison: {
        criteria: { plainLanguage: "counts", practicesTheWay: "counts", trueToPages: "counts" },
        preference: "canBlock",
        trade: COMPARISON_TRADES.shared,
        weights: { trueToPages: 3 },
      },
      distribution: "shared",
      first: "quality",
      reads: "Everyone who prepares for any of the company's jobs, and the company",
      reason: "Written once for each company, and it speaks for how they work",
      waits: "The first person who prepares for a job there",
    },
    score: ({ criteria, output, testCase }) =>
      scoreWithCodeChecks({
        check: (value) => checkCulture({ output: value, testCase }),
        criteria,
        output,
        testCase,
      }),
    testCases: TEST_CASES,
  };
