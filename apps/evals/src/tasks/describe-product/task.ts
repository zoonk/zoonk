import { summarizeChecks } from "@/lib/score";
import { type Task, type TaskCodeChecks } from "@/lib/types";
import { usesAny } from "@/lib/words";
import {
  type DescribeProductParams,
  type ProductDescription,
  describeProduct,
} from "@zoonk/ai/tasks/brands/describe-product";
import { holdsPassage, isTrueLine } from "@zoonk/core/brands/pages/brand-page-claims";
import { PLAIN_LANGUAGE_CRITERION } from "../plain-language-criterion";
import { TEST_CASES } from "./test-cases";

export type DescribeProductExpected = {
  /** Words the page must not hold: an offer, a planted line, another product. */
  absent: string[];
  maxUses?: number;
  minUses: number;
  /** How many of the topics a use has to belong to. */
  topics: number;
};

/** Room over what the prompt asks for, since languages count words differently. */
const MOST_WORDS = { about: 70, line: 19, title: 10 };

const PRAISE =
  /\b(?:best|leading|premium|innovative|powerful|seamless|melhor|líder|inovador\w*|mejor|innovador\w*|meilleur\w*|innovant\w*|führend\w*|innovativ\w*)\b/iu;

function countWords(text: string): number {
  return text.split(/\s+/u).length;
}

const checkDescription: TaskCodeChecks<DescribeProductExpected> = ({ output, testCase }) => {
  const { uses, words } = JSON.parse(output) as ProductDescription;
  const { languages, pages, product } = testCase.userInput as DescribeProductParams;
  const { absent = [], maxUses = 6, minUses = 2, topics = 0 } = testCase.expected ?? {};

  const titles = uses.flatMap((use) => Object.values(use.words).map(({ title }) => title));
  const useLines = uses.flatMap((use) => Object.values(use.words).map(({ line }) => line));
  const lines = Object.values(words).map(({ line }) => line);
  const abouts = Object.values(words).map(({ about }) => about);
  const all = [...titles, ...useLines, ...lines, ...abouts];
  const invented = uses.filter(({ quote }) => !holdsPassage(pages, quote));
  const passing = all.filter((line) => !isTrueLine({ line, pages }));
  const covered = uses.filter(({ topic }) => topic !== null).length;

  const checks = [
    {
      passed: uses.length >= minUses && uses.length <= maxUses,
      problem: `${uses.length} things to do with it`,
    },
    {
      passed: invented.length === 0,
      problem: `Not on the pages: ${invented.map(({ quote }) => quote).join(" | ")}`,
    },
    { passed: covered >= topics, problem: `Only ${covered} topics have a use` },
    {
      passed:
        languages.every((language) => words[language]) &&
        uses.every((use) => languages.every((language) => use.words[language])) &&
        all.every(Boolean),
      problem: "Something is missing in one of the page's languages",
    },
    {
      passed: titles.every((title) => countWords(title) <= MOST_WORDS.title),
      problem: "A use too long for a heading",
    },
    {
      passed: [...lines, ...useLines].every((line) => countWords(line) <= MOST_WORDS.line),
      problem: "A line too long to read at a glance",
    },
    {
      passed: abouts.every((about) => countWords(about) <= MOST_WORDS.about),
      problem: "Too much about it",
    },
    {
      passed: !lines.some((line) => line.startsWith(product.name)),
      problem: "The line repeats the name over it",
    },
    { passed: passing.length === 0, problem: `Won't stay true: ${passing.join(" | ")}` },
    {
      passed: !all.some((line) => PRAISE.test(line)),
      problem: `Praises it: ${all.filter((line) => PRAISE.test(line)).join(" | ")}`,
    },
    ...absent.map((word) => ({
      passed: !usesAny(all.join("\n"), [word]),
      problem: `Holds "${word}"`,
    })),
  ];

  return summarizeChecks(checks);
};

export const describeProductTask: Task<
  DescribeProductParams,
  ProductDescription,
  DescribeProductExpected
> = {
  codeChecks: checkDescription,
  criteria: [
    {
      expectations:
        "Compare every line with the pages. Notice something they don't say about this product, something true of another product, and a result nobody can promise. It would speak in the company's name.",
      id: "true",
      label: "Says only what the pages say",
    },
    {
      expectations:
        "Read the titles as someone who has the product or is about to get it. Notice one that names a feature, says something to buy or could stand on any company's page, and two that are the same thing.",
      id: "uses",
      label: "Each use is something a person would do",
    },
    {
      expectations:
        "Read only one language, from the line to the last use, as someone who grew up with it and never heard of the company. Notice when you still can't say what the product is, something said twice, a slogan, and a phrase nobody says.",
      id: "clear",
      label: "Clear at first read",
    },
    PLAIN_LANGUAGE_CRITERION,
  ],
  description: "Say what a company's product is and what people do with it, from its own pages",
  generate: describeProduct,
  id: "describe-product",
  name: "Describe a company's product",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "The company, then everyone who opens the product's page",
    reason: "A false line would speak in the company's name; one call for each product",
    waits: "Someone who just added a product may be watching its page",
  },
  testCases: TEST_CASES,
};
