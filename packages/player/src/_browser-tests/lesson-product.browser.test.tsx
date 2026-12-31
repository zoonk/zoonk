import { describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { expectAccessibleScreen } from "../_test-utils/accessibility";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import { PreviewLink } from "../preview/preview-link";
import { contentStep, explanationStep, inlineImage } from "../preview/preview-steps";

const image = { alt: "The call, with Help under it", prompt: "The call" };
const shown = { image: inlineImage({ alt: image.alt }) };

const gone = (alt: string) => ({ ...inlineImage({ alt }), url: "data:image/png;base64,AAAA" });

const guessStep = contentStep("hook", {
  content: {
    options: [
      { id: "a", isCorrect: true, text: "The tucked one" },
      { id: "b", isCorrect: false, text: "The loose one" },
    ],
    question: "Which one stays closed?",
    reveal: "The flap has to go inside.",
    variant: "guess",
  },
});

describe("a company's lesson on its own product", () => {
  it("goes on when the real button is pressed on the picture, and ends in the product", async () => {
    renderLessonPlayer({
      lesson: buildLesson([
        explanationStep(
          {
            frame: { height: 0.5, width: 1, x: 0, y: 0.5 },
            image,
            ring: { height: 0.2, width: 0.2, x: 0.1, y: 0.7 },
            text: "Stuck? **Help** shows a way to say it.",
          },
          shown,
        ),
        explanationStep({
          compare: {
            others: [
              {
                goodFor: "You see what every word means",
                name: "Reading dialogues",
                stopsAt: "Nobody waits for your answer",
              },
            ],
            ours: {
              goodFor: "You answer out loud, any hour",
              name: "A practice call",
              stopsAt: "It's a character, not a friend",
            },
          },
          text: "Two ways to practice.",
        }),
        explanationStep({
          action: { label: "Open Speaking", url: "https://example.com/speaking" },
          text: "Your turn.",
        }),
      ]),
    });

    await expectAccessibleScreen("a screen with a button to press on its picture");

    await page.getByRole("button", { exact: true, name: "Help" }).click();

    await expect.element(page.getByText("It's a character, not a friend")).toBeVisible();

    await expectAccessibleScreen("the ways people do it, compared");

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect
      .element(page.getByRole("link", { name: /^Open Speaking/u }))
      .toHaveAttribute("href", "https://example.com/speaking");
  });

  it("says what a picture to choose shows when the picture can't be", async () => {
    const choose = contentStep("hook", {
      content: {
        options: [
          {
            id: "a",
            isCorrect: true,
            picture: { alt: "The flap inside", prompt: "a" },
            text: "In",
          },
          { id: "b", isCorrect: false, picture: { alt: "The flap out", prompt: "b" }, text: "Out" },
        ],
        question: "Which one stays closed?",
        reveal: "The flap has to go inside.",
        variant: "guess",
      },
      optionPictures: { a: gone("The flap inside"), b: gone("The flap out") },
    });

    renderLessonPlayer({ isPageLesson: true, lesson: buildLesson([choose]) });

    await expect.element(page.getByText("The flap inside")).toBeVisible();
    await expect.element(page.getByText("The flap out")).toBeVisible();
  });

  it("says what a part of a picture shows when the picture can't be", async () => {
    renderLessonPlayer({
      isPageLesson: true,
      lesson: buildLesson([
        explanationStep(
          { frame: { height: 0.5, width: 1, x: 0, y: 0.5 }, image, text: "It's still listening." },
          { image: gone(image.alt) },
        ),
      ]),
    });

    await expect.element(page.getByText(image.alt)).toBeVisible();
  });

  it("plays on a company's page as its screens alone, each with one line, and stops at the product", async () => {
    const onProductOpen = vi.fn<() => void>();

    const lesson = buildLesson([
      guessStep,
      explanationStep({
        text: "Most of them forgot.",
        visual: {
          axisStart: null,
          categories: ["Forgot", "Had no money"],
          categoryLabel: "Reason",
          chart: "bar",
          kind: "chart",
          series: [{ name: "Late invoices", values: [61.875, 38.125] }],
          source: "A study of late invoices",
          title: "Why invoices are late",
          unit: "%",
          valueLabel: "Late invoices",
        },
      }),
      explanationStep({
        action: { label: "Open Speaking", url: "https://example.com/speaking" },
        text: "Your turn.",
      }),
    ]);

    renderLessonPlayer({
      isPageLesson: true,
      lesson,
      slots: {
        onProductOpen,
        productNext: <PreviewLink href="/next">Next: another one</PreviewLink>,
      },
    });

    await expect
      .element(page.getByRole("heading", { name: "Which one stays closed?" }))
      .toBeVisible();

    await expect.element(page.getByText("Just a guess, it doesn’t count")).not.toBeInTheDocument();

    await expect
      .element(page.getByRole("button", { name: "Screen options" }))
      .not.toBeInTheDocument();

    await page.getByRole("button", { name: /^See answer/u }).click();
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("heading", { name: "Most of them forgot." })).toBeVisible();
    await expect.element(page.getByText("61.875%")).toBeVisible();
    await expect.element(page.getByText("Source: A study of late invoices")).toBeVisible();
    await expect.element(page.getByText("Why invoices are late")).not.toBeInTheDocument();

    await expectAccessibleScreen("bars under the one line that says what they mean");

    await page.getByRole("button", { name: /^Continue/u }).click();

    const open = page.getByRole("link", { name: /^Open Speaking/u });

    await expect.element(open).toBeVisible();
    await expect.element(page.getByRole("link", { name: "Next: another one" })).toBeVisible();

    await userEvent.keyboard("{ArrowRight}");

    await expect.element(open).toBeVisible();
  });
});
