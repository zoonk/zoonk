import { tagLesson } from "@zoonk/ai/tasks/lesson-marks/lesson-marks";
import { fixLessonDraft } from "@zoonk/ai/tasks/lesson-writer/lesson-fix";
import { writeLessonDraft } from "@zoonk/ai/tasks/lesson-writer/lesson-writer";
import { checkLessonQuality } from "@zoonk/ai/tasks/quality/lesson-quality-check";
import { db } from "@zoonk/db";
import { describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import {
  FIX,
  fixedDraft,
  publishRecordedLesson,
  recordedDraft,
  wrongReview,
} from "../_test-utils/fixed-lesson";
import { taskResult } from "../_test-utils/recorded-outputs";
import { lessonCheckWorkflow } from "./lesson-check-workflow";

vi.mock("@zoonk/ai/tasks/lesson-marks/lesson-marks", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  tagLesson: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/images/image-scene", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  generateImageScene: vi.fn().mockRejectedValue(new Error("Pictures unavailable")),
}));

vi.mock("@zoonk/ai/tasks/lesson-writer/lesson-writer", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  writeLessonDraft: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/lesson-writer/lesson-fix", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  fixLessonDraft: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/quality/lesson-quality-check", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  checkLessonQuality: vi.fn(),
}));

describe("a fixed lesson version", () => {
  it("replaces the version learners get once its marks are saved and its pictures have failed", async () => {
    vi.mocked(writeLessonDraft).mockReset().mockResolvedValue(taskResult(recordedDraft));

    vi.mocked(fixLessonDraft).mockResolvedValue(
      taskResult({ changedScreens: [2], lesson: fixedDraft }),
    );

    vi.mocked(tagLesson).mockImplementation(
      async ({ ideas, screens }) =>
        ({
          data: {
            ideas: ideas.map(() => ({ about: null, icon: null })),
            screens: screens.map(() => ({
              example: null,
              icon: null,
              ideaIndex: 0,
              underline: null,
            })),
          },
        }) as never,
    );

    const { lesson, plan } = await publishRecordedLesson();

    vi.mocked(checkLessonQuality).mockResolvedValueOnce(wrongReview);
    vi.mocked(checkLessonQuality).mockResolvedValue(taskResult({ issues: [] }));

    const run = await start(lessonCheckWorkflow, [{ lessonId: lesson.id, plan }]);

    await expect(run.returnValue).resolves.toMatchObject({ status: "republished" });

    const steps = await db.query.steps.findMany({
      orderBy: { position: "asc" },
      where: { lessonId: lesson.id, retiredAt: { isNull: true } },
    });

    expect(steps.every((step) => step.version === 2 && !step.staged)).toBe(true);
    expect(JSON.stringify(steps.map((step) => step.content))).toContain(FIX);
    expect(steps.some((step) => step.marks !== null)).toBe(true);
    expect(tagLesson).toHaveBeenCalledOnce();
    expect(checkLessonQuality).toHaveBeenCalledTimes(2);
  }, 60_000);
});
