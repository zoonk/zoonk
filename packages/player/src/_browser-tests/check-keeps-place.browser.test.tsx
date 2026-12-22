import { act } from "@testing-library/react";
import { type PlayableLibraryLesson } from "@zoonk/core/lesson-player/playable-lesson";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { commands, page } from "vitest/browser";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { LESSON_CONTENT_ID } from "../lesson/_utils/lesson-focus";
import { type LessonPlayerAdapters, type LessonPlayerAnswer } from "../lesson/lesson-player-types";
import { missedAnswer, rightAnswer } from "../preview/preview-answers";
import { previewEntries, previewLesson } from "../preview/preview-catalog";
import { type PreviewEntry } from "../preview/preview-entry";
import { localAdapters } from "../preview/preview-lesson";

/** A sound that can't load adds its note to the board whenever the load gives up, check or not. */
const instrument = vi.hoisted(() => () => ({
  ready: Promise.resolve(),
  start: vi.fn(() => vi.fn()),
  stop: vi.fn(),
}));

vi.mock("smplr", () => ({ Soundfont: instrument, SplendidGrandPiano: instrument }));

const SIZES = [
  { fontSize: "100%", height: 844, name: "on a phone", width: 390 },
  { fontSize: "200%", height: 844, name: "on a phone at 200% text", width: 390 },
  { fontSize: "150%", height: 568, name: "on a narrow phone at 150% text", width: 320 },
  { fontSize: "100%", height: 800, name: "on a wide screen", width: 1280 },
] as const;

type Size = (typeof SIZES)[number];

const LARGE_TEXT_PHONES: readonly Size["name"][] = [
  "on a phone at 200% text",
  "on a narrow phone at 150% text",
];

const PHONES: readonly Size["name"][] = ["on a phone", ...LARGE_TEXT_PHONES];
const EVERY_SIZE: readonly Size["name"][] = SIZES.map((size) => size.name);

/**
 * The rows of a board that may grow on a miss: those whose `wrong` answer, once checked, can't share
 * its line with the right one. Such a row's words take their new lines, the rows under it move down
 * by exactly what it grew, and the board's bottom by all of it.
 */
type GrowingRows = { rows: string; wrong: string };

/**
 * The places where a check moves text on purpose. Everything else on the screen holds still. With
 * `grows`, only the wrong rows that wrap change, as `GrowingRows` says. With `appends`, a part the
 * check adds at the board's end, and nothing else, moves the board's bottom.
 */
const MOVES_ON_PURPOSE: readonly {
  appends?: string;
  entries: RegExp;
  grows?: GrowingRows;
  reason: string;
  sizes: readonly Size["name"][];
  within: string;
}[] = [
  {
    entries: /^(?:language-)?(?:reading|listening|fillBlank|reply)/u,
    reason: "below `lg` the word bank sits on the bar and rises with it",
    sizes: PHONES,
    within: '[role="group"][aria-label="Word bank"]',
  },
  {
    entries: /^activity-patternTable$/u,
    reason: "a wrong ending stays in its cell, struck through, with the right form under it",
    sizes: PHONES,
    within: "tbody td:last-child",
  },
  {
    entries: /^activity-combinationGrid/u,
    reason:
      "a wrong square shows the right value where the learner's was, with theirs struck under it in a line every square holds from the start",
    sizes: EVERY_SIZE,
    within: "[data-slot=grid-square]",
  },
  {
    entries: /^activity-processOrder$/u,
    reason: "the steps slide into the right order, in a list that keeps its size",
    sizes: PHONES,
    within: "[data-slides]",
  },
  {
    entries: /^activity-timeline$/u,
    reason: "the events land on their real dates on the line, which keeps its size",
    sizes: PHONES,
    within: "[data-slot=timeline-track]",
  },
  {
    appends: '[aria-label="Your predictions"]',
    entries: /^activity-codeTracer/u,
    reason:
      "predictions the learner made but never stepped past are listed under the code, so the check shows what they said",
    sizes: PHONES,
    within: '[aria-label="Your predictions"]',
  },
  {
    entries: /^activity-labeledDiagram$/u,
    grows: { rows: '[aria-label="Spots to label"] > li', wrong: ".line-through" },
    reason:
      "with large text on a phone a wrong spot can't hold the struck name and the right one on its line, so its row grows to show both",
    sizes: LARGE_TEXT_PHONES,
    within: '[aria-label="Spots to label"]',
  },
];

