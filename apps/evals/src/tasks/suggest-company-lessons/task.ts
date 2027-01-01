import { readFile } from "node:fs/promises";
import path from "node:path";
import { summarizeChecks } from "@/lib/score";
import { type Task, type TaskCodeChecks } from "@/lib/types";
import { toWords } from "@/lib/words";
import { type Reasoning } from "@zoonk/ai/provider-options";
import {
  type SuggestedCourse,
  suggestCompanyLessons,
} from "@zoonk/ai/tasks/brands/suggest-company-lessons";
import { COVER_ICONS } from "@zoonk/core/brands/lessons/cover-icons";
import { mapPages } from "@zoonk/core/brands/material/map-pages";
import { type CourseCaseInput, type CourseExpected, TEST_CASES } from "./test-cases";

const MAX_TITLE_WORDS = 10;
const MAX_LINE = 130;

async function generate({
  beside = [],
  pages,
  sent = { folder: "", numbers: [] },
  ...input
}: CourseCaseInput & { model: string; reasoning?: Reasoning; useFallback?: boolean }) {
  const folder = path.join(process.cwd(), "data", "help-pages", sent.folder);

  const pictures = await Promise.all(
    sent.numbers.map(async (number) => ({
      data: new Uint8Array(await readFile(path.join(folder, `${number}.webp`))),
      mediaType: "image/webp",
    })),
  );

  return suggestCompanyLessons({
    ...input,
    hasBeside: beside.length > 0,
    icons: COVER_ICONS,
    pages: mapPages(pages, beside),
    pictures,
  });
}

const checkCourse: TaskCodeChecks<CourseExpected> = ({ output, testCase }) => {
  const course = JSON.parse(output) as SuggestedCourse;
  const { expected } = testCase;
  const given = TEST_CASES.find(({ id }) => id === testCase.id)?.userInput;
  const count = [...(given?.pages ?? []), ...(given?.beside ?? [])].length;

  if (!expected) {
    throw new Error(`Test case ${testCase.id} has nothing to check.`);
  }

  const lessons = course.chapters.flatMap((chapter) => chapter.lessons);
  const leftOut = new Set(course.leftOut.map(({ page }) => page));
  const order = lessons.map(({ page }) => page);
  const { max, min } = expected.chapters;

  return summarizeChecks([
    ...Array.from({ length: count }, (_, index) => index + 1).flatMap((page) => {
      const own = lessons.filter((lesson) => lesson.page === page).length;
      const isLeft = expected.leavesOut.includes(page);
      const wanted = expected.splits.includes(page) ? 2 : 1;

      return [
        { passed: own > 0 !== leftOut.has(page), problem: `Page ${page} is lost, or said twice` },
        {
          passed: isLeft ? own === 0 : own === wanted,
          problem: `Page ${page} has ${own} lessons, not ${isLeft ? 0 : wanted}`,
        },
      ];
    }),
    {
      passed: order.every((page, index) => index === 0 || page >= (order[index - 1] ?? 0)),
      problem: `Out of the company's order: ${order.join(", ")}`,
    },
    {
      passed: course.chapters.length >= min && course.chapters.length <= max,
      problem: `${course.chapters.length} chapters`,
    },
    {
      passed: lessons.every(
        ({ title }) =>
          title !== "" && toWords(title).length <= MAX_TITLE_WORDS && !title.includes(":"),
      ),
      problem: `Not titles: ${lessons.map(({ title }) => title).join(" | ")}`,
    },
    {
      passed: course.line.length <= MAX_LINE && course.line !== course.title,
      problem: `Not a line: ${course.line}`,
    },
    {
      passed: !lessons.some(({ title }) => expected.bareTitle?.test(title)),
      problem: `Called by a tool alone: ${lessons.map(({ title }) => title).join(" | ")}`,
    },
    {
      passed: !expected.madeUpName?.test(course.line),
      problem: `Names the example: ${course.line}`,
    },
    ...(expected.picturePages ?? []).map((page, index) => ({
      passed: course.pictures.some((one) => one.picture === index + 1 && one.page === page),
      problem: `Picture ${index + 1} isn't with page ${page}`,
    })),
  ]);
};

export const suggestCompanyLessonsTask: Task<CourseCaseInput, SuggestedCourse, CourseExpected> = {
  codeChecks: checkCourse,
  criteria: [
    {
      expectations:
        "Read only the titles, as someone choosing what to learn. Notice a title that names a subject instead of what they'd get, chapters that don't add up to the course, and a page left out that they'd want.",
      id: "adds-up",
      label: "Lessons that add up to one thing",
    },
    {
      expectations:
        "Read the course's title and `line` as someone who has never heard of this product or of the tools it's used with. Notice when they can't tell what people do in the course, or what the product does for them.",
      id: "newcomer",
      label: "Said for someone new to the product",
    },
  ],
  description: "Sort a company's pages into the lessons of a course",
  generate,
  id: "suggest-company-lessons",
  name: "Suggest a course from a company's material",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Someone at the company, who changes it before any lesson is written",
    reason: "A wrong split or a lost page costs a lesson written for nothing",
    waits: "Whoever pressed, for under a minute",
  },
  testCases: TEST_CASES,
};
