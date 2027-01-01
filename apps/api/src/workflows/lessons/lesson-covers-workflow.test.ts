import { generateLessonCovers } from "@zoonk/ai/tasks/lessons/lesson-covers";
import { db, foundRow } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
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

async function writeCovers(chapterId: string, guestId: string | null = null) {
  const learner = await userFixture();

  vi.mocked(generateLessonCovers).mockResolvedValue({
    ...taskResult([{ line: LINE, picture: null, setTitle: null }]),
    coursePicture: null,
  });

  return chapterCoversWorkflow({ analytics: { distinctId: learner.id }, chapterId, guestId });
}

function readLine(lessonId: string) {
  return db.query.lessons
    .findFirst({ columns: { coverLine: true }, where: { id: lessonId } })
    .then(foundRow);
}

function listHolds(organizationId: string) {
  return db.query.brandHolds.findMany({ where: { organizationId } });
}

async function unpaidCompany() {
  const site = await brandSiteFixture();
  return { organizationId: site.organization.id };
}

describe(chapterCoversWorkflow, () => {
  it("puts a paying company's covers on its bill", async () => {
    const { organizationId } = await payingCompany();
    const { chapterId, lessonId } = await chapterOf(organizationId);

    await expect(writeCovers(chapterId)).resolves.toBe("written");
    await expect(readLine(lessonId)).resolves.toStrictEqual({ coverLine: LINE });

    const [hold, ...others] = await listHolds(organizationId);

    expect(hold?.settledAt).toStrictEqual(expect.any(Date));
    expect(others).toStrictEqual([]);

    expect(generateLessonCovers).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ analytics: expect.objectContaining({ holdId: hold?.id }) }),
    );
  });

  it.each([
    { company: unpaidCompany, isGuest: false, who: "a company without a plan" },
    // Less than one new lesson, which any work needs room for.
    {
      company: () => payingCompany({ limit: 0.01 }),
      isGuest: false,
      who: "a company at its limit",
    },
    { company: payingCompany, isGuest: true, who: "a paying company's guest" },
  ])("writes them at Zoonk's cost for $who", async ({ company, isGuest }) => {
    const { organizationId } = await company();
    const { chapterId, lessonId } = await chapterOf(organizationId);
    const guest = isGuest ? await userFixture() : null;

    await expect(writeCovers(chapterId, guest?.id)).resolves.toBe("written");
    await expect(readLine(lessonId)).resolves.toStrictEqual({ coverLine: LINE });
    await expect(listHolds(organizationId)).resolves.toStrictEqual([]);

    expect(generateLessonCovers).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        analytics: expect.not.objectContaining({ holdId: expect.anything() }),
      }),
    );
  });
});
