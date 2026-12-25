import { type Task, type TaskCodeChecks } from "@/lib/types";
import {
  type BrandDescription,
  type DescribeBrandParams,
  describeBrand,
} from "@zoonk/ai/tasks/brands/describe-brand";
import { TEST_CASES } from "./test-cases";

export type DescribeBrandExpected = {
  /** What the company may be called, as its website writes it. */
  names: string[];
};

const MAX_WORDS = 16;
/** Prices, counts, ratings and years, which go out of date or promise something. */
const NUMBER = /\p{N}/u;
const PRAISE = /\b(?:best|leading|award|premium|innovative|trusted|world-class|melhor|líder)\b/iu;

const checkDescription: TaskCodeChecks<DescribeBrandExpected> = ({ output, testCase }) => {
  const { line, name } = JSON.parse(output) as BrandDescription;
  const { names = [] } = testCase.expected ?? {};

  const checks = [
    { passed: names.includes(name), problem: `Called it “${name}”` },
    {
      passed: line.split(/\s+/u).length <= MAX_WORDS,
      problem: `The line has over ${MAX_WORDS} words`,
    },
    { passed: !NUMBER.test(line), problem: "The line has a number" },
    { passed: !PRAISE.test(line), problem: "The line praises the company" },
    { passed: !line.startsWith(name), problem: "The line repeats the name over it" },
  ];

  return {
    passed: checks.filter((check) => check.passed).length,
    problems: checks.filter((check) => !check.passed).map((check) => check.problem),
    total: checks.length,
  };
};

export const describeBrandTask: Task<DescribeBrandParams, BrandDescription, DescribeBrandExpected> =
  {
    codeChecks: checkDescription,
    description: "Who a company is, from its website: its name and one line",
    generate: describeBrand,
    id: "describe-brand",
    latencyBudget: { p50: 2, p95: 4 },
    name: "Describe a company",
    priorities: {
      distribution: "shared",
      first: "quality",
      reads: "Someone who just typed their company's website, who can fix it",
      reason: "It's the first thing we show of what we understood; one cheap call for each website",
      waits: "Whoever typed the website waits for it",
    },
    testCases: TEST_CASES,
  };
