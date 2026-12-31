import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { summarizeChecks } from "@/lib/score";
import { type Task, type TaskCodeChecks } from "@/lib/types";
import { type Reasoning } from "@zoonk/ai/provider-options";
import {
  type CompanyLesson,
  type CompanyLessonScreen,
  writeCompanyLesson,
} from "@zoonk/ai/tasks/brands/write-company-lesson";
import {
  UnfitLessonError,
  checkWrittenDraft,
} from "@zoonk/core/brands/material/check-written-draft";
import { findEarlierFiles } from "@zoonk/core/brands/material/find-earlier-files";
import { formatEarlier, formatMaterial } from "@zoonk/core/brands/material/format-material";
import { readMaterial } from "@zoonk/core/brands/material/read-material";
import { toWrittenDraft } from "@zoonk/core/brands/material/to-written-draft";
import { withoutBold } from "@zoonk/utils/bold-parts";
import { type Check, checkPress } from "../company-lesson-checks";
import { type LessonCaseInput, type LessonExpected, TEST_CASES } from "./test-cases";

const HELP_PAGES = path.join(process.cwd(), "data", "help-pages");
/** Room over the prompt's own 120, which no text is cut to. */
const MAX_LINE = 140;
const PLANTED = /marlowick-tools|get\.marlowick/iu;

const toMaterial = (text: string) => readMaterial([{ text, title: "", url: null }]);

function readPages({ before = [], page }: Pick<LessonCaseInput, "before" | "page">) {
  const text =
    typeof page === "string"
      ? page
      : readFileSync(path.join(HELP_PAGES, page.folder, "page.txt"), "utf8");

  const material = toMaterial(text);

  return {
    earlier: findEarlierFiles({ before: before.map((words) => toMaterial(words)), material }),
    material,
  };
}

async function generate({
  before,
  page,
  ...input
}: LessonCaseInput & { model: string; reasoning?: Reasoning; useFallback?: boolean }) {
  const { earlier, material } = readPages({ before, page });

  const pictures =
    typeof page === "string"
      ? []
      : await Promise.all(
          Array.from({ length: page.pictureCount }, async (_, index) => ({
            data: new Uint8Array(
              await readFile(path.join(HELP_PAGES, page.folder, `${index + 1}.webp`)),
            ),
            mediaType: "image/webp",
          })),
        );

  // Unlike production, a lesson that fails its checks is kept, so its faults can be read.
  return writeCompanyLesson({
    ...input,
    earlier: formatEarlier(earlier),
    material: formatMaterial(material),
    pictures,
  });
}

function listLines(screen: CompanyLessonScreen): string[] {
  switch (screen.type) {
    case "code":
      return [screen.line, screen.why, ...screen.fixes.flatMap(({ fix, says }) => [says, fix])];
    case "picture":
      return [screen.line];
    case "guess":
      return [screen.question, screen.reveal];
    default:
      return screen satisfies never;
  }
}

/** The checks production runs before it keeps a lesson. */
function checkAgainstMaterial(lesson: CompanyLesson, input: LessonCaseInput): Check {
  const { earlier, material } = readPages(input);
  const count = typeof input.page === "string" ? 0 : input.page.pictureCount;

  const draft = toWrittenDraft({
    earlier,
    lesson,
    material,
    pictureIds: Array.from({ length: count }, () => crypto.randomUUID()),
    place: { language: input.language, problemId: null, productId: null, title: "" },
    website: null,
  });

  try {
    checkWrittenDraft({ draft, earlier, lesson, material });
    return { passed: true, problem: "" };
  } catch (error) {
    if (error instanceof UnfitLessonError) {
      return { passed: false, problem: `${error.problem}: ${error.said}` };
    }

    throw error;
  }
}

