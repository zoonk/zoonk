import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { expectAccessibleScreen } from "../_test-utils/accessibility";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import { explanationStep, inlineImage } from "../preview/preview-steps";

const image = { alt: "The call, with Help under it", prompt: "The call" };
const shown = { image: inlineImage({ alt: image.alt }) };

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
});