const BOARD = "[data-slot=activity-canvas]";
const UNREAD = ".sr-only, [aria-hidden=true], [data-slot=bottom-bar]";

type Place = { node: Node; text: string; top: number };

function isShown(element: Element) {
  const box = element.getBoundingClientRect();
  const style = getComputedStyle(element);

  return box.height > 0 && style.visibility !== "hidden" && style.opacity !== "0";
}

/**
 * Where the words themselves start, whatever box holds them. A field draws and scrolls its own
 * words, so they sit where the field does.
 */
function lineTop(node: Text) {
  const field = node.parentElement?.closest("textarea");

  if (field) {
    return field.getBoundingClientRect().top;
  }

  const range = document.createRange();
  range.selectNodeContents(node);

  return range.getClientRects()[0]?.top ?? range.getBoundingClientRect().top;
}

/** Every piece of text and picture a learner can see on the lesson's page, with where it sits on that page. */
function readPlaces(): Place[] {
  const stage = document.querySelector("[data-slot=lesson-stage]");
  const scrolled = document.querySelector(`#${LESSON_CONTENT_ID}`)?.scrollTop ?? 0;

  if (!stage) {
    return [];
  }

  const walker = document.createTreeWalker(stage, NodeFilter.SHOW_TEXT);
  const places: Place[] = [];

  while (walker.nextNode()) {
    const node = walker.currentNode;
    const text = node.textContent?.trim() ?? "";
    const parent = node.parentElement;
    const isRead = parent && !parent.closest(UNREAD);

    if (node instanceof Text && text && isRead && isShown(parent)) {
      places.push({ node, text, top: lineTop(node) + scrolled });
    }
  }

  const boards = [...stage.querySelectorAll(BOARD)].map((node) => ({
    node,
    text: "the board's bottom edge",
    top: node.getBoundingClientRect().bottom + scrolled,
  }));

  // A line of code is drawn hidden from screen readers, which hear it spoken instead.
  const code = [...stage.querySelectorAll("[data-slot=code-line]")].map((node, index) => ({
    node,
    text: `line ${index + 1} of the code`,
    top: node.getBoundingClientRect().top + scrolled,
  }));

  const pictures = [...stage.querySelectorAll("img")]
    .filter((picture) => isShown(picture))
    .map((node) => ({
      node,
      text: `the picture of ${node.alt}`,
      top: node.getBoundingClientRect().top + scrolled,
    }));

  return [...places, ...boards, ...code, ...pictures];
}

function signature(places: readonly Place[]) {
  return places.map((place) => `${place.text}@${place.top.toFixed(1)}`).join("|");
}

/** Waits for the board to be drawn and for everything on the page to stop moving. */
async function settledPlaces() {
  let last = "";

  await vi.waitFor(
    () => {
      const next = signature(readPlaces());
      const isStill = next !== "" && next === last;

      const isLoading =
        document.querySelector(
          "[data-slot=activity-canvas-skeleton], [data-slot=activity-canvas] [data-slot=skeleton]",
        ) !== null;

      last = next;

      if (!isStill || isLoading) {
        throw new Error("The screen is still being drawn.");
      }
    },
    { interval: 60, timeout: 8000 },
  );

  return readPlaces();
}

function rulesFor(entry: PreviewEntry, size: Size) {
  return MOVES_ON_PURPOSE.filter(
    (rule) => rule.entries.test(entry.id) && rule.sizes.includes(size.name),
  );
}

