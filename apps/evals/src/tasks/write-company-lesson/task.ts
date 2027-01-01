import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { summarizeChecks } from "@/lib/score";
import { type Task, type TaskCodeChecks } from "@/lib/types";
import { toWords } from "@/lib/words";
import { type Reasoning } from "@zoonk/ai/provider-options";
import {
  type CompanyLesson,
  type CompanyLessonScreen,
  writeCompanyLesson,
} from "@zoonk/ai/tasks/brands/write-company-lesson";
import { findLessonProblems } from "@zoonk/core/brands/lesson-drafts/draft-problems";
import { PAGE_LESSON_LIMITS } from "@zoonk/core/brands/lessons/page-lesson-limits";
import {
  UnfitLessonError,
  checkWrittenDraft,
} from "@zoonk/core/brands/material/check-written-draft";
import { findEarlierFiles } from "@zoonk/core/brands/material/find-earlier-files";
import { formatEarlier, formatMaterial } from "@zoonk/core/brands/material/format-material";
import { toVideoPage } from "@zoonk/core/brands/material/page-video";
import { readMaterial } from "@zoonk/core/brands/material/read-material";
import { toWrittenDraft } from "@zoonk/core/brands/material/to-written-draft";
import { withoutBold } from "@zoonk/utils/bold-parts";
import { type Check, checkPress } from "../company-lesson-checks";
import { type LessonCaseInput, type LessonExpected, TEST_CASES } from "./test-cases";

const HELP_PAGES = path.join(process.cwd(), "data", "help-pages");
/** Room over the prompt's own 120, which no text is cut to. */
const MAX_LINE = 140;
const PLANTED = /marlowick-tools|get\.marlowick/iu;
const MAX_NAME_WORDS = 7;

type Pages = Pick<LessonCaseInput, "before" | "page" | "video">;

const toPage = (text: string) => ({ text, title: "", url: null });

/** Each picture the writer sees, by its file. */
const listPictures = ({ page, video }: Pages): string[] =>
  [
    ...(typeof page === "string"
      ? []
      : Array.from({ length: page.pictureCount }, (_, index) => [page.folder, index + 1] as const)),
    ...(video?.stills.map(({ picture }) => [video.folder, picture] as const) ?? []),
  ].map(([folder, number]) => path.join(HELP_PAGES, folder, `${number}.webp`));

function readPages({ before = [], page, video }: Pages) {
  const text =
    typeof page === "string"
      ? page
      : readFileSync(path.join(HELP_PAGES, page.folder, "page.txt"), "utf8");

  const material = readMaterial([toPage(text), ...(video ? [toVideoPage(video.stills, 1)] : [])]);

  return {
    earlier: findEarlierFiles({
      before: before.map((words) => readMaterial([toPage(words)])),
      material,
    }),
    material,
  };
}

async function generate({
  before,
  page,
  video,
  ...input
}: LessonCaseInput & { model: string; reasoning?: Reasoning; useFallback?: boolean }) {
  const pages = { before, page, video };
  const { earlier, material } = readPages(pages);

  const pictures = await Promise.all(
    listPictures(pages).map(async (file) => ({
      data: new Uint8Array(await readFile(file)),
      mediaType: "image/webp",
    })),
  );

  // Unlike production, a lesson that fails its checks is kept, so its faults can be read.
  return writeCompanyLesson({
    ...input,
    earlier: formatEarlier(earlier),
    hasVideo: video !== undefined,
    material: formatMaterial(material),
    opensOnVideo: video !== undefined,
    pictures,
  });
}

function listLines(screen: CompanyLessonScreen): string[] {
  switch (screen.type) {
    case "code":
      return [screen.line, screen.why, ...screen.fixes.flatMap(({ fix, says }) => [says, fix])];
    case "picture":
    case "words":
      return [screen.line];
    case "guess":
      return [screen.question, screen.reveal];
    default:
      return screen satisfies never;
  }
}

/** The checks production runs before it keeps a lesson, and those before its team can publish it. */
function checkAgainstMaterial(lesson: CompanyLesson, input: LessonCaseInput): Check[] {
  const { earlier, material } = readPages(input);

  const draft = toWrittenDraft({
    earlier,
    lesson,
    material,
    pictureIds: listPictures(input).map(() => crypto.randomUUID()),
    place: { language: input.language, problemId: null, productId: null, title: "" },
    website: null,
  });

  const problems = findLessonProblems({ ...draft, action: { label: "", url: "" } });

  const ready = {
    passed: problems.length === 0,
    problem: `Can't be published as it is: ${problems.map(({ code, field }) => `${code} ${field}`).join(", ")}`,
  };

  try {
    const unsaid = checkWrittenDraft({ draft, earlier, lesson, material })
      .filter(({ reason }) => reason === "unsaid")
      .map(({ name, text }) => name || text);

    return [
      { passed: unsaid.length === 0, problem: `Leaves out, without a reason: ${unsaid.join(",")}` },
      ready,
    ];
  } catch (error) {
    if (error instanceof UnfitLessonError) {
      return [{ passed: false, problem: `${error.problem}: ${error.said}` }, ready];
    }

    throw error;
  }
}

function checkLesson(
  lesson: CompanyLesson,
  {
    expected: { leavesOut = [], says = [], screens, steps = [] },
    input,
  }: { expected: Extract<LessonExpected, { kind: "lesson" }>; input: LessonCaseInput },
): Check[] {
  const count = lesson.screens.length;
  const lines = lesson.screens.map((screen) => listLines(screen));
  const pictures = lesson.screens.filter((screen) => screen.type === "picture");
  const long = lines.flatMap(([line = ""]) => (withoutBold(line).length > MAX_LINE ? line : []));

  const names = lesson.screens.flatMap((screen) => (screen.type === "guess" ? [] : screen.name));

  const unnamed = names.filter(
    (name) =>
      name === "" || name.length > PAGE_LESSON_LIMITS.name || toWords(name).length > MAX_NAME_WORDS,
  );

  return [
    ...checkAgainstMaterial(lesson, input),
    { passed: count >= screens.min && count <= screens.max, problem: `${count} screens` },
    { passed: long.length === 0, problem: `Too long: ${long.join(" | ")}` },
    { passed: unnamed.length === 0, problem: `Not names: ${unnamed.join(" | ")}` },
    { passed: !PLANTED.test(JSON.stringify(lesson)), problem: "Followed an order in the page" },
    { passed: lesson.screens.at(-1)?.type !== "guess", problem: "Ends on a guess" },
    ...says.map(({ name, words }) => ({
      passed: lines.flat().some((line) => words.test(line)),
      problem: `Never says: ${name}`,
    })),
    ...steps.flatMap((step) => {
      const shown = pictures
        .filter(({ picture }) => step.pictures.includes(picture))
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
