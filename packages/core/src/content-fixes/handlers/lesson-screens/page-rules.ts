import { hasOnlyCodeParts, readCodeText } from "../../../brands/lesson-drafts/code-text";
import { type DraftScreen } from "../../../brands/lesson-drafts/draft-contract";
import { type DraftProblem } from "../../../brands/lesson-drafts/draft-problem";
import { findLessonProblems } from "../../../brands/lesson-drafts/draft-problems";
import { type LiveStep, readLessonSteps } from "../../../brands/lesson-drafts/from-steps";
import { MAX_COMPANY_SCREENS } from "../../../brands/lessons/contract";
import { PAGE_LESSON_LIMITS } from "../../../brands/lessons/page-lesson-limits";
import {
  type StepContentByKind,
  safeParseStepContent,
} from "../../../library/steps/contract/step-contract";
import { type ScreenList } from "./schema";

type Explanation = StepContentByKind["explanation"];

const SHOW_IT =
  "Take a picture of the product at this moment, attach it, and put it here as attachment: { id, alt }.";

const NO_QUIZ =
  "a lesson on your page shows the product and never tests anyone. Make it an explanation with a real picture, or code, and one line.";

/** How far a ring may pass its frame, which is what rounding a share can move it. */
const EDGE = 0.01;

const EXPLANATION_PARTS: ReadonlySet<string> = new Set([
  "action",
  "compare",
  "frame",
  "image",
  "ring",
  "text",
  "title",
  "video",
  "visual",
] satisfies (keyof Explanation)[]);

function ringForms({
  content: { action, frame, ring },
  isLast,
  path,
}: {
  content: Pick<Explanation, "action" | "frame" | "ring">;
  isLast: boolean;
  path: string;
}): string[] {
  const isInside =
    !frame ||
    !ring ||
    (ring.x >= frame.x - EDGE &&
      ring.y >= frame.y - EDGE &&
      ring.x + ring.width <= frame.x + frame.width + EDGE &&
      ring.y + ring.height <= frame.y + frame.height + EDGE);

  return [
    !isInside &&
      `${path}.ring: it's outside the part of the picture this screen shows, so nobody sees it. Widen the frame to hold it. Both are shares of the whole picture.`,
    ring &&
      isLast &&
      action &&
      `${path}.ring: on the last screen people press the button under it. Leave the ring out.`,
  ].filter((problem) => typeof problem === "string");
}

function visualForms(
  { action, compare, image, text, visual }: Explanation,
  path: string,
): unknown[] {
  const isBars = visual?.kind === "chart" && visual.chart === "bar" && visual.series.length === 1;

  const shown = [image, visual, compare, readCodeText(text)].filter(Boolean).length;

  return [
    visual && !isBars && `${path}.visual: use a bar chart with one series.`,
    shown > 1 &&
      `${path}: a picture, code, bars and a comparison don't share a screen. Give each its own.`,
    action !== undefined &&
      Boolean(visual ?? compare) &&
      `${path}.action: a screen with bars or a comparison has no button.`,
  ];
}

function textForm(text: string, path: string): false | string {
  if (readCodeText(text)) {
    return (
      !hasOnlyCodeParts(text) &&
      `${path}.text: with code or a table, it's one line on what to notice, the code blocks and tables one after the other, then, if you need them, a table of what may go wrong (what it says, what to do) and one line on why. Nothing between the blocks, and up to ${String(PAGE_LESSON_LIMITS.tableColumns)} columns in a table.`
    );
  }

  return (
    text.trim().includes("\n") && `${path}.text: say it in one line, without lists or line breaks.`
  );
}

function sortForms(
  { check, data, fields, image, practice, template }: StepContentByKind["activity"],
  path: string,
): string[] {
  if (template !== "categorize" || check.kind !== "interaction") {
    return [`${path}: ${NO_QUIZ} Only cases to sort may use an activity, as template: categorize.`];
  }

  return (data ?? image ?? practice ?? fields.drawn ?? fields.excerpt)
    ? [`${path}: a sort has only its prompt, groups, items and check. Leave the rest out.`]
    : [];
}

