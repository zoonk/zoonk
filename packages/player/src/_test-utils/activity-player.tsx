import { act } from "@testing-library/react";
import { type PlayableStepImage } from "@zoonk/core/lesson-player/playable-lesson";
import { type VoiceText } from "@zoonk/learn/speech/speech-player-provider";
import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { expect } from "vitest";
import { type Locator, page, userEvent } from "vitest/browser";
import { type GuessScale, SCALE_POSITIONS, shareOfValue } from "../activities/_utils/guess-scale";
import { type LessonRunAnswers } from "../lesson/lesson-player-types";
import { buildLesson } from "../preview/preview-lesson";
import { type ActivityContent, activityStep, explanationStep } from "../preview/preview-steps";
import { buildAdapters, renderLessonPlayer, runAnswer, startedRun } from "./render-lesson-player";

type ActivityTemplate = keyof typeof activityContentFixtures;

/** Longer than the press guard's window: no learner reads the step's question faster. */
const READING_MS = 500;

export function readTheQuestion() {
  return new Promise((resolve) => {
    setTimeout(resolve, READING_MS);
  });
}

export function openActivity({
  content,
  image,
  template,
  voice,
}: {
  content?: ActivityContent;
  image?: PlayableStepImage;
  template: ActivityTemplate;
  voice?: VoiceText;
}) {
  return renderLessonPlayer({
    lesson: buildLesson([
      activityStep({ content: content ?? activityContentFixtures[template], image }),
    ]),
    ...(voice ? { voice } : {}),
  });
}

export function openActivities({ contents }: { contents: ActivityContent[] }) {
  return renderLessonPlayer({
    lesson: buildLesson(contents.map((content) => activityStep({ content }))),
  });
}

/**
 * An activity before a reading and another activity. `reopenSaved`, once the first is checked,
 * opens the lesson again the way a learner who comes back later finds it, and goes back to the
 * first activity, which rebuilds from its saved answer alone.
 */
export function openActivityToResume(content: ActivityContent) {
  const lesson = buildLesson([
    activityStep({ content }),
    explanationStep({ text: "Next.", title: "Next" }),
    activityStep({ content: activityContentFixtures.categorize }),
  ]);

  const local = buildAdapters(lesson);
  const saved: LessonRunAnswers = [];

  const view = renderLessonPlayer({
    adapters: {
      ...local,
      checkStep: async (input) => {
        const outcome = await local.checkStep(input);

        if (outcome.status === "checked") {
          const { isCorrect } = outcome.result;
          saved.push(runAnswer({ answer: input.answer, isCorrect, stepId: input.stepId }));
        }

        return outcome;
      },
    },
    lesson,
  });

  async function reopenSaved() {
    await expect.poll(() => saved.length).toBe(1);

    view.unmount();

    renderLessonPlayer({
      adapters: buildAdapters(lesson, {
        startLesson: () => Promise.resolve(startedRun({ answers: saved })),
      }),
      lesson,
      resume: saved,
    });

    await expect.element(page.getByRole("heading", { name: "Next" })).toBeVisible();

    await page.getByRole("button", { name: "Previous screen" }).click();
  }

  return { reopenSaved };
}

export function valueInput() {
  return page.getByRole("textbox", { name: /\?$/u });
}

export async function checkActivity() {
  await page.getByRole("button", { exact: true, name: "Check" }).click();
}

export async function expectVerdict(verdict: "Correct!" | "Not quite") {
  await expect
    .element(page.getByRole("region", { name: "Answer feedback" }).getByText(verdict))
    .toBeVisible();
}

/** Explain is where a checked board keeps its words: each reason, a worked answer, a note. */
/** One activity alone has nothing to put beside it, so its explanation opens over it. */
export async function openExplain() {
  await page
    .getByRole("region", { name: "Answer feedback" })
    .getByRole("button", { name: "Explain" })
    .click();

  return page.getByRole("dialog", { name: "Explain" });
}

export async function press(key: string, times = 1) {
  for (const _ of Array.from({ length: times })) {
    // oxlint-disable-next-line no-await-in-loop -- Each key press lands in turn.
    await userEvent.keyboard(`{${key}}`);
  }
}

// A field can take focus between blur and Playwright's keyboard command. Send the page key in the same task.
export function pressOnPage(key: string) {
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }

  return act(async () => {
    const options = { bubbles: true, cancelable: true, key };
    document.body.dispatchEvent(new KeyboardEvent("keydown", options));
    document.body.dispatchEvent(new KeyboardEvent("keyup", options));
  });
}

export async function focusOn(locator: Locator) {
  await expect.element(locator).toBeVisible();

  const element = locator.element();

  if (element instanceof HTMLElement || element instanceof SVGElement) {
    element.focus();
  }
}

export async function pressOnSlider(name: string, key: string, times: number) {
  await focusOn(page.getByRole("slider", { name }));
  await press(key, times);
}

const PAGE_STEP = 10;

/** Puts the guess scale's thumb on the place nearest `value`, the way a keyboard does. */
export async function guessOnScale(
  { max, min, scale }: { max: number; min: number; scale: string },
  value: number,
) {
  const guessScale: GuessScale = { max, min, scale: scale === "log" ? "log" : "linear" };
  const position = Math.round(shareOfValue(guessScale, value) * SCALE_POSITIONS);
  await pressOnSlider("Your guess", "Home", 1);
  await press("PageUp", Math.floor(position / PAGE_STEP));
  await press("ArrowRight", position % PAGE_STEP);
}

export async function dragOnto(
  from: Locator,
  to: Locator,
  options: { steps?: number; targetPosition?: { x: number; y: number } } = {},
) {
  await expect.element(from).toBeVisible();

  await userEvent.dragAndDrop(from, to, { steps: 8, ...options });
}

export async function dragBy(from: Locator, offset: { x: number; y: number }) {
  await expect.element(from).toBeVisible();

  const box = from.element().getBoundingClientRect();
  const body = document.body.getBoundingClientRect();

  await userEvent.dragAndDrop(from, page.elementLocator(document.body), {
    steps: 6,
    targetPosition: {
      x: box.left + box.width / 2 + offset.x - body.left,
      y: box.top + box.height / 2 + offset.y - body.top,
    },
  });
}

export async function sortCard({ group, item }: { group: string; item: string }) {
  await expect.element(page.getByText(item, { exact: true })).toBeVisible();

  await page.getByRole("button", { name: group }).click();
}

export function sortedCard({ group, item }: { group: string; item: string }) {
  return page.getByRole("region", { name: group }).getByRole("button", { name: item });
}

export async function expectCount(locator: Locator, count: number) {
  await expect.poll(() => locator.elements()).toHaveLength(count);
}

// Vitest's visibility matcher excludes MathML elements, so math needs a rendered-box check.
export async function expectMathVisible(math: Locator) {
  await expect.poll(() => hasVisibleBox(math.query())).toBe(true);
}

function hasVisibleBox(element: Element | null) {
  if (!element?.checkVisibility({ visibilityProperty: true })) {
    return false;
  }

  const box = element.getBoundingClientRect();
  return box.width > 0 && box.height > 0;
}
