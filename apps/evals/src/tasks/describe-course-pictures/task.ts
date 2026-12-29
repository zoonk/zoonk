import { summarizeChecks } from "@/lib/score";
import { type Task, type TaskCodeChecks } from "@/lib/types";
import { toWords, usesAny } from "@/lib/words";
import {
  type DescribeCoursePicturesParams,
  describeCoursePictures,
} from "@zoonk/ai/tasks/brands/describe-course-pictures";
import { TEST_CASES } from "./test-cases";

type Output = { pictures: (string | null)[] };

/** Room over the 15 the prompt asks for. */
const MOST_WORDS = 20;

const NOT_ON_A_TABLE = [
  "banknote*",
  "crowd",
  "customer",
  "dashboard",
  "hand",
  "hands",
  "logo*",
  "man",
  "person",
  "people",
  "room",
  "woman",
];

const SYMBOLS = ["compass", "jigsaw", "light bulb", "lightbulb", "puzzle", "target"];

const checkPictures: TaskCodeChecks = ({ output, testCase }) => {
  const { pictures } = JSON.parse(output) as Output;
  const { company, courses } = testCase.userInput as DescribeCoursePicturesParams;
  const written = pictures.filter((picture) => picture !== null);
  const names = [company, ...courses.map(({ product }) => product)];

  const holding = (terms: readonly string[]) =>
    written.filter((picture) => usesAny(picture, terms)).join("; ");

  const checks = [
    { passed: written.length === courses.length, problem: "A course has no picture" },
    {
      passed: written.every((picture) => toWords(picture).length <= MOST_WORDS),
      problem: "Longer than a photographer needs",
    },
    {
      passed: new Set(written).size === written.length,
      problem: "Two courses get the same object",
    },
    {
      passed: holding(NOT_ON_A_TABLE) === "",
      problem: `Not a thing on a table: ${holding(NOT_ON_A_TABLE)}`,
    },
    { passed: holding(SYMBOLS) === "", problem: `A symbol: ${holding(SYMBOLS)}` },
    { passed: holding(names) === "", problem: `Names the company: ${holding(names)}` },
  ];

  return summarizeChecks(checks);
};

export const describeCoursePicturesTask: Task<DescribeCoursePicturesParams, Output> = {
  codeChecks: checkPictures,
  criteria: [
    {
      expectations:
        "Cover the title and read only the object. Notice one you couldn't tie to its course, and two in the same list you'd mix up.",
      id: "guess",
      label: "The object says what the course is about",
    },
    {
      expectations:
        "Picture it alone on a studio table. Notice a scene, a place, a person, a symbol of an idea, a screen, and anything that only works with words written on it.",
      id: "object",
      label: "One real object",
    },
  ],
  description: "Say what to photograph for each of a company's courses",
  generate: describeCoursePictures,
  id: "describe-course-pictures",
  name: "Describe course pictures",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads:
      "Everyone who opens a company's page sees what was photographed, over each course's title",
    reason: "One short call decides up to 12 pictures, which cost far more to draw than it does",
    waits: "Nobody: the page is up, and its pictures arrive one by one",
  },
  testCases: TEST_CASES,
};
