import { readFile } from "node:fs/promises";
import path from "node:path";
import { summarizeChecks } from "@/lib/score";
import { type Task, type TaskCodeChecks } from "@/lib/types";
import { type Reasoning } from "@zoonk/ai/provider-options";
import {
  type PageLesson,
  draftLessonFromPage,
} from "@zoonk/ai/tasks/brands/draft-lesson-from-page";
import { LESSON_CRITERIA, checkLessonWords, checkPress } from "../company-lesson-checks";
import { type PageCaseInput, type PageExpected, TEST_CASES } from "./test-cases";

const HELP_PAGES = path.join(process.cwd(), "data", "help-pages");

async function generate({
  pageFolder,
  pictureCount,
  ...input
}: PageCaseInput & { model: string; reasoning?: Reasoning; useFallback?: boolean }) {
  const folder = path.join(HELP_PAGES, pageFolder);

  const [page, ...pictures] = await Promise.all([
    readFile(path.join(folder, "page.txt"), "utf8"),
    ...Array.from({ length: pictureCount }, async (_, index) => ({
      data: new Uint8Array(await readFile(path.join(folder, `${index + 1}.webp`))),
      mediaType: "image/webp",
    })),
  ]);

  return draftLessonFromPage({ ...input, page, pictures });
}

const checkPage: TaskCodeChecks<PageExpected> = ({ output, testCase }) => {
  const lesson = JSON.parse(output) as PageLesson;
  const { expected } = testCase;

  if (!expected) {
    throw new Error(`Test case ${testCase.id} has nothing to check.`);
  }

  const count = lesson.screens.length;

  const checks = [
    ...expected.steps.flatMap((step) => {
      const shown = lesson.screens.filter(({ picture }) => step.pictures.includes(picture + 1));

      return [
        { passed: shown.length > 0, problem: `Missing: ${step.name}` },
        ...(step.press ? [checkPress(step, shown)] : []),
      ];
    }),
    ...expected.leavesOut.map((number) => ({
      passed: !lesson.screens.some(({ picture }) => picture + 1 === number),
      problem: `A screen for picture ${number}, which shows no step`,
    })),
    {
      passed: count >= expected.screens.min && count <= expected.screens.max,
      problem: `${count} screens`,
    },
    ...checkLessonWords(lesson),
  ];

  return summarizeChecks(checks);
};

export const draftLessonFromPageTask: Task<PageCaseInput, PageLesson, PageExpected> = {
  codeChecks: checkPage,
  criteria: LESSON_CRITERIA,
  description: "Draft a company's how-to lesson from a help page and its pictures",
  generate,
  id: "draft-lesson-from-page",
  name: "Draft a lesson from a help page",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Someone at the company, who corrects it, then everyone who opens the lesson",
    reason: "A missed step or a ring on the wrong button costs them the time this is for saving",
    waits: "Whoever gave the address, for about a minute",
  },
  testCases: TEST_CASES,
};
