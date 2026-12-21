import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { SIDEBAR_STATE } from "@zoonk/ui/components/sidebar";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { stubTutorApi } from "../_test-utils/tutor-api";
import { buildTutor } from "../_test-utils/tutor-config";
import { buildLesson } from "../preview/preview-lesson";
import { contentStep, explanationStep } from "../preview/preview-steps";

function aside() {
  return page.getByRole("complementary", { name: "Help with this screen" });
}

function showsRecapRow(): boolean {
  return document.querySelector('[data-slot="lesson-recap-row"]')?.checkVisibility() ?? false;
}

function playQuestion() {
  const lesson = buildLesson([
    explanationStep(playableStepContent.explanation),
    contentStep("check", { content: playableStepContent.check }),
  ]);

  stubTutorApi({ lesson });
  renderLessonPlayer({ lesson, tutor: buildTutor() });
}

describe("collapsing a task's sidebar", () => {
  afterEach(() => {
    document.documentElement.removeAttribute(SIDEBAR_STATE.end.attribute);
    localStorage.removeItem(SIDEBAR_STATE.end.key);
  });

  it("keeps the lesson recap open across sidebar changes and remembers the choice", async () => {
    playQuestion();
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(aside()).toBeVisible();

    const recap = page.getByRole("button", { name: /From the lesson/u });
    await recap.click();

    await expect.element(recap).toHaveAttribute("aria-expanded", "true");
    expect(page.getByRole("button", { exact: true, name: "Ask" }).query()).toBeNull();

    await page.getByRole("button", { name: "Collapse sidebar" }).click();

    await expect.poll(() => aside().query()).toBeNull();
    await expect.poll(showsRecapRow).toBe(true);
    await expect.element(page.getByRole("button", { exact: true, name: "Ask" })).toBeVisible();
    expect(localStorage.getItem(SIDEBAR_STATE.end.key)).toBe("true");

    await page.getByRole("button", { exact: true, name: "Ask" }).click();

    await expect.element(page.getByRole("dialog")).toBeVisible();

    await page.getByRole("button", { name: "Close" }).click();

    await page.getByRole("button", { name: "Expand sidebar" }).click();

    await expect.element(aside()).toBeVisible();
    await expect.element(recap).toHaveAttribute("aria-expanded", "true");
    expect(localStorage.getItem(SIDEBAR_STATE.end.key)).toBe("false");
  });
});