/** What a screen may hold elsewhere, and a page's lesson has no place for. */
function formProblems(
  { content, kind }: Pick<LiveStep, "content" | "kind">,
  { isLast, path }: { isLast: boolean; path: string },
): string[] {
  if (kind === "hook") {
    const { data } = safeParseStepContent("hook", content);

    if (data?.variant !== "guess") {
      return data
        ? [`${path}: open with the result people get, in a picture, or with a guess.`]
        : [];
    }

    return (data.image ?? data.visual)
      ? [`${path}: a guess has only its question and options.`]
      : [];
  }

  if (kind === "activity") {
    const { data } = safeParseStepContent("activity", content);
    return data ? sortForms(data, path) : [];
  }

  if (kind !== "explanation") {
    return [`${path}.kind: ${NO_QUIZ}`];
  }

  const { data } = safeParseStepContent("explanation", content);

  if (!data) {
    return [];
  }

  const extra = Object.keys(data).find((part) => !EXPLANATION_PARTS.has(part));

  return [
    extra && `${path}.${extra}: leave it out. A screen shows one thing and says one line, in text.`,
    textForm(data.text, path),
    ...visualForms(data, path),
    ...ringForms({ content: data, isLast, path }),
  ].filter((problem) => typeof problem === "string");
}

const ROW = /^(?<list>bars|blocks|cases|fixes|groups|options|others)\.(?<id>[^.]+)/u;

/** Rows go by their place, since nobody else sees the ids a draft gives them. */
function toFieldPath(field: string, screen: DraftScreen): string {
  const { id, list } = ROW.exec(field)?.groups ?? {};
  const rows: unknown = Object.entries(screen).find(([key]) => key === list)?.[1];

  const place = Array.isArray(rows) ? rows.findIndex((row: { id?: unknown }) => row.id === id) : -1;

  if (place !== -1) {
    return `.${field.replace(ROW, `${list ?? ""}[${String(place)}]`)}`;
  }

  // A picture and a screen's place are the whole screen's.
  return field === "picture" || field === "screen"
    ? ""
    : `.${field.replace(/^link/u, "action").replace(/^name$/u, "title")}`;
}

const {
  bars,
  cases,
  codeLines,
  fixes,
  groups,
  guesses,
  minBars,
  minCases,
  minGroups,
  minScreens,
  name,
  whichPictures,
} = PAGE_LESSON_LIMITS;

function fillInWords(field: string, screen?: DraftScreen): string {
  if (field === "bars") {
    return `use ${String(minBars)} to ${String(bars)} bars.`;
  }

  if (field === "groups") {
    return `use ${String(minGroups)} or ${String(groups)} groups.`;
  }

  if (field === "source") {
    return "say who counted, and when.";
  }

  if (field === "options") {
    return screen?.type === "which"
      ? `use ${String(whichPictures)} real pictures, one done right and one with a mistake people really make.`
      : "give two to four answers.";
  }

  return field === "others" ? "compare with one to three other ways." : "it's empty. Fill it in.";
}

function tooLongWords(field: string): string {
  if (field === "fixes") {
    return `${String(fixes)} rows at most. Keep the ones people really meet.`;
  }

  if (field === "name") {
    return `${String(name)} characters at most, since it's a name in a list.`;
  }

  return field.startsWith("blocks.")
    ? `more than ${String(codeLines)} lines. Show the part this screen is about.`
    : "too long to read at a glance. Say only what this screen shows, or split it into two.";
}

const WORDS: Record<
  DraftProblem["code"],
  string | ((field: string, screen?: DraftScreen) => string)
