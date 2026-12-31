import { randomUUID } from "node:crypto";
import { db, foundRow } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { revalidateTag } from "next/cache";
import { describe, expect, it } from "vitest";
import { getCourseCurriculumCacheTag } from "../../cache/tags";
import { completeLessonContent, isLessonSavedByRun } from "./lesson-generation-state";

describe(completeLessonContent, () => {
  it("reports the run's lesson ready, again when its step runs twice, and never another run's", async () => {
    const workflowRunId = randomUUID();
    const saved = new Date("2026-01-01T00:00:00Z");

    const lesson = await libraryLessonFixture({
      contentRunId: workflowRunId,
      contentStatus: "running",
      updatedAt: saved,
    });

    await expect(
      completeLessonContent({ lessonId: lesson.id, workflowRunId: randomUUID() }),
    ).resolves.toBe(false);

    await expect(completeLessonContent({ lessonId: lesson.id, workflowRunId })).resolves.toBe(true);
    await expect(completeLessonContent({ lessonId: lesson.id, workflowRunId })).resolves.toBe(true);

    const stored = foundRow(await db.query.lessons.findFirst({ where: { id: lesson.id } }));

    expect(stored.contentStatus).toBe("completed");
    expect(stored.updatedAt.getTime()).toBeGreaterThan(saved.getTime());
  });

  it("refreshes the outline that lists it, which links to a written lesson's public page", async () => {
    const workflowRunId = randomUUID();

    const [course, chapter, lesson] = await Promise.all([
      courseFixture(),
      libraryChapterFixture(),
      libraryLessonFixture({ contentRunId: workflowRunId, contentStatus: "running" }),
    ]);

    await Promise.all([
      courseChapterFixture({ chapterId: chapter.id, courseId: course.id }),
      chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id }),
    ]);

    await completeLessonContent({ lessonId: lesson.id, workflowRunId });

    expect(revalidateTag).toHaveBeenCalledWith(getCourseCurriculumCacheTag(course.id), {
      expire: 0,
    });
  });
});

describe(isLessonSavedByRun, () => {
  it("finds the screens a run saved while its lesson waits for its pictures, and none for another run", async () => {
    const workflowRunId = randomUUID();
    const claim = { contentRunId: workflowRunId, contentStatus: "running" } as const;

    const [{ lesson }, unwritten] = await Promise.all([
      playableLessonFixture({ lesson: claim, steps: ["explanation"] }),
      libraryLessonFixture(claim),
    ]);

    await expect(
      Promise.all([
        isLessonSavedByRun({ lessonId: lesson.id, workflowRunId }),
        isLessonSavedByRun({ lessonId: lesson.id, workflowRunId: randomUUID() }),
        isLessonSavedByRun({ lessonId: unwritten.id, workflowRunId }),
      ]),
    ).resolves.toStrictEqual([true, false, false]);
  });
});
