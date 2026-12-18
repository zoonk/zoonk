import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { press } from "../_test-utils/activity-player";
import { buildAdapters, renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import { teachingStep } from "../preview/preview-steps";

const TEAM = { language: "en", members: [{ name: "Priya" }, { name: "Tom" }] };

function button(name: string) {
  return page.getByRole("button", { exact: true, name });
}

function verdict() {
  return page.getByRole("region", { name: "Answer feedback" });
}

describe("challenge lesson", () => {
  it("shows what each pick caused before the next decision, then how the case ended", async () => {
    const lesson = buildLesson([teachingStep("challenge")], { title: "Challenge: A/B tests" });
    const adapters = buildAdapters(lesson);

    renderLessonPlayer({ adapters, challengeTeam: TEAM, lesson });

    await expect
      .element(page.getByRole("heading", { name: "Does button B sell more?" }))
      .toBeVisible();

    await press("Enter");

    const question = page.getByRole("heading", { name: "What do you do?" });

    await expect.element(question).toBeVisible();

    await expect
      .element(page.getByText("Conversion · 1,200 visits per version · live for 1 day"))
      .toBeVisible();

    await expect.element(button("Check")).toBeDisabled();

    await page.getByRole("radio", { name: "Go ahead and launch" }).click();
    await button("Check").click();

    await expect.element(page.getByText("Great, shipping it now!")).toBeVisible();
    await expect.element(verdict()).toHaveAttribute("data-tone", "wrong");
    await expect.element(verdict().getByText(/often comes from chance/u)).toBeVisible();
    await expect.element(question).not.toBeInTheDocument();

    await page.getByRole("button", { name: "Previous screen" }).click();

    const launch = page.getByRole("radio", { name: "Go ahead and launch" });

    await expect.element(launch).toBeChecked();
    await expect.element(launch).toBeDisabled();
    await expect.element(verdict()).not.toBeInTheDocument();

    await button("Continue").click();

    await expect.element(page.getByText("Great, shipping it now!")).toBeVisible();

    await button("Continue").click();

    await expect
      .element(page.getByRole("heading", { name: "Priya has doubts. What now?" }))
      .toBeVisible();

    await page.getByRole("radio", { name: "Keep it live" }).click();
    await button("Check").click();

    await expect.element(verdict().getByText(/One day of data/u)).toBeVisible();
    expect(adapters.checkStep).not.toHaveBeenCalled();

    await button("Continue").click();

    await expect.element(page.getByText(/the early gap was chance/u)).toBeVisible();
    expect(adapters.checkStep).toHaveBeenCalledOnce();

    await button("Continue").click();

    await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();
  });
});