/** How much each of a board's rows grew with the check, counting only the wrong rows that wrap. */
type RowGrowth = { grown: readonly number[]; rows: readonly Element[]; wraps: readonly boolean[] };

function rowHeights(grows: GrowingRows) {
  return [...document.querySelectorAll(grows.rows)].map(
    (row) => row.getBoundingClientRect().height,
  );
}

/** A wrong answer whose right one starts under it, not beside it. */
function wraps(row: Element, wrong: string) {
  const struck = row.querySelector(wrong);
  const right = struck?.nextElementSibling;

  return (
    struck !== null &&
    right !== null &&
    right !== undefined &&
    right.getBoundingClientRect().top >= struck.getBoundingClientRect().bottom - 1
  );
}

function rowGrowth(grows: GrowingRows, before: readonly number[]): RowGrowth {
  const rows = [...document.querySelectorAll(grows.rows)];
  const wrapping = rows.map((row) => wraps(row, grows.wrong));

  const grown = rows.map((row, index) =>
    wrapping[index] ? Math.max(0, row.getBoundingClientRect().height - (before[index] ?? 0)) : 0,
  );

  return { grown, rows, wraps: wrapping };
}

function sum(values: readonly number[]) {
  return values.reduce((total, value) => total + value, 0);
}

/** Text in a row that wraps takes its new line; text under it moves by exactly what grew above. */
function isGrownInto(growth: RowGrowth, node: Node, moved: number) {
  const index = growth.rows.findIndex((row) => row.contains(node));

  if (index === -1) {
    return false;
  }

  return growth.wraps[index] === true || Math.abs(moved - sum(growth.grown.slice(0, index))) < 1;
}

function isMovedOnPurpose({
  entry,
  growth,
  moved,
  now,
  size,
}: {
  entry: PreviewEntry;
  growth: RowGrowth | null;
  moved: number;
  now: Place;
  size: Size;
}) {
  // A sort's separate debrief drops the move controls and the empty correction lines. Its
  // rows can close up, but its source stays in place and a normal check still holds every row.
  if (moved < 0 && entry.group === "Practice") {
    const board = now.node instanceof Element && now.node.matches(BOARD) ? now.node : null;

    if (
      board?.querySelector("[data-slot=categorize-group]") ||
      now.node.parentElement?.closest("[data-slot=categorize-group]")
    ) {
      return true;
    }
  }

  if (growth && now.node instanceof Element && now.node.matches(BOARD)) {
    return moved > 0 && Math.abs(moved - sum(growth.grown)) < 1;
  }

  return rulesFor(entry, size).some(
    (rule) =>
      now.node.parentElement?.closest(rule.within) &&
      (!rule.grows || (growth !== null && isGrownInto(growth, now.node, moved))),
  );
}

/**
 * Where a piece is after the check. A piece React drew again counts as the same piece: the nearest
 * new text with the same words.
 */
function placeAfter({
  after,
  before,
  place,
}: {
  after: readonly Place[];
  before: readonly Place[];
  place: Place;
}) {
  const same = after.find((item) => item.node === place.node);

  if (same) {
    return same;
  }

  const kept = new Set(before.map((item) => item.node));
  const drawnAgain = after.filter((item) => item.text === place.text && !kept.has(item.node));

  return (
    drawnAgain.toSorted(
      (left, right) => Math.abs(left.top - place.top) - Math.abs(right.top - place.top),
    )[0] ?? null
  );
}

function movedText({
  after,
  before,
  entry,
  growth,
  size,
}: {
  after: readonly Place[];
  before: readonly Place[];
  entry: PreviewEntry;
  growth: RowGrowth | null;
  size: Size;
}) {
  return before.flatMap((place) => {
    const now = placeAfter({ after, before, place });
    const moved = now ? now.top - place.top : 0;

    if (!now || Math.abs(moved) < 1 || isMovedOnPurpose({ entry, growth, moved, now, size })) {
      return [];
    }

    return [
      `“${place.text.slice(0, 48)}” moved ${Math.round(now.top - place.top)}px from ${Math.round(place.top)}`,
    ];
  });
}

