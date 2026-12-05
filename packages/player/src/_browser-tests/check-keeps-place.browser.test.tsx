import { type PlayableLibraryLesson } from "@zoonk/core/lesson-player/playable-lesson";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { atViewport } from "../_test-utils/browser-viewport";
import { onDevice } from "../_test-utils/device-media";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { LESSON_CONTENT_ID } from "../lesson/_utils/lesson-focus";
import { type LessonPlayerAdapters } from "../lesson/lesson-player-types";
import { missedAnswer, rightAnswer } from "../preview/preview-answers";
import { previewEntries, previewLesson } from "../preview/preview-catalog";
import { type PreviewEntry } from "../preview/preview-entry";
import { localAdapters } from "../preview/preview-lesson";

const SIZES = [
  { fontSize: "100%", height: 844, name: "on a phone", width: 390 },
  { fontSize: "200%", height: 844, name: "on a phone at 200% text", width: 390 },
  { fontSize: "100%", height: 800, name: "on a wide screen", width: 1280 },
] as const;

type Size = (typeof SIZES)[number];

const PHONES: readonly Size["name"][] = ["on a phone", "on a phone at 200% text"];
const EVERY_SIZE: readonly Size["name"][] = SIZES.map((size) => size.name);

/**
 * The places where a check moves text on purpose. Everything else on the screen holds still. A board
 * that `grows` adds room at its own bottom, under everything that was on it.
 */
const MOVES_ON_PURPOSE: readonly {
  entries: RegExp;
  grows?: boolean;
  reason: string;
  sizes: readonly Size["name"][];
  within?: string;
}[] = [
  {
    entries: /^(?:language-)?(?:reading|listening|fillBlank)/u,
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
    entries: /^activity-processOrder$/u,
    reason: "the steps slide into the right order, in a list that keeps its size",
    sizes: EVERY_SIZE,
    within: "[data-slides]",
  },
  {
    entries: /^activity-timeline$/u,
    reason: "the events land on their real dates on the line, which keeps its size",
    sizes: EVERY_SIZE,
    within: "[data-slot=timeline-track]",
  },
  {
    entries: /^activity-labeledDiagram$/u,
    grows: true,
    reason:
      "at 200% text a wrong spot can't hold the struck name and the right one on its line, so its row grows to show both",
    sizes: ["on a phone at 200% text"],
    within: '[aria-label="Spots to label"]',
  },
  {
    entries: /^activity-sourceComparison$/u,
    grows: true,
    reason:
      "at 200% text the key to the marks takes a second line under the sources, below everything on the board",
    sizes: ["on a phone at 200% text"],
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

  const pictures = [...stage.querySelectorAll("img")]
    .filter((picture) => isShown(picture))
    .map((node) => ({
      node,
      text: `the picture of ${node.alt}`,
      top: node.getBoundingClientRect().top + scrolled,
    }));

  return [...places, ...boards, ...pictures];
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
    { interval: 120, timeout: 8000 },
  );

  return readPlaces();
}

function isMovedOnPurpose({ entry, now, size }: { entry: PreviewEntry; now: Place; size: Size }) {
  return MOVES_ON_PURPOSE.some(
    (rule) =>
      rule.entries.test(entry.id) &&
      rule.sizes.includes(size.name) &&
      ((rule.within && now.node.parentElement?.closest(rule.within)) ||
        (rule.grows && now.node instanceof Element && now.node.matches(BOARD))),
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
  size,
}: {
  after: readonly Place[];
  before: readonly Place[];
  entry: PreviewEntry;
  size: Size;
}) {
  return before.flatMap((place) => {
    const now = placeAfter({ after, before, place });

    if (!now || Math.abs(now.top - place.top) < 1 || isMovedOnPurpose({ entry, now, size })) {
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
  await expect.poll(() => mainAction()?.textContent).toMatch(name);
  mainAction()?.click();
}

function isJudged() {
  const verdict = document.querySelector("[data-slot=verdict-bar]");

  return verdict !== null || mainAction()?.textContent.startsWith("Try again") === true;
}

/** A board judged pair by pair has no Check: with its pairs made, its action waits as Continue. */
async function check() {
  await press(/^(?:Check|Continue)/u);
  await expect.poll(isJudged).toBe(true);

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
  };
}

async function checkHeldAnswer({
  entry,
  missed,
  size,
}: {
  entry: PreviewEntry;
  missed: boolean;
  size: Size;
}) {
  const lesson = previewLesson(entry, missed ? "missed" : "checked");
  const [first] = lesson.steps;
  const held = first && (missed ? missedAnswer(first) : rightAnswer(first));

  renderLessonPlayer({ adapters: adaptersFor(lesson, missed), firstAnswer: held, lesson });

  const before = await settledPlaces();
  const after = await check();
  const moved = movedText({ after, before, entry, size });

  if (!mainAction()?.textContent.startsWith("Try again")) {
    return moved;
  }

  await press(/^Try again/u);
  await expect.poll(() => mainAction()?.textContent).toMatch(/^Check/u);

  const again = await settledPlaces();
  const second = await check();

  return [...moved, ...movedText({ after: second, before: again, entry, size })];
}

/** A guess gets no verdict: the lesson's next screen answers it. */
const NEVER_CHECKED = new Set(["hook-guess"]);

function casesFor(entry: PreviewEntry, size: Size) {
  if (NEVER_CHECKED.has(entry.id)) {
    return [];
  }

  const tries = [
    { missed: false, state: "checked", try: "a right answer" },
    { missed: true, state: "missed", try: "a miss" },
  ] as const;

  return tries
    .filter((item) => entry.states.includes(item.state))
    .map((item) => ({ ...item, entry, id: entry.id, size, sizeName: size.name }));
}

const CASES = SIZES.flatMap((size) => previewEntries.flatMap((entry) => casesFor(entry, size)));

/** A rhythm is tapped after the sound's set-up, which a learner who skipped it never sees again. */
const DEVICE_DELAY_KEY = "zoonk:rhythm-device-delay";

describe("what's on a question's screen when its answer is checked", () => {
  beforeEach(() => localStorage.setItem(DEVICE_DELAY_KEY, "skipped"));

  afterEach(() => {
    localStorage.removeItem(DEVICE_DELAY_KEY);
    vi.restoreAllMocks();
  });

  it.each(CASES)("stays where it was: $id, $try, $sizeName", async ({ entry, missed, size }) => {
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    document.documentElement.style.fontSize = size.fontSize;

    onTestFinished(() => {
      document.documentElement.style.removeProperty("font-size");
    });

    await onDevice({ reducedMotion: "reduce" }, () =>
      atViewport(size, async () => {
        const moved = await checkHeldAnswer({ entry, missed, size });

        expect(moved).toStrictEqual([]);
      }),
    );
  });
});
