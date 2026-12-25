import { db, eq, foundRow, tables } from "@zoonk/db";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { PICTURE_REDRAWS, listRemovedPictures, reopenRemovedPictures } from "./removed-pictures";

const DAYS_AGO = new Date(Date.now() - 3 * MS_PER_DAY);

async function readScreen(id: string) {
  return db.query.steps
    .findFirst({ columns: { pictureRedraws: true, pictureRemovedAt: true }, where: { id } })
    .then(foundRow);
}

async function listedSteps(lessonId: string): Promise<string[]> {
  const lessons = await listRemovedPictures();
  return lessons.find((lesson) => lesson.lessonId === lessonId)?.stepIds ?? [];
}

describe(listRemovedPictures, () => {
  it("lists a published screen that lost its picture a day ago, while it has tries left", async () => {
    const lesson = await libraryLessonFixture();

    const [lost, justLost, triedOut, retired] = await Promise.all([
      libraryStepFixture({ lessonId: lesson.id, pictureRemovedAt: DAYS_AGO, position: 0 }),
      libraryStepFixture({ lessonId: lesson.id, pictureRemovedAt: new Date(), position: 1 }),
      libraryStepFixture({
        lessonId: lesson.id,
        pictureRedraws: PICTURE_REDRAWS,
        pictureRemovedAt: DAYS_AGO,
        position: 2,
      }),
      libraryStepFixture({
        lessonId: lesson.id,
        pictureRemovedAt: DAYS_AGO,
        position: 3,
        retiredAt: DAYS_AGO,
      }),
    ]);

    const lessons = await listRemovedPictures();

    expect(lessons).toContainEqual({
      contentScope: "shared",
      lessonId: lesson.id,
      stepIds: [lost.id],
    });

    await expect(
      Promise.all([justLost, triedOut, retired].map((step) => readScreen(step.id))),
    ).resolves.toStrictEqual([
      { pictureRedraws: 0, pictureRemovedAt: justLost.pictureRemovedAt },
      { pictureRedraws: PICTURE_REDRAWS, pictureRemovedAt: DAYS_AGO },
      { pictureRedraws: 0, pictureRemovedAt: DAYS_AGO },
    ]);
  });

  it("leaves lessons that get their pictures another way: a guest's, a set-aside one, one with a fix waiting", async () => {
    const guest = await userFixture();
    await db.update(tables.users).set({ isAnonymous: true }).where(eq(tables.users.id, guest.id));

    const [guestLesson, setAside, staged] = await Promise.all([
      libraryLessonFixture({ ownerId: guest.id, visibility: "private" }),
      libraryLessonFixture({ setAsideAt: new Date() }),
      libraryLessonFixture(),
    ]);

    await Promise.all([
      libraryStepFixture({ lessonId: guestLesson.id, pictureRemovedAt: DAYS_AGO }),
      libraryStepFixture({ lessonId: setAside.id, pictureRemovedAt: DAYS_AGO }),
      libraryStepFixture({ lessonId: staged.id, pictureRemovedAt: DAYS_AGO, position: 0 }),
      libraryStepFixture({ lessonId: staged.id, position: 0, staged: true, version: 2 }),
    ]);

    await expect(
      Promise.all([guestLesson, setAside, staged].map((lesson) => listedSteps(lesson.id))),
    ).resolves.toStrictEqual([[], [], []]);
  });
});

describe(reopenRemovedPictures, () => {
  it("claims a listed screen once, even when two runs claim it at the same time", async () => {
    const lesson = await libraryLessonFixture();
    const step = await libraryStepFixture({ lessonId: lesson.id, pictureRemovedAt: DAYS_AGO });

    const [first, second] = await Promise.all([
      reopenRemovedPictures({ stepIds: [step.id] }),
      reopenRemovedPictures({ stepIds: [step.id] }),
    ]);

    expect([...first, ...second]).toStrictEqual([step.id]);

    await expect(readScreen(step.id)).resolves.toStrictEqual({
      pictureRedraws: 1,
      pictureRemovedAt: null,
    });
  });
});
