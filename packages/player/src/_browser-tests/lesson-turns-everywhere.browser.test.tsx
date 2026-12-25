import { type PlayableLibraryStep } from "@zoonk/core/lesson-player/playable-lesson";
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { pressOnPage } from "../_test-utils/activity-player";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { isReadStep } from "../lesson/_utils/lesson-steps";
import { previewEntries } from "../preview/preview-catalog";
import { buildLesson } from "../preview/preview-lesson";
import { explanationStep } from "../preview/preview-steps";

const MAX_REVEALS = 10;
const BEFORE = { text: "This screen comes first.", title: "Before" };
const AFTER = { text: "This screen comes next.", title: "After" };
const SWIPE_PX = 160;

function heading(text: string) {
  return page
    .getByRole("main", { name: "Lesson content" })
    .getByRole("heading", { exact: true, name: text });
}

function textOnScreen(): Element[] {
  const screen = document.querySelector("[data-slot='lesson-screen']");

  return [...(screen?.querySelectorAll("h1, h2, h3, p") ?? [])].filter((element) => {
    const box = element.getBoundingClientRect();
    return box.width > 0 && box.height > 0;
  });
}

function swipeRightFrom(text: Element) {
  text.scrollIntoView({ behavior: "instant", block: "center" });
  const box = text.getBoundingClientRect();
  const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
  const target = document.elementFromPoint(x, y) ?? text;
  const start = new Touch({ clientX: x, clientY: y, identifier: 1, target });
  const end = new Touch({ clientX: x + SWIPE_PX, clientY: y, identifier: 1, target });
  const touches = { bubbles: true, cancelable: true };

  target.dispatchEvent(
    new TouchEvent("touchstart", { ...touches, changedTouches: [start], touches: [start] }),
  );

  target.dispatchEvent(new TouchEvent("touchend", { ...touches, changedTouches: [end] }));
}

function nextFrame() {
  return new Promise((resolve) => {
    requestAnimationFrame(resolve);
  });
}

async function swipeBack() {
  // Some screens load their code as they open.
  await expect.poll(() => textOnScreen().length, { timeout: 5000 }).toBeGreaterThan(0);

  for (const text of textOnScreen()) {
    swipeRightFrom(text);
    // oxlint-disable-next-line no-await-in-loop -- The screen turns before the next try.
    await nextFrame();

    if (heading(BEFORE.title).query()) {
      return;
    }
  }

  await expect.element(heading(BEFORE.title)).toBeVisible();
}

async function readOnUntil(title: string) {
  for (const _ of Array.from({ length: MAX_REVEALS })) {
    if (heading(title).query()) {
      return;
    }

    // oxlint-disable-next-line no-await-in-loop -- Each press shows one more step.
    await pressOnPage("ArrowRight");
  }

  await expect.element(heading(title)).toBeVisible();
}

async function expectRightArrow({ readsOn }: { readsOn: boolean }) {
  if (readsOn) {
    await readOnUntil(AFTER.title);
    await pressOnPage("ArrowLeft");
  } else {
    await pressOnPage("ArrowRight");
  }

  await expect.element(heading(AFTER.title)).not.toBeInTheDocument();
}

/** The right arrow goes past a practice's story, and the left one back through it. */
function turnsPassed(screen: PlayableLibraryStep) {
  const story = screen.kind === "activity" ? screen.guide?.turns[0]?.move : null;
  return story?.kind === "look" && story.press === "continue" ? 1 : 0;
}

/** Variants that take the same keys and touches as another entry here. */
const SAME_INPUT_AS_ANOTHER = new Set([
  "activity-combinationGrid-timesTable",
  "activity-formulaModel-calculator",
  "activity-formulaModel-simulation",
  "activity-guessReveal-cited",
  "activity-guessReveal-money",
  "activity-guessReveal-moneyMillions",
  "activity-lineCrossing-breakEven",
  "activity-patternTester-spreadsheet",
  "explanation-limits",
  "explanation-wide-names",
  "language-listening",
  "language-listening-sound",
  "picture-options-missing",
  "picture-options-pending",
  "picture-pending",
]);

/** A missed screen is built the same as the one being answered. */
const cases = previewEntries
  .filter((entry) => !SAME_INPUT_AS_ANOTHER.has(entry.id))
  .flatMap((entry) =>
    entry.states
      .filter((state) => state !== "checked" && state !== "missed")
      .map((state) => [`${entry.id} (${state})`, entry, state] as const),
  );

describe("turning every screen", () => {
  it.each(cases)("%s", async (_name, entry, state) => {
    const screen = entry.screen(state);

    renderLessonPlayer({
      lesson: buildLesson([explanationStep(BEFORE), screen, explanationStep(AFTER)]),
    });

    await expect.element(heading(BEFORE.title)).toBeVisible();

    await pressOnPage("ArrowRight");

    await expect.element(heading(BEFORE.title)).not.toBeInTheDocument();

    await swipeBack();
    await pressOnPage("ArrowRight");

    await expect.element(heading(BEFORE.title)).not.toBeInTheDocument();

    await expectRightArrow({ readsOn: isReadStep(screen) });

    for (const _ of Array.from({ length: turnsPassed(screen) })) {
      // oxlint-disable-next-line no-await-in-loop -- Each press goes back one turn.
      await pressOnPage("ArrowLeft");

      expect(heading(BEFORE.title).query()).toBeNull();
    }

    await pressOnPage("ArrowLeft");

    await expect.element(heading(BEFORE.title)).toBeVisible();
  });
});