function mainAction() {
  return document.querySelector<HTMLButtonElement>("[data-slot=bottom-bar] [data-enter]");
}

async function press(name: RegExp) {
  await expect.poll(() => mainAction()?.textContent, { interval: 10 }).toMatch(name);

  mainAction()?.click();
}

function isJudged() {
  const verdict = document.querySelector("[data-slot=verdict-bar]");

  return verdict !== null || mainAction()?.textContent.startsWith("Try again") === true;
}

/** A board judged pair by pair has no Check: with its pairs made, its action waits as Continue. */
async function check() {
  await press(/^(?:Check|Continue|See answer|Send)/u);

  await expect.poll(isJudged, { interval: 10 }).toBe(true);

  return settledPlaces();
}

/** A written answer's check is the server's, so here it comes back as the verdict the case asks for. */
function adaptersFor(lesson: PlayableLibraryLesson, missed: boolean): LessonPlayerAdapters {
  const local = localAdapters(lesson);

  return {
    ...local,
    checkStep: async (input) => {
      const checked = await local.checkStep(input);

      if (checked.status !== "failed") {
        return checked;
      }

      return {
        result: {
          checked: true,
          correctAnswer: null,
          corrections: [],
          expected: null,
          feedback: null,
          isCorrect: !missed,
          keyPoints: null,
          savedMistake: false,
          score: null,
          spelling: null,
        },
        status: "checked",
      };
    },
    hint: async () => ({ status: "failed" }),
  };
}

/** A part the check added at the board's end grows it by its height and the gap above it. */
function appendedGrowth(appends: string): RowGrowth | null {
  const added = document.querySelector(appends);
  const above = added?.previousElementSibling;

  if (!added || !above) {
    return null;
  }

  const { bottom } = added.getBoundingClientRect();
  return { grown: [bottom - above.getBoundingClientRect().bottom], rows: [added], wraps: [true] };
}

/** The text that moved when the answer on the screen was checked. */
async function checkOnce({ entry, size }: { entry: PreviewEntry; size: Size }) {
  const rules = rulesFor(entry, size);
  const grows = rules.find((rule) => rule.grows)?.grows;
  const appends = rules.find((rule) => rule.appends)?.appends;
  const before = await settledPlaces();
  const heights = grows ? rowHeights(grows) : [];
  const isAppended = appends !== undefined && document.querySelector(appends) === null;
  const after = await check();
  const growth = grows ? rowGrowth(grows, heights) : null;
  const appended = isAppended ? appendedGrowth(appends) : null;

  return movedText({ after, before, entry, growth: growth ?? appended, size });
}

async function checkHeldAnswer({
  entry,
  held,
  missed,
  size,
}: {
  entry: PreviewEntry;
  held?: LessonPlayerAnswer;
  missed: boolean;
  size: Size;
}) {
  const lesson = previewLesson(entry, missed ? "missed" : "checked");
  const [first] = lesson.steps;
  const firstAnswer = held ?? (first && (missed ? missedAnswer(first) : rightAnswer(first)));

  const adapters = adaptersFor(lesson, missed);

  // A guess passed as firstAnswer opens already revealed, so pick it on the screen.
  if (first?.kind === "hook" && first.content.variant === "guess" && firstAnswer?.kind === "hook") {
    const option = first.content.options.find((item) => item.id === firstAnswer.optionId)!;

    renderLessonPlayer({ adapters, lesson });
    await page.getByRole("radio", { name: option.text }).click();
  } else {
    await act(async () => {
      renderLessonPlayer({ adapters, firstAnswer, lesson });
    });
  }

  const moved = await checkOnce({ entry, size });

  if (!mainAction()?.textContent.startsWith("Try again")) {
    return moved;
  }

  await press(/^Try again/u);

  await expect.poll(() => mainAction()?.textContent, { interval: 10 }).toMatch(/^(?:Check|Send)/u);

  return [...moved, ...(await checkOnce({ entry, size }))];
}

