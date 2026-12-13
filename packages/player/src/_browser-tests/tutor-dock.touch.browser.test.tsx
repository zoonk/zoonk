import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { page } from "vitest/browser";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { tap } from "../_test-utils/touch-screen";
import { TUTOR_ANSWER, stubTutorApi } from "../_test-utils/tutor-api";
import { buildTutor } from "../_test-utils/tutor-config";
import { buildLesson } from "../preview/preview-lesson";
import { teachingStep } from "../preview/preview-steps";

const TABLET_LANDSCAPE = { height: 820, width: 1180 };

const PHONE = { height: 812, width: 375 };

describe("the buddy beside a lesson on a touch screen", () => {
  beforeEach(() => page.viewport(TABLET_LANDSCAPE.width, TABLET_LANDSCAPE.height));

  afterEach(() => page.viewport(PHONE.width, PHONE.height));

  it("keeps the lesson and the message field in the visible viewport above a tablet keyboard", async () => {
    const lesson = buildLesson([teachingStep("explanation")]);
    stubTutorApi({ lesson });
    renderLessonPlayer({ lesson, tutor: buildTutor() });

    const field = page.getByRole("textbox", { name: /^Ask Pip about /u });
    await field.click();

    const viewport = window.visualViewport;

    if (!viewport) {
      throw new Error("Missing visual viewport");
    }

    const height = vi.spyOn(viewport, "height", "get").mockReturnValue(420);
    onTestFinished(() => height.mockRestore());
    viewport.dispatchEvent(new Event("resize"));

    const content = page.getByRole("main", { name: "Lesson content" });

    expect(content.element().getBoundingClientRect().bottom).toBeLessThanOrEqual(viewport.height);
    expect(field.element().getBoundingClientRect().bottom).toBeLessThanOrEqual(viewport.height);

    height.mockRestore();
    viewport.dispatchEvent(new Event("resize"));

    expect(field.element().getBoundingClientRect().bottom).toBeGreaterThan(420);
  });

  it("answers a tapped suggestion without raising the keyboard", async () => {
    const lesson = buildLesson([teachingStep("explanation")]);
    stubTutorApi({ lesson });
    renderLessonPlayer({ lesson, tutor: buildTutor() });

    const aside = page.getByRole("complementary", { name: "Help with this screen" });
    const suggestions = aside.getByRole("list", { name: "Suggested questions" });

    await tap(suggestions.getByRole("button", { name: "Explain in more detail" }));

    const conversation = page.getByRole("region", { name: "Questions to Pip" });

    await expect.element(conversation.getByText(TUTOR_ANSWER)).toBeVisible();

    await expect.element(aside.getByRole("textbox", { name: /^Ask .+ about /u })).not.toHaveFocus();
  });
});
