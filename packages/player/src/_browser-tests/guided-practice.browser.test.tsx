import guides from "@zoonk/core/fixtures/practice-guides.json";
import { type LessonPlaceInput } from "@zoonk/core/lesson-player/lesson-place-contract";
import { type GuideTurn } from "@zoonk/core/library/activities/guide/guide-contract";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { commands, page } from "vitest/browser";
import { practiceStep } from "../_test-utils/practice-steps";
import { buildAdapters, renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { LESSON_CONTENT_ID } from "../lesson/_utils/lesson-focus";
import { buildLesson } from "../preview/preview-lesson";
import { teachingStep } from "../preview/preview-steps";

function button(name: string | RegExp) {
  return page.getByRole("button", { name });
}

const savePlace = async (_input: LessonPlaceInput) => ({ status: "updated" as const });

describe("a practice left half way", () => {
  afterEach(() => localStorage.clear());

  it("comes back on the turn it was left, and sends each press once when it's finished", async () => {
    const plants = practiceStep("plants");
    const lesson = buildLesson([plants, teachingStep("check")]);
    const updateLessonPlace = vi.fn(savePlace);

    const left = renderLessonPlayer({
      adapters: buildAdapters(lesson, { updateLessonPlace }),
      lesson,
    });

    await button(/^Continue/u).click();
    await button("Water it").click();
    await button("Wait").click();
    await button(/^Continue/u).click();
    await button("Wait").click();

    await expect.element(button("Wait")).toBeDisabled();

    await expect
      .poll(() => updateLessonPlace.mock.lastCall?.[0].place.draft?.work.guide)
      .toContain("case:basil");

    left.unmount();
    localStorage.clear();

    const adapters = buildAdapters(lesson, { updateLessonPlace });
    const place = updateLessonPlace.mock.lastCall?.[0].place;
    renderLessonPlayer({ adapters, lesson, place });

    await expect.element(button("Wait")).toBeDisabled();

    await button("Water it").click();
    await button(/^Continue/u).click();
    await button("Water it").click();
    await button(/^Continue/u).click();
    await button("Wait").click();
    await button(/^Continue/u).click();

    expect(adapters.checkStep).not.toHaveBeenCalled();

    await button(/^Continue/u).click();

    await expect.element(page.getByText(/What does the electron/u)).toBeVisible();

    await expect.poll(() => vi.mocked(adapters.checkStep).mock.calls.length).toBe(1);

    expect(adapters.checkStep).toHaveBeenCalledWith(
      expect.objectContaining({
        answer: {
          answer: {
            kind: "turns",
            turns: [
              { id: "case:fern", presses: ["water", "wait"], shown: false },
              { id: "case:basil", presses: ["wait", "water"], shown: false },
              { id: "case:ivy", presses: ["water"], shown: false },
              { id: "case:lily", presses: ["wait"], shown: false },
            ],
          },
          kind: "activity",
        },
        stepId: plants.id,
      }),
    );
  });

  it("opens on its story from an app that left it on the screen before a practice", async () => {
    const plants = practiceStep("plants");

    renderLessonPlayer({
      lesson: buildLesson([plants]),
      place: {
        atMap: false,
        examples: [],
        guesses: [],
        missing: [],
        round: 0,
        samples: [],
        stepId: plants.id,
        view: "bridge",
      },
    });

    await expect.element(page.getByText(plants.guide.turns[0]?.tell ?? "")).toBeVisible();
  });
});

type PracticeName = keyof typeof guides;
type Play = { presses: readonly { press: string }[]; turn: string };

const DRAWN: readonly PracticeName[] = [
  "plants",
  "luggage",
  "note",
  "busTickets",
  "borrowedBooks",
  "letter",
  "patternTable",
  "fillTable",
];

const HARNESS_VIEWPORT = { height: 720, width: 1280 };

function shown(selector: string): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(selector)].filter((element) =>
    element.checkVisibility({ visibilityProperty: true }),
  );
}

/**
 * Where each line the turn draws is on its page, however far the page is scrolled. What only a press
 * adds, such as the rows a query finds, comes after them.
 */