/**
 * Misses that show more than the preview's own: marks that need every entry in the key.
 */
const MORE_MISSES: Readonly<Record<string, { held: LessonPlayerAnswer; try: string }>> = {
  "activity-sourceComparison": {
    held: { answer: { ids: ["p2", "p1b"], kind: "selection" }, kind: "activity" },
    try: "a miss needing every key entry",
  },
};

/** Variants whose check runs through the same code as another entry here. */
const SAME_CHECK_AS_ANOTHER = new Set([
  "activity-formulaModel-calculator",
  "activity-guessReveal-money",
  "activity-guessReveal-moneyMillions",
  "activity-patternTester-spreadsheet",
  "language-listening-sound",
]);

/** Screens whose own layout changes with the width; every other screen is checked on phones only. */
const LAYOUT_BY_WIDTH = new Set([
  "activity-codeRunner",
  "activity-keyboardFretboard-byEar",
  "activity-lineCrossing",
  "activity-notationPlayer",
  "activity-patternTable",
  "activity-rhythmTapper",
  "language-fillBlank",
  "language-reading",
  "listening",
  "picture-question",
]);

function casesFor(entry: PreviewEntry, size: Size) {
  if (SAME_CHECK_AS_ANOTHER.has(entry.id)) {
    return [];
  }

  if (!PHONES.includes(size.name) && !LAYOUT_BY_WIDTH.has(entry.id)) {
    return [];
  }

  const more = MORE_MISSES[entry.id];

  const tries: readonly {
    held?: LessonPlayerAnswer;
    missed: boolean;
    state: "checked" | "missed";
    try: string;
  }[] = [
    { missed: false, state: "checked", try: "a right answer" },
    { missed: true, state: "missed", try: "a miss" },
    ...(more ? [{ ...more, missed: true, state: "missed" as const }] : []),
  ];

  return tries
    .filter((item) => entry.states.includes(item.state))
    .map((item) => ({ ...item, entry, id: entry.id, size, sizeName: size.name }));
}

const HARNESS_VIEWPORT = { height: 720, width: 1280 };

const DEVICE_DEFAULTS = {
  colorScheme: "light" as const,
  contrast: "no-preference" as const,
  forcedColors: "none" as const,
  reducedMotion: "no-preference" as const,
};

/** A rhythm is tapped after the sound's set-up, which a learner who skipped it never sees again. */
const DEVICE_DELAY_KEY = "zoonk:rhythm-device-delay";

describe("what's on a question's screen when its answer is checked", () => {
  beforeAll(async () => {
    await commands.emulateMedia({ reducedMotion: "reduce" });
  });

  beforeEach(() => localStorage.setItem(DEVICE_DELAY_KEY, "skipped"));

  afterEach(() => {
    localStorage.removeItem(DEVICE_DELAY_KEY);
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    document.documentElement.style.removeProperty("font-size");
    await page.viewport(HARNESS_VIEWPORT.width, HARNESS_VIEWPORT.height);
    await commands.emulateMedia(DEVICE_DEFAULTS);
  });

  describe.each(SIZES)("$name", (size) => {
    beforeAll(async () => {
      document.documentElement.style.fontSize = size.fontSize;
      await page.viewport(size.width, size.height);
    });

    it.each(previewEntries.flatMap((entry) => casesFor(entry, size)))(
      "stays where it was: $id, $try",
      async ({ entry, held, missed }) => {
        vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
        const moved = await checkHeldAnswer({ entry, held, missed, size });

        expect(moved).toStrictEqual([]);
      },
    );
  });
});
