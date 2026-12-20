import { prisma } from "@zoonk/db";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { reopenRemovedPictures } from "./removed-pictures";

const REMOVED_AT = new Date("2020-01-01T00:00:00Z");

/** The sweep's limit: a screen tried this many times isn't drawn again. */
const PICTURE_REDRAWS = 2;

async function readScreen(id: string) {
  return prisma.step.findUniqueOrThrow({
    select: { pictureRedraws: true, pictureRemovedAt: true },
    where: { id },
  });
}

describe(reopenRemovedPictures, () => {
  it("draws a lost picture again, a limited number of times, only on screens learners read", async () => {
    const lesson = await libraryLessonFixture();

    const [lost, tried, retired, staged] = await Promise.all([
      libraryStepFixture({ lessonId: lesson.id, pictureRemovedAt: REMOVED_AT, position: 0 }),
      libraryStepFixture({
        lessonId: lesson.id,
        pictureRedraws: PICTURE_REDRAWS,
        pictureRemovedAt: REMOVED_AT,
        position: 1,
      }),
      libraryStepFixture({
        lessonId: lesson.id,
        pictureRemovedAt: REMOVED_AT,
        position: 2,
        retiredAt: REMOVED_AT,
      }),
      libraryStepFixture({
        lessonId: lesson.id,
        pictureRemovedAt: REMOVED_AT,
        position: 3,
        staged: true,
      }),
    ]);

    const reopened = await reopenRemovedPictures();

    expect(reopened).toContainEqual({ contentScope: "shared", lessonId: lesson.id });

    await expect(
      Promise.all([lost, tried, retired, staged].map((step) => readScreen(step.id))),
    ).resolves.toStrictEqual([
      { pictureRedraws: 1, pictureRemovedAt: null },
      { pictureRedraws: PICTURE_REDRAWS, pictureRemovedAt: REMOVED_AT },
      { pictureRedraws: 0, pictureRemovedAt: REMOVED_AT },
      { pictureRedraws: 0, pictureRemovedAt: REMOVED_AT },
    ]);
  });

  it("redraws a screen once when two sweeps run at the same time", async () => {
    const lesson = await libraryLessonFixture();

    const step = await libraryStepFixture({ lessonId: lesson.id, pictureRemovedAt: REMOVED_AT });

    const [first, second] = await Promise.all([reopenRemovedPictures(), reopenRemovedPictures()]);

    const starts = [...first, ...second].filter((reopened) => reopened.lessonId === lesson.id);

    expect(starts).toHaveLength(1);

    await expect(readScreen(step.id)).resolves.toStrictEqual({
      pictureRedraws: 1,
      pictureRemovedAt: null,
    });
  });

  it("leaves a guest's own lesson alone, since it draws no pictures", async () => {
    const guest = await userFixture();
    await prisma.user.update({ data: { isAnonymous: true }, where: { id: guest.id } });
    const lesson = await libraryLessonFixture({ ownerId: guest.id, visibility: "private" });

    const step = await libraryStepFixture({ lessonId: lesson.id, pictureRemovedAt: REMOVED_AT });

    const reopened = await reopenRemovedPictures();

    expect(reopened.map(({ lessonId }) => lessonId)).not.toContain(lesson.id);

    await expect(readScreen(step.id)).resolves.toStrictEqual({
      pictureRedraws: 0,
      pictureRemovedAt: REMOVED_AT,
    });
  });
});
