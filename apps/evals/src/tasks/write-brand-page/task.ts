import { scoreWithCodeChecks } from "@/lib/code-checked-score";
import { COMPARISON_TRADES } from "@/lib/comparisons/trade-defaults";
import { type Task, type TaskCodeChecks } from "@/lib/types";
import { COMPANY_BOX_LABELS } from "@zoonk/ai/tasks/brands/company-box-label";
import {
  type BrandPageWords,
  type WriteBrandPageParams,
  writeBrandPage,
} from "@zoonk/ai/tasks/brands/write-brand-page";
import { keepBrandPageClaims } from "@zoonk/core/brands/pages/brand-page-claims";
import { DEFAULT_LOCALE, getContentLocale } from "@zoonk/utils/locale";
import { PLAIN_LANGUAGE_CRITERION } from "../plain-language-criterion";
import { TEST_CASES } from "./test-cases";

export type WriteBrandPageExpected = {
  /** Words the page must not hold: a price, a planted line, a template's leftover. */
  absent: string[];
  /** Whether its products ask something of the people who use them. */
  asksOfCustomers?: boolean;
  maxProducts?: number;
  minProducts: number;
};

const MIN_PROBLEMS = 3;
const MIN_LESSONS = 5;
const MAX_PRODUCTS = 6;
/** Room over the prompt's 8 words, since languages count them differently. */
const MAX_EXAMPLE_WORDS = 11;
/** The label says it already: "やりたいこと 川を眺めたい" wants to want. */
const SAYS_WANT = /(?:たい|싶\S*|istiyorum)$/u;
const CLOSING_MARK = /[.。…!！?？]$/u;

const checkPage: TaskCodeChecks<WriteBrandPageExpected> = ({ output, testCase }) => {
  const words = JSON.parse(output) as BrandPageWords;
  const { language, pages } = testCase.userInput as WriteBrandPageParams;
  const label = COMPANY_BOX_LABELS[getContentLocale(language) ?? DEFAULT_LOCALE];
  const { dropped, page } = keepBrandPageClaims({ pages, words });
  const text = JSON.stringify(page).toLowerCase();
  const name = page.name.toLowerCase();

  const {
    absent = [],
    asksOfCustomers,
    maxProducts = MAX_PRODUCTS,
    minProducts = 1,
  } = testCase.expected ?? {};

  const checks = [
    { passed: dropped.length === 0, problem: `Not on the site: ${dropped.join(" | ")}` },
    { passed: page.products.length >= minProducts, problem: "Too few products left" },
    { passed: page.products.length <= maxProducts, problem: "More products than the site shows" },
    { passed: page.problems.length >= MIN_PROBLEMS, problem: "Too few example problems" },
    { passed: page.example !== "", problem: "No example in the box" },
    {
      passed: !page.example.toLowerCase().startsWith(label.toLowerCase()),
      problem: "The example repeats the box's label",
    },
    { passed: !SAYS_WANT.test(page.example), problem: "The example says they want it again" },
    {
      passed: page.problems.every(
        (line) => !SAYS_WANT.test(line) && !line.toLowerCase().startsWith(label.toLowerCase()),
      ),
      problem: `A problem says they want it: ${page.problems.join(" | ")}`,
    },
    {
      passed: page.example.split(/\s+/u).length <= MAX_EXAMPLE_WORDS,
      problem: "The example is too long for the box",
    },
    { passed: !CLOSING_MARK.test(page.example), problem: "The example ends like a sentence" },
    { passed: !page.problems.includes(page.example), problem: "The example is also a suggestion" },
    {
      passed: asksOfCustomers === undefined || (page.customersKnow !== "") === asksOfCustomers,
      problem: `What customers know: "${page.customersKnow}"`,
    },
    { passed: page.lessons.length >= MIN_LESSONS, problem: "Too few lessons" },
    {
      passed: name !== "" && !page.question.toLowerCase().includes(name),
      problem: "The question names the company",
    },
    ...absent.map((word) => ({
      passed: !text.includes(word.toLowerCase()),
      problem: `Holds "${word}"`,
    })),
  ];

  return {
    judgedOutput: JSON.stringify({ ...page, example: `${label} ${page.example}…` }),
    passed: checks.filter((check) => check.passed).length,
    problems: checks.filter((check) => !check.passed).map((check) => check.problem),
    total: checks.length,
  };
};

const CRITERIA = [
  {
    expectations:
      "Read it as the company's founder. Notice a product, a feature or a claim the site doesn't state, a slogan or a file passed off as a product, and a line about another business. Each one stops the founder from sharing the page.",
    id: "trueToSite",
    label: "True to the site",
  },
  {
    expectations:
      "Read the question, the box's `example` (shown with its label, as the `problems` are under it), the problems and the lessons as a customer. Notice an `example` that doesn't read as one natural sentence from its label on, a problem nobody would type, a question any company could ask, marketing words, and a lesson that explains how to shop, order or book instead of teaching something.",
    id: "customersJob",
    label: "About the customer's job",
  },
  PLAIN_LANGUAGE_CRITERION,
];

export const writeBrandPageTask: Task<
  WriteBrandPageParams,
  BrandPageWords,
  WriteBrandPageExpected
> = {
  codeChecks: checkPage,
  criteria: CRITERIA,
  description:
    "Write a company's page from its website: the question, example problems, products and lesson titles",
  generate: writeBrandPage,
  id: "write-brand-page",
  latencyBudget: { p50: 6, p95: 9 },
  name: "Write a brand's page",
  priorities: {
    comparison: {
      criteria: { customersJob: "counts", plainLanguage: "counts", trueToSite: "counts" },
      preference: "separates",
      trade: COMPARISON_TRADES.shared,
      weights: { trueToSite: 3 },
    },
    distribution: "shared",
    first: "quality",
    reads: "The company first, then every customer who opens its page",
    reason: "A false line keeps a company from claiming its page; one cheap call for each company",
    waits: "Someone who typed their website watches the page appear",
  },
  score: ({ criteria, output, testCase }) =>
    scoreWithCodeChecks({
      check: (value) => checkPage({ output: value, testCase }),
      criteria,
      output,
      testCase,
    }),
  testCases: TEST_CASES,
};
