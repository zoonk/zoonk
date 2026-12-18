import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { page } from "vitest/browser";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { buildTutor } from "../_test-utils/tutor-config";
import { buildLesson } from "../preview/preview-lesson";
import { contentStep } from "../preview/preview-steps";
import { getExampleTutorConnection } from "../questions/example-tutor";

const ANSWERS = {
  suggestions: {
    comparison: "The comparison.",
    deeper: "The deeper answer.",
    example: "A ticket goes from 80 to 100, so it rose 25%.",
    simpler: "The simpler answer.",
  },
  typed: "This lesson is an example, so I only answer the questions I suggest.",
};

function aside() {
  return page.getByRole("complementary", { name: "Help with this screen" });
}

describe("an example lesson's buddy", () => {
  it("offers only its suggestions, before and after an answer, and answers them on the device", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    onTestFinished(() => fetchSpy.mockRestore());
    const lesson = buildLesson([contentStep("check", { content: playableStepContent.check })]);

    renderLessonPlayer({
      lesson,
      tutor: {
        ...buildTutor(),
        connection: getExampleTutorConnection(ANSWERS),
        suggestionsOnly: true,
      },
    });

    await expect
      .element(aside().getByRole("button", { name: "Explain in more detail" }))
      .toBeVisible();

    await page
      .getByRole("radio", { name: "Where the electron is most likely to be found" })
      .click();

    await page.getByRole("button", { exact: true, name: "Check" }).click();

    await expect
      .element(aside().getByRole("button", { name: "Explain in more detail" }))
      .toBeVisible();

    expect(aside().getByRole("button", { name: "Walk me through this answer" }).query()).toBeNull();

    await aside().getByRole("button", { name: "Give me another example" }).click();

    await expect.element(page.getByText(ANSWERS.suggestions.example)).toBeVisible();

    await page.getByPlaceholder("Ask Pip").fill("Why divide by 80?");
    await page.getByRole("button", { name: "Send" }).click();

    await expect.element(page.getByText(ANSWERS.typed)).toBeVisible();

    const urls = fetchSpy.mock.calls.map(([input]) => new Request(input).url);

    expect(urls.filter((url) => url.includes("/questions"))).toStrictEqual([]);
  });
});
