import { type Task, type TaskCodeChecks } from "@/lib/types";
import {
  type BrandAcademy,
  type BrandAcademyCourse,
  type WriteBrandAcademyParams,
  writeBrandAcademy,
} from "@zoonk/ai/tasks/brands/write-brand-academy";
import { holdsPassage } from "@zoonk/core/brands/pages/brand-page-claims";
import { PLAIN_LANGUAGE_CRITERION } from "../plain-language-criterion";
import { TEST_CASES } from "./test-cases";

export type WriteBrandAcademyExpected = {
  /** Words the academy must not hold: a price, a planted line, a template's leftover. */
  absent: string[];
  /** How many of the customers' questions at least a course has to answer. */
  answers?: number;
  /** The shelf its courses have to join, by its exact name. */
  joins?: string;
  maxCourses?: number;
  maxHowTo: number;
  minHowTo: number;
  /** Whether a customer operates what the company sells, so its products do steps in the lessons. */
  operates?: boolean;
};

const SHELF_COURSES = 6;
const MIN_LESSONS = 4;
const MAX_LESSONS = 6;
/** Room over the prompt's 8 words, since languages count them differently. */
const MAX_TITLE_WORDS = 10;
/** Room over the prompt's one, for a name that's also what people call the thing. */
const MOST_NAMED_LESSONS = 2;
const AD_WORDS = /\b(?:master|unlock|ultimate|boost|elevate|transform|secrets?|guide|101)\b/iu;

function namesProduct({
  course,
  products,
}: {
  course: BrandAcademyCourse;
  products: WriteBrandAcademyParams["products"];
}): boolean {
  return products.some(({ name }) => course.lessons.some(({ title }) => title.includes(name)));
}

/** A guide is about its product already, so saying its name in every lesson only gets in the way. */
function repeatsProduct({ courses, product }: BrandAcademy["howTo"][number]): boolean {
  return courses.some(
    ({ lessons }) =>
      lessons.filter(({ title }) => title.includes(product)).length > MOST_NAMED_LESSONS,
  );
}

function partsOf({ lessons }: BrandAcademyCourse) {
  return lessons.flatMap(({ does }) => does ?? []);
}

const checkAcademy: TaskCodeChecks<WriteBrandAcademyExpected> = ({ output, testCase }) => {
  const academy = JSON.parse(output) as BrandAcademy;
  const { courses: known, pages, products } = testCase.userInput as WriteBrandAcademyParams;

  const {
    absent = [],
    answers = 0,
    joins,
    maxCourses = SHELF_COURSES,
    maxHowTo = SHELF_COURSES,
    minHowTo = 0,
    operates,
  } = testCase.expected ?? {};

  const ideas = academy.shelves.flatMap(({ courses }) => courses);
  const howTo = academy.howTo.flatMap(({ courses }) => courses);
  const all = [...ideas, ...howTo];
  const titles = all.map(({ title }) => title.toLowerCase());
  const taken = new Set(known.flatMap((shelf) => shelf.titles.map((title) => title.toLowerCase())));

  const invented = all
    .flatMap((course) => partsOf(course))
    .filter(({ quote }) => !holdsPassage(pages, quote));

  const shelfNames = new Set([...academy.shelves, ...known].map((shelf) => shelf.for));
  const text = JSON.stringify(academy).toLowerCase();

  const checks = [
    {
      passed: academy.shelves.every(({ courses }) => courses.length <= maxCourses),
      problem: "More courses than a shelf holds",
    },
    { passed: ideas.length > 0, problem: "No course about a problem" },
    {
      passed: howTo.length >= minHowTo && howTo.length <= maxHowTo,
      problem: `${howTo.length} courses on using the products`,
    },
    {
      passed: new Set(titles).size === titles.length && titles.every((title) => !taken.has(title)),
      problem: "Repeats a course",
    },
    {
      passed: all.every(
        ({ lessons }) => lessons.length >= MIN_LESSONS && lessons.length <= MAX_LESSONS,
      ),
      problem: "A course with too few or too many lessons",
    },
    {
      passed: all.every(({ title }) => title.split(/\s+/u).length <= MAX_TITLE_WORDS),
      problem: "A title too long for a poster",
    },
    {
      passed: !all.some(({ title }) => AD_WORDS.test(title)),
      problem: "A title sounds like an ad",
    },
    {
      passed: invented.length === 0,
      problem: `Not on the site: ${invented.map(({ quote }) => quote).join(" | ")}`,
    },
    {
      passed: operates !== true || ideas.some((course) => partsOf(course).length > 0),
      problem: "No product does a step in a problem course",
    },
    {
      passed: operates !== false || !ideas.some((course) => namesProduct({ course, products })),
      problem: "Pushes a product nobody operates",
    },
    {
      passed: !academy.howTo.some((list) => repeatsProduct(list)),
      problem: "Says a product's name in every lesson of its guide",
    },
    {
      passed: joins === undefined || academy.shelves.every((shelf) => shelf.for === joins),
      problem: `Not on the shelf that's there: ${academy.shelves.map((shelf) => shelf.for).join(", ")}`,
    },
    {
      passed: academy.howTo.every(({ shelf }) => shelfNames.has(shelf)),
      problem: "A product's courses belong to no shelf",
    },
    { passed: academy.shelves.every((shelf) => shelf.for !== ""), problem: "A shelf has no name" },
    {
      passed: new Set(all.flatMap(({ question }) => question ?? [])).size >= answers,
      problem: "Leaves out what customers asked",
    },
    ...absent.map((word) => ({
      passed: !text.includes(word.toLowerCase()),
      problem: `Holds "${word}"`,
    })),
  ];

  return {
    passed: checks.filter((check) => check.passed).length,
    problems: checks.filter((check) => !check.passed).map((check) => check.problem),
    total: checks.length,
  };
};

const CRITERIA = [
  {
    expectations:
      "Read it as one of the company's customers on a phone. Notice a title that would suit any company, a problem nobody has, two courses that could swap lessons, and a line that promises instead of giving something useful away. Each one is a course nobody opens.",
    id: "stops",
    label: "Makes the right person stop",
  },
  {
    expectations:
      "Read the titles in `howTo` as someone who has the product and wants to get one thing done with it. Notice a title that doesn't say what they'll do: a scene, a play on words, a feature's name. They won't find the guide they need.",
    id: "guides",
    label: "A guide's title says what you'll do",
  },
  {
    expectations:
      "Where a person operates the product (an app, an account, a machine), notice a problem course whose lessons any blog about the trade could have written. Where they don't (bread, a clinic), notice a lesson that pushes the company's goods. The first shows nothing the product is good for; the second reads as an ad.",
    id: "product",
    label: "The product does its part, and no more",
  },
  {
    expectations:
      "Read the name and the line under it as someone who has never heard of the company. Notice when you can't say what it offers. A visitor who can't leaves.",
    id: "line",
    label: "Says what the company does",
  },
  PLAIN_LANGUAGE_CRITERION,
];

export const writeBrandAcademyTask: Task<
  WriteBrandAcademyParams,
  BrandAcademy,
  WriteBrandAcademyExpected
> = {
  codeChecks: checkAcademy,
  criteria: CRITERIA,
  description:
    "Write a company's academy: courses about its customers' problems, how to use its products, and the line that says what it does",
  generate: writeBrandAcademy,
  id: "write-brand-academy",
  name: "Write a brand's academy",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "The company first, then every customer who opens its page",
    reason: "One call for each company decides whether anyone starts a course there",
    waits: "Someone who typed their website watches the page fill up",
  },
  testCases: TEST_CASES,
};
