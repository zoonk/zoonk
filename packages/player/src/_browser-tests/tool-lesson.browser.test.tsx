import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { pressOnPage } from "../_test-utils/activity-player";
import { next, verdictLine } from "../_test-utils/check-answers";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { shownText } from "../_test-utils/shown-text";
import { buildLesson } from "../preview/preview-lesson";
import { activityStep, explanationStep } from "../preview/preview-steps";

const { fields, template } = activityContentFixtures.codeRunner;

const program = "print('Bom dia')";

const watched = explanationStep({
  drawn: {
    after: "The quotes only say where the text starts.",
    kind: "tool",
    text: "Watch what the screen shows.",
    word: "it showed Bom dia",
  },
  explore: {
    fields: {
      ...fields,
      editableLines: [1],
      expectedOutput: "Bom dia",
      mistakes: [],
      solution: program,
      starterCode: program,
    },
    template,
  },
  text: "Watch what the screen shows.",
  title: "The program runs",
});

const tried = activityStep({
  content: {
    ...activityContentFixtures.codeRunner,
    practice: {
      bridge: { text: "Now it's your turn.", title: "Your turn" },
      hints: [{ text: "Look at line 2." }, { text: "Change where it stops." }],
    },
  },
});

const run = () => page.getByRole("button", { name: "Run" });
const goOn = () => page.getByRole("button", { name: "Continue" });

describe("a lesson on a tool", () => {
  it("says why only once the tool has done it, then opens the try on the work", async () => {
    renderLessonPlayer({ lesson: buildLesson([watched, tried]) });

    await expect.element(shownText("Watch what the screen shows.")).toBeVisible();
    await expect.element(goOn()).not.toBeInTheDocument();
    await expect.element(page.getByText("The quotes only say")).not.toBeInTheDocument();

    await pressOnPage("ArrowRight");

    await expect.element(shownText("Watch what the screen shows.")).toBeVisible();

    await run().click();

    await expect.element(verdictLine("It showed Bom dia")).toBeVisible();
    await expect.element(page.getByText("The quotes only say")).toBeVisible();

    await next();

    await expect.element(shownText("Now it's your turn.")).toBeVisible();
    await expect.element(page.getByRole("textbox", { name: /yours to edit/u })).toBeVisible();
  });
});