function drawnLines({ scene: { length } }: GuideTurn) {
  const scene = shown('[data-slot="guide-scene"]')[0];
  const scrolled = document.querySelector(`#${LESSON_CONTENT_ID}`)?.scrollTop ?? 0;

  if (!scene) {
    return [];
  }

  const lines = [...scene.children].slice(0, length).flatMap((place) => {
    const walker = document.createTreeWalker(place, NodeFilter.SHOW_TEXT);
    const found: string[] = [];

    while (walker.nextNode()) {
      const range = document.createRange();
      range.selectNodeContents(walker.currentNode);
      const box = range.getClientRects()[0];

      if (box && walker.currentNode.parentElement?.checkVisibility({ visibilityProperty: true })) {
        found.push(`${walker.currentNode.textContent} at ${Math.round(box.top + scrolled)}`);
      }
    }

    return found;
  });

  return [...lines, `ends at ${Math.round(scene.getBoundingClientRect().bottom + scrolled)}`];
}

function pressPart(turn: GuideTurn, id: string) {
  const passage = turn.scene.find((block) => block.kind === "passage");
  const mark = passage?.marks.find((item) => item.id === id);
  const words = mark && passage?.text.slice(mark.start, mark.end);

  const part = words
    ? shown('[data-slot="guide-passage"] [role="button"]').find(
        (item) => item.textContent === words,
      )
    : shown(`[data-choice="${id}"]`)[0];

  part?.click();
}

function mainAction() {
  return shown("[data-slot=bottom-bar] [data-enter]")[0];
}

/** Run and Listen are pressed before the turn goes on. */
async function continueOn({ move }: GuideTurn) {
  if (move.kind === "look" && move.press !== "continue") {
    mainAction()?.click();
  }

  await expect.poll(() => mainAction()?.textContent).toMatch(/^Continue/u);

  mainAction()?.click();
}

const WORDS = / at -?\d+$/u;

function count(lines: string[], words: string) {
  return lines.filter((line) => line.replace(WORDS, "") === words).length;
}

/** A press fills gaps and empty cells: only the words that stay are compared. */
function movedLines(before: string[], after: string[]) {
  return before.filter((line) => {
    const words = line.replace(WORDS, "");
    return count(before, words) === count(after, words) && !after.includes(line);
  });
}

describe("what a turn draws, when it's answered", () => {
  beforeAll(() => commands.emulateMedia({ reducedMotion: "reduce" }));

  afterAll(async () => {
    document.documentElement.style.removeProperty("font-size");
    await page.viewport(HARNESS_VIEWPORT.width, HARNESS_VIEWPORT.height);
    await commands.emulateMedia({ reducedMotion: "no-preference" });
  });

  describe.each(["100%", "200%"])("on a phone at %s text", (fontSize) => {
    beforeAll(async () => {
      document.documentElement.style.fontSize = fontSize;
      await page.viewport(390, 844);
    });

    it.each(DRAWN)("stays where it was: %s", async (name) => {
      const step = practiceStep(name);
      const plays: readonly Play[] = guides[name].plays;
      const moved: string[] = [];

      renderLessonPlayer({ lesson: buildLesson([step]) });

      for (const turn of step.guide.turns) {
        // oxlint-disable-next-line no-await-in-loop -- A practice is played one turn at a time.
        await expect.poll(() => drawnLines(turn).length).toBeGreaterThan(0);

        for (const { press } of plays.find((play) => play.turn === turn.id)?.presses ?? []) {
          const before = drawnLines(turn);
          const drawn = document.body.innerHTML;
          pressPart(turn, press);

          // oxlint-disable-next-line no-await-in-loop -- Each press is judged before the next one.
          await expect.poll(() => document.body.innerHTML).not.toBe(drawn);

          moved.push(...movedLines(before, drawnLines(turn)).map((line) => `${turn.id}: ${line}`));
        }

        // oxlint-disable-next-line no-await-in-loop -- A practice is played one turn at a time.
        await continueOn(turn);
        // oxlint-disable-next-line no-await-in-loop -- The next turn shows before it's read.
        await new Promise(requestAnimationFrame);
      }

      expect(moved).toStrictEqual([]);
    });
  });
});
