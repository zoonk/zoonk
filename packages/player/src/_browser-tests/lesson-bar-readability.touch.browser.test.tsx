import { act } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { atLargeTextOnSmallPhone, cutOffLabels } from "../_test-utils/large-text";
import { buildAdapters, renderLessonPlayer, startedRun } from "../_test-utils/render-lesson-player";
import { stubTutorApi } from "../_test-utils/tutor-api";
import { buildTutor } from "../_test-utils/tutor-config";
import { type LessonPlayerAdapters } from "../lesson/lesson-player-types";
import { buildLesson } from "../preview/preview-lesson";
import { teachingStep } from "../preview/preview-steps";

const LONG_NAME_BUDDY = {
  beltColor: "white",
  energy: null,
  glasses: "round",
  kind: "zu",
  name: "ProfessorBartholomew",
} as const;

describe("the lesson's bottom bar at 200% text on a 320 px phone", () => {
  it("keeps Check whole beside the back and ask buttons", async () => {
    await atLargeTextOnSmallPhone();
    const lesson = buildLesson([teachingStep("explanation"), teachingStep("check")]);
    stubTutorApi({ lesson });
    renderLessonPlayer({ lesson, tutor: buildTutor() });

    await page.getByRole("button", { name: /^Continue/u }).click();
    await page.getByRole("radio", { name: "The electron's size" }).click();

    await expect.element(page.getByRole("button", { name: "Previous screen" })).toBeVisible();

    expect(cutOffLabels()).toStrictEqual([]);
  });

  it("keeps Continue whole beside the ask button of a long-named buddy after a wrong answer", async () => {
    await atLargeTextOnSmallPhone();
    const lesson = buildLesson([teachingStep("check")]);
    stubTutorApi({ lesson });
    renderLessonPlayer({ lesson, tutor: buildTutor({}, { buddy: LONG_NAME_BUDDY }) });

    await page.getByRole("radio", { name: "The electron's size" }).click();
    await page.getByRole("button", { name: /^Check/u }).click();

    await expect
      .element(page.getByRole("button", { name: "Ask ProfessorBartholomew" }))
      .toBeVisible();

    expect(cutOffLabels()).toStrictEqual([]);
  });

  it("keeps Check whole while it checks the answer", async () => {
    await atLargeTextOnSmallPhone();
    const lesson = buildLesson([teachingStep("typedAnswer"), teachingStep("summary")]);
    const pending = Promise.withResolvers<Awaited<ReturnType<LessonPlayerAdapters["checkStep"]>>>();
    const checkStep = vi.fn<LessonPlayerAdapters["checkStep"]>().mockReturnValue(pending.promise);
    stubTutorApi({ lesson });

    renderLessonPlayer({
      adapters: buildAdapters(lesson, { checkStep }),
      lesson,
      tutor: buildTutor(),
    });

    await page.getByRole("textbox").fill("It shows where the electron is likely to be");
    const check = page.getByRole("button", { name: /^Check/u });
    await userEvent.click(check);

    await expect.element(check).toHaveAttribute("aria-busy", "true");

    expect(cutOffLabels()).toStrictEqual([]);

    await act(async () => {
      pending.resolve({ status: "failed" });
      await pending.promise;
    });
  });

  it("keeps both links whole at the lesson's end", async () => {
    await atLargeTextOnSmallPhone();
    const lesson = buildLesson([teachingStep("check")]);

    renderLessonPlayer({
      adapters: buildAdapters(lesson, { startLesson: async () => startedRun({ replay: false }) }),
      lesson,
      routes: {
        exit: "/chapter",
        exitTo: "chapter",
        mistakes: "/mistakes",
        nextLesson: "/learn/next",
        seePlan: (goalId) => `/start/${goalId}`,
        signUp: "/login",
        upgrade: "/subscription",
      },
    });

    await page
      .getByRole("radio", { name: "Where the electron is most likely to be found" })
      .click();

    await page.getByRole("button", { name: /^Check/u }).click();
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("link", { name: "Back to chapter" })).toBeVisible();

    expect(cutOffLabels()).toStrictEqual([]);
  });
});
