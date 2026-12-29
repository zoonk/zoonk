import { summarizeChecks } from "@/lib/score";
import { type Task, type TaskCodeChecks } from "@/lib/types";
import { usesAny } from "@/lib/words";
import {
  type AcademyTopic,
  MAX_ACADEMY_TOPICS,
  type OrganizeAcademyParams,
  organizeAcademy,
} from "@zoonk/ai/tasks/brands/organize-academy";
import { PLAIN_LANGUAGE_CRITERION } from "../plain-language-criterion";
import { TEST_CASES } from "./test-cases";

export type OrganizeAcademyExpected = {
  /** Words no topic may hold. */
  absent?: string[];
  /** Titles of courses for different people, which never share a topic. */
  apart?: [string[], string[]];
  /** For a course by its title, the topics that are there it may join, by their number. */
  joins?: Record<string, number[]>;
  maxTopics: number;
  minTopics: number;
};

const MAX_WORDS = 3;
/** For a language written without spaces. */
const MAX_JOINED_CHARACTERS = 9;
const JOINED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

const EMPTY_NAMES = new Set([
  "start here",
  "getting started",
  "basics",
  "tips",
  "other",
  "learning",
  "everyday life",
  "comece aqui",
  "primeiros passos",
  "dicas",
  "outros",
  "empieza aquí",
  "primeros pasos",
  "consejos",
  "pour commencer",
  "premiers pas",
  "astuces",
  "erste schritte",
  "tipps",
  "はじめに",
  "基本",
]);

function isShort(name: string): boolean {
  return JOINED.test(name)
    ? name.length <= MAX_JOINED_CHARACTERS
    : name.split(/\s+/u).length <= MAX_WORDS;
}

function findTopic({
  params,
  title,
  topics,
}: {
  params: OrganizeAcademyParams;
  title: string;
  topics: readonly AcademyTopic[];
}): number {
  return topics.findIndex((topic) =>
    topic.courses.some((course) => params.courses[course]?.title === title),
  );
}

const checkTopics: TaskCodeChecks<OrganizeAcademyExpected> = ({ output, testCase }) => {
  const { topics } = JSON.parse(output) as { topics: AcademyTopic[] };
  const params = testCase.userInput as OrganizeAcademyParams;

  const {
    absent = [],
    apart: [some, others] = [[], []],
    joins = {},
    maxTopics = MAX_ACADEMY_TOPICS,
    minTopics = 1,
  } = testCase.expected ?? {};

  const names = topics.flatMap((topic) => Object.values(topic.names).flatMap((name) => name ?? []));
  const filed = topics.flatMap(({ courses }) => courses);
  const added = topics.filter(({ existing }) => existing === null);
  const placeOf = (title: string) => findTopic({ params, title, topics });
  const shared = some.filter((title) => others.some((other) => placeOf(other) === placeOf(title)));

  const strays = Object.entries(joins).filter(([title, allowed]) => {
    const existing = topics[placeOf(title)]?.existing;
    return typeof existing !== "number" || !allowed.includes(existing + 1);
  });

  const productNames =
    params.products.length > 1
      ? names.filter((name) =>
          usesAny(
            name,
            params.products.map((product) => product.name),
          ),
        )
      : [];

  const checks = [
    { passed: filed.length === params.courses.length, problem: "A course is in no topic" },
    {
      passed: topics.length >= minTopics && topics.length <= maxTopics,
      problem: `${topics.length} topics`,
    },
    {
      passed: params.topics.length + added.length <= MAX_ACADEMY_TOPICS,
      problem: "More topics than a page holds",
    },
    {
      passed: topics.every((topic) => params.languages.every((language) => topic.names[language])),
      problem: "A topic has no name in one of the page's languages",
    },
    {
      passed: names.every((name) => isShort(name)),
      problem: `Too long for a button: ${names.filter((name) => !isShort(name)).join(", ")}`,
    },
    {
      passed: productNames.length === 0,
      problem: `Named after a product: ${productNames.join(", ")}`,
    },
    {
      passed: !names.some((name) => EMPTY_NAMES.has(name.toLowerCase())),
      problem: "A name that says nothing",
    },
    {
      passed: shared.length === 0,
      problem: `Files different people together: ${shared.join(", ")}`,
    },
    {
      passed: strays.length === 0,
      problem: `Not in the topic that's there: ${strays.map(([title]) => title).join(", ")}`,
    },
    ...absent.map((word) => ({
      passed: !names.some((name) => usesAny(name, [word])),
      problem: `Holds "${word}"`,
    })),
  ];

  return summarizeChecks(checks);
};

export const organizeAcademyTask: Task<
  OrganizeAcademyParams,
  { topics: AcademyTopic[] },
  OrganizeAcademyExpected
> = {
  codeChecks: checkTopics,
  criteria: [
    {
      expectations:
        "Read only the names, in a row, as a customer who came with a problem. Notice one they wouldn't press because they can't tell what's behind it: the trade's word, a kind of product, a word that fits any company, or two that sound like the same thing.",
      id: "wants",
      label: "Says what a customer wants to do",
    },
    {
      expectations:
        "Guess where each course is before you look. Notice a course someone would look for in another topic, and a topic whose courses are for different things.",
      id: "found",
      label: "Each course is where someone would look",
    },
    PLAIN_LANGUAGE_CRITERION,
  ],
  description: "Group a company's courses by what its customers want to do",
  generate: organizeAcademy,
  id: "organize-academy",
  name: "Organize a company's academy",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Every customer who opens the company's page, on each course and in the row above them",
    reason: "A few short words that decide whether someone finds their course; one small call",
    waits:
      "Someone on the team may be watching the page fill up; its courses show before their topics",
  },
  testCases: TEST_CASES,
};
