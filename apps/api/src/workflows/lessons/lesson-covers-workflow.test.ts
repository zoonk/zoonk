import { generateLessonCovers } from "@zoonk/ai/tasks/lessons/lesson-covers";
import { db, foundRow } from "@zoonk/db";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { taskResult } from "@zoonk/testing/task-result";
import { describe, expect, it, vi } from "vitest";
import { payingCompany } from "../../../../../packages/core/src/_test-utils/company-learner";
import { chapterCoversWorkflow } from "./lesson-covers-workflow";

const LINE = "The chain slips on every hill. Set it once.";

async function chapterOf(organizationId: string | null) {
  const [chapter, lesson] = await Promise.all([
    libraryChapterFixture({ organizationId }),
    libraryLessonFixture({ organizationId }),
  ]);

  await chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id });
  return { chapterId: chapter.id, lessonId: lesson.id };
}

async function writeCovers(chapterId: string) {
  const learner = await userFixture();

  return chapterCoversWorkflow({ analytics: { distinctId: learner.id }, chapterId, guestId: null });
}

function readLine(lessonId: string) {
  return db.query.lessons
    .findFirst({ columns: { coverLine: true }, where: { id: lessonId } })
    .then(foundRow);
}

describe(chapterCoversWorkflow, () => {
  it("writes a company's own covers at Zoonk's cost", async () => {
    const { organizationId } = await payingCompany();
    const { chapterId, lessonId } = await chapterOf(organizationId);

    vi.mocked(generateLessonCovers).mockResolvedValue(
      taskResult([{ line: LINE, picture: null, setTitle: null }]),
    );

    await expect(writeCovers(chapterId)).resolves.toBe("written");
    await expect(readLine(lessonId)).resolves.toStrictEqual({ coverLine: LINE });

    await expect(
      db.query.brandHolds.findMany({ where: { organizationId } }),
    ).resolves.toStrictEqual([]);

    expect(generateLessonCovers).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        analytics: expect.not.objectContaining({ holdId: expect.anything() }),
      }),
    );
  });
});
