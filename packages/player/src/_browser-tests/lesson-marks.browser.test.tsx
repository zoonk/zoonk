import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { type LessonMap } from "@zoonk/core/library/lessons/lesson-map";
import { type StepMarks } from "@zoonk/core/library/marks/step-marks-contract";
import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import { contentStep, teachingStep } from "../preview/preview-steps";

function inlineIcon(letter: string): LessonIcon {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><circle cx="48" cy="48" r="44" fill="#fde68a" /><text x="48" y="62" font-size="40" text-anchor="middle">${letter}</text></svg>`;
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  return { smallUrl: url, url };
}

const RIGHT_OPTION = "Where the electron is most likely to be found";
const SCENE = "You toss a ball and can always say where it is. An electron isn't like that.";

const MAP: LessonMap = {
  ideas: [
    {
      about: "What the electron does around the nucleus",
      icon: inlineIcon("C"),
      label: "A cloud, not an orbit",
      text: "The electron spreads around the nucleus as a cloud of chances, not along a path.",
    },
    {
      about: "How to read the cloud",
      icon: inlineIcon("R"),
      label: "Reading the cloud",
      text: "The darker the cloud, the likelier the electron is there.",
    },
  ],
  shape: "hub",
};

function marks(fields: Partial<StepMarks>): StepMarks {
  return { example: null, icon: null, ideaIndex: null, underline: null, ...fields };
}

function lesson({ summary = MAP, tagged = true }: { summary?: LessonMap; tagged?: boolean } = {}) {
  return buildLesson(
    [
      contentStep("hook", { content: { text: SCENE, variant: "text" } }),
      teachingStep("explanation", {
        marks: tagged
          ? marks({
              example: "The electron doesn't circle the nucleus like a planet.",
              icon: inlineIcon("E"),
              ideaIndex: 0,
              underline: "a map of where it might be",
            })
          : null,
      }),
      teachingStep("check", { marks: tagged ? marks({ ideaIndex: 1 }) : null }),
    ],
    { summary },
  );
}

function strip() {
  return page.getByRole("main").getByText(/^Idea \d of \d$/u);
}

function shownStrips() {
  return [...document.querySelectorAll('[data-slot="orientation-strip"]')]
    .filter((shown) => shown.checkVisibility())
    .map((shown) => [...shown.querySelectorAll("p")].map((line) => line.textContent));
}

function boxOf(text: string) {
  return page.getByRole("main").getByText(text, { exact: true }).element().getBoundingClientRect();
}

async function answerCheck() {
  await page.getByRole("radio", { name: RIGHT_OPTION }).click();
  await page.getByRole("button", { name: /^Check/u }).click();
  await page.getByRole("button", { name: /^Continue/u }).click();
}

function underlined() {
  return [...document.querySelectorAll('[data-slot="underline"]')].map((mark) => mark.textContent);
}

async function next() {
  await page.getByRole("button", { name: /^Continue/u }).click();
}

describe("lesson marks", () => {
  it("opens on the lesson's ideas, each saying what it covers without its answer", async () => {
    const { onExit } = renderLessonPlayer({ lesson: lesson() });

    await expect.element(page.getByText("A cloud, not an orbit")).toBeVisible();
    await expect.element(page.getByText("How to read the cloud")).not.toBeInTheDocument();

    const idea = page.getByRole("button", { name: /Reading the cloud/u });
    await page.getByRole("button", { name: /A cloud, not an orbit/u }).click();

    await expect.element(page.getByText("What the electron does around the nucleus")).toBeVisible();

    await idea.click();
    const about = page.getByText("How to read the cloud");

    await expect.element(about).toBeVisible();
    await expect.element(idea).toHaveAttribute("aria-expanded", "true");

    await expect
      .element(page.getByText("What the electron does around the nucleus"))
      .not.toBeInTheDocument();

    await expect
      .element(page.getByText("The darker the cloud, the likelier the electron is there."))
      .not.toBeInTheDocument();

    await userEvent.keyboard("{Escape}");

    await expect.element(about).not.toBeInTheDocument();
    await expect.element(idea).toHaveFocus();
    await expect.element(page.getByRole("alertdialog")).not.toBeInTheDocument();
    await expect.element(page.getByText(SCENE)).toBeVisible();
    expect(onExit).not.toHaveBeenCalled();

    await userEvent.keyboard("{Enter}");

    await expect.element(about).toBeVisible();

    await next();

    await expect.poll(shownStrips).toStrictEqual([["Idea 1 of 2", "A cloud, not an orbit"]]);
  });

  it("marks an explanation's idea, main point, example and new term without changing its words", async () => {
    renderLessonPlayer({ lesson: lesson() });
    await next();

    await expect.poll(shownStrips).toStrictEqual([["Idea 1 of 2", "A cloud, not an orbit"]]);
    expect(underlined()).toStrictEqual(["a map of where it might be"]);

    await expect.element(page.getByText("Example", { exact: true })).toBeVisible();

    await expect
      .element(
        page.getByText("The electron doesn't circle the nucleus like a planet.", { exact: true }),
      )
      .toBeVisible();

    await expect
      .element(
        page.getByText(
          "It spreads out into a cloud of possibilities: a map of where it might be.",
          { exact: true },
        ),
      )
      .toBeVisible();

    await expect.element(page.getByText("cloud of possibilities", { exact: true })).toBeVisible();

    expect(page.getByRole("main").getByRole("img").elements()).toHaveLength(0);
  });

  it("frames an example inside a numbered list, and the list counts on after it", async () => {
    const steps = "1. Heat the water.\n2. Add the salt.\n3. Stir until it dissolves.";

    const explanation = contentStep("explanation", {
      content: { text: steps },
      marks: marks({ example: "2. Add the salt.", ideaIndex: 0, underline: "Add the salt" }),
    });

    renderLessonPlayer({ lesson: buildLesson([explanation], { summary: MAP }) });

    await expect.element(page.getByText("Example", { exact: true })).toBeVisible();

    const lists = page
      .getByRole("main")
      .getByRole("list")
      .elements()
      .map((list) => ({
        framed: list.closest("[data-slot='example-box']") !== null,
        start: list instanceof HTMLOListElement ? list.start : null,
      }));

    expect(lists).toStrictEqual([
      { framed: false, start: 1 },
      { framed: true, start: 2 },
      { framed: false, start: 3 },
    ]);

    expect(underlined()).toStrictEqual(["Add the salt"]);
  });

  it("plays a lesson written before marks as plain text", async () => {
    const plainMap = { ...MAP, ideas: MAP.ideas.map(({ label, text }) => ({ label, text })) };
    renderLessonPlayer({ lesson: lesson({ summary: plainMap, tagged: false }) });

    await expect.element(page.getByText(SCENE)).toBeVisible();

    await expect
      .element(page.getByText("What you'll learn in this lesson"))
      .not.toBeInTheDocument();

    await next();

    const text = playableStepContent.explanation.text.replaceAll("**", "");

    await expect.element(page.getByText(text, { exact: true })).toBeVisible();

    await expect.element(strip()).not.toBeInTheDocument();
    await expect.element(page.getByText("Example", { exact: true })).not.toBeInTheDocument();
    expect(underlined()).toStrictEqual([]);

    await next();
    await answerCheck();

    await expect
      .element(page.getByRole("main").getByRole("heading", { name: "Lesson map" }))
      .toBeVisible();

    const [first] = plainMap.ideas;

    expect(boxOf(first?.label ?? "").left).toBe(boxOf(first?.text ?? "").left);
  });
});
