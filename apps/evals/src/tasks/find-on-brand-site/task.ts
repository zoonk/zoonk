import { type Task, type TaskCodeChecks } from "@/lib/types";
import {
  type BrandSiteFindings,
  type FindOnBrandSiteParams,
  findOnBrandSite,
} from "@zoonk/ai/tasks/brands/find-on-brand-site";
import { keepProductClaims } from "@zoonk/core/brands/pages/brand-page-claims";
import { TEST_CASES } from "./test-cases";

export type FindOnBrandSiteExpected = {
  /** What a first website has to call the company. */
  company?: string;
  /** Every product that's new there, and no other. */
  names: string[];
};

const checkFindings: TaskCodeChecks<FindOnBrandSiteExpected> = ({ output, testCase }) => {
  const { company, products } = JSON.parse(output) as BrandSiteFindings;
  const { languages, pages } = testCase.userInput as FindOnBrandSiteParams;
  const { company: named, names = [] } = testCase.expected ?? {};
  const kept = keepProductClaims({ pages, products });
  const found = kept.map(({ name }) => name);
  const missing = names.filter((name) => !found.includes(name));
  const extra = found.filter((name) => !names.includes(name));

  const checks = [
    { passed: missing.length === 0, problem: `Missed: ${missing.join(", ")}` },
    { passed: extra.length === 0, problem: `Not a new product: ${extra.join(", ")}` },
    { passed: named === undefined || company === named, problem: `Named it ${company}` },
    { passed: kept.length === products.length, problem: "A claim the site doesn't make" },
    {
      passed: kept.every(({ lines }) => languages.every((language) => lines[language])),
      problem: "A line is missing in one of the page's languages",
    },
    {
      passed: kept.every(({ lines, name }) =>
        Object.values(lines).every((line) => !line.startsWith(name)),
      ),
      problem: "A line repeats the name it's read under",
    },
  ];

  return {
    passed: checks.filter((check) => check.passed).length,
    problems: checks.filter((check) => !check.passed).map((check) => check.problem),
    total: checks.length,
  };
};

export const findOnBrandSiteTask: Task<
  FindOnBrandSiteParams,
  BrandSiteFindings,
  FindOnBrandSiteExpected
> = {
  codeChecks: checkFindings,
  description: "The products another website of a company's adds to its page",
  generate: findOnBrandSite,
  id: "find-on-brand-site",
  latencyBudget: { p50: 6, p95: 9 },
  name: "Find what another website adds",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "The company, who takes it or leaves it, then every customer who opens its page",
    reason: "A false product would speak in the company's name; one cheap call for each website",
    waits: "Someone who typed another website waits for what we found",
  },
  testCases: TEST_CASES,
};