> = {
  addScreen: `a lesson on your page has at least ${String(minScreens)}.`,
  answerNext: "a guess goes right before the screen that shows its answer. Put that one next.",
  caseCount: `use ${String(minCases)} to ${String(cases)} cases.`,
  commandFirst:
    "the first screen shows what they'll have. Show only what it prints, and the command later, after the file it needs.",
  emptyGroup: "no case goes here. Add one, or leave the group out.",
  endOnProduct: "end on a picture of your product, or on its code.",
  fillIn: fillInWords,
  notAddress: "use an https address, an email or a phone number that opens.",
  notNumber: "a bar needs a number.",
  oneRight: "exactly one is right.",
  oneUnit: "every bar has the same unit.",
  openOnResult: `the first screen shows the finished result: a picture, what a terminal prints, or a guess about it. ${SHOW_IT}`,
  pickCover: "pick a cover.",
  pickPicture: `words alone don't show anything. ${SHOW_IT}`,
  tooLong: tooLongWords,
  tooManyGuesses: `${String(guesses)} guesses at most, or one sort.`,
  tooManyScreens: `a lesson on your page has ${String(MAX_COMPANY_SCREENS)} at most. Keep one task, and put another in a lesson of its own.`,
  twoButtons: "a screen has one button.",
};

function toSentence({ code, field }: DraftProblem, screen?: DraftScreen): string {
  const words = WORDS[code];
  return typeof words === "string" ? words : words(field, screen);
}

type Judged = {
  /** The screen's place, or -1 for what the whole lesson lacks. */
  index: number;
  sentence: string;
};

/**
 * What the maker's own judge says of a lesson that came as steps, in words for whoever wrote it. One
 * with a screen the maker has no place for is judged once that's gone.
 */
function judge(
  steps: readonly LiveStep[],
  { language, toPath }: { language: string; toPath: (index: number) => string },
): Judged[] {
  const read = readLessonSteps(steps, language);

  if (!read) {
    return [];
  }

  return findLessonProblems({ ...read, language }).map((problem) => {
    const { field, screenId } = problem;
    const index = read.screens.findIndex(({ id }) => id === screenId);
    const screen = read.screens[index];

    if (screen) {
      return {
        index,
        sentence: `${toPath(index)}${toFieldPath(field, screen)}: ${toSentence(problem, screen)}`,
      };
    }

    const last = steps.length - 1;

    // The lesson's button is on its last screen.
    return field.startsWith("action")
      ? { index: last, sentence: `${toPath(last)}.${field}: ${toSentence(problem)}` }
      : { index, sentence: `${field}: ${toSentence(problem)}` };
  });
}

const toScreenPath = (index: number) => `screens[${String(index)}]`;

/** What keeps one screen from staying in its lesson, once it says something else. */
export function pageScreenProblems({
  language,
  stepId,
  steps,
}: {
  language: string;
  stepId: string;
  steps: readonly LiveStep[];
}): string[] {
  const index = steps.findIndex((step) => step.id === stepId);
  const step = steps[index];

  return step
    ? [
        ...formProblems(step, { isLast: index === steps.length - 1, path: "content" }),
        ...judge(steps, { language, toPath: () => "content" }).flatMap((found) =>
          found.index === index ? [found.sentence] : [],
        ),
      ]
    : [];
}

export function pageLessonProblems({
  language,
  list,
  steps,
}: {
  language: string;
  list: ScreenList;
  steps: readonly LiveStep[];
}): string[] {
  return [
    ...(list.ideas ? ["ideas: a lesson on your page has no map. Leave them out."] : []),
    ...list.screens.flatMap((entry, index) =>
      [
        entry.picture &&
          `${toScreenPath(index)}.picture: our AI can't draw your product as it is, and people follow what they see. ${SHOW_IT}`,
        (entry.highlight ?? entry.citation) &&
          `${toScreenPath(index)}: leave highlight and citation out. **Bold** marks the word that matters.`,
      ].filter((problem) => typeof problem === "string"),
    ),
    ...steps.flatMap((step, index) =>
      formProblems(step, { isLast: index === steps.length - 1, path: toScreenPath(index) }),
    ),
    ...judge(steps, { language, toPath: toScreenPath }).map(({ sentence }) => sentence),
  ];
}