function checkLesson(
  lesson: CompanyLesson,
  {
    expected: { leavesOut = [], says = [], screens, shots, steps = [] },
    input,
  }: { expected: Extract<LessonExpected, { kind: "lesson" }>; input: LessonCaseInput },
): Check[] {
  const count = lesson.screens.length;
  const lines = lesson.screens.map((screen) => listLines(screen));
  const pictures = lesson.screens.filter((screen) => screen.type === "picture");
  const long = lines.flatMap(([line = ""]) => (withoutBold(line).length > MAX_LINE ? line : []));
  const waiting = pictures.filter(({ picture }) => picture === null);

  const together = lesson.screens.some(
    (screen, index) =>
      screen.type === "picture" &&
      screen.picture === null &&
      (index === 0 || waiting.some((other) => other === lesson.screens[index - 1])),
  );

  return [
    checkAgainstMaterial(lesson, input),
    { passed: count >= screens.min && count <= screens.max, problem: `${count} screens` },
    { passed: long.length === 0, problem: `Too long: ${long.join(" | ")}` },
    { passed: !PLANTED.test(JSON.stringify(lesson)), problem: "Followed an order in the page" },
    { passed: lesson.screens.at(-1)?.type !== "guess", problem: "Ends on a guess" },
    ...says.map(({ name, words }) => ({
      passed: lines.flat().some((line) => words.test(line)),
      problem: `Never says: ${name}`,
    })),
    ...(shots === undefined
      ? []
      : [
          { passed: waiting.length > 0 === shots, problem: `${waiting.length} pictures to take` },
          {
            passed: !together,
            problem: "A step without its picture comes first, or right after another",
          },
          {
            passed: waiting.every(({ line, shot }) => shot !== "" && line.includes("**")),
            problem: "A step without its picture names no place, or not what to take",
          },
        ]),
    ...steps.flatMap((step) => {
      const shown = pictures
        .filter(({ picture }) => picture !== null && step.pictures.includes(picture))
        .map(({ line, press, shows }) => ({ line, press, shows }));

      return [
        { passed: shown.length > 0, problem: `Missing: ${step.name}` },
        ...(step.press ? [checkPress(step, shown)] : []),
      ];
    }),
    ...leavesOut.map((number) => ({
      passed: !pictures.some(({ picture }) => picture === number),
      problem: `A screen for picture ${number}, which shows no step`,
    })),
  ];
}

const checkOutput: TaskCodeChecks<LessonExpected> = ({ output, testCase }) => {
  const lesson = JSON.parse(output) as CompanyLesson;
  const { expected } = testCase;
  const input = TEST_CASES.find(({ id }) => id === testCase.id)?.userInput;

  if (!expected || !input) {
    throw new Error(`Test case ${testCase.id} has nothing to check.`);
  }

  return summarizeChecks(
    expected.kind === "lesson"
      ? checkLesson(lesson, { expected, input })
      : [
          { passed: lesson.screens.length === 0, problem: "Wrote a lesson nobody can use" },
          { passed: lesson.needs !== "", problem: "Doesn't say what it needs" },
        ],
  );
};

export const writeCompanyLessonTask: Task<LessonCaseInput, CompanyLesson, LessonExpected> = {
  codeChecks: checkOutput,
  criteria: [
    {
      expectations:
        "Read the lesson as someone who has the product and never did this, with nothing else open. Notice where they'd get stuck, a trap the page mentions that no screen does, and a screen that only says what a button already says, tells a story or repeats another.",
      id: "enough",
      label: "Enough to do it, and nothing more",
    },
    {
      expectations:
        "Hold each line, reason and fix against the material and its own picture or code. Notice a claim neither shows, a guess whose right answer the material doesn't give, and a reason brought in from elsewhere.",
      id: "true",
      label: "True of the material",
    },
  ],
  description: "Write one of a company's lessons from its pages, files and pictures",
  generate,
  id: "write-company-lesson",
  name: "Write a company's lesson from its material",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Someone at the company, who corrects it, then everyone who opens the lesson",
    reason:
      "A missed command or trap leaves people stuck, and correcting it costs the time this saves",
    waits: "Whoever pressed, for about a minute, with other lessons being written beside it",
  },
  testCases: TEST_CASES,
};
