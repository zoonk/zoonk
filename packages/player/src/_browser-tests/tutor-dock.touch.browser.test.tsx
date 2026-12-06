import { afterEach, beforeEach, describe, expect, it } from "vitest";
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

  it("answers a tapped suggestion without raising the keyboard", async () => {
    const lesson = buildLesson([teachingStep("explanation")]);
    stubTutorApi({ lesson });
    renderLessonPlayer({ lesson, tutor: buildTutor() });

    const aside = page.getByRole("complementary", { name: "Help with this screen" });
    const suggestions = aside.getByRole("list", { name: "Suggested questions" });

    await tap(suggestions.getByRole("button", { name: "I want to go deeper" }));

    const conversation = page.getByRole("region", { name: "Questions to Pip" });

    await expect.element(conversation.getByText(TUTOR_ANSWER)).toBeVisible();

    await expect.element(aside.getByRole("textbox", { name: /^Ask .+ about /u })).not.toHaveFocus();
  });
});
