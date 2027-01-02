import { randomUUID } from "node:crypto";
import { db, eq, matching, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { ask, get } from "../_test-utils/ask-teams";
import { startPaying } from "../_test-utils/paying-team";
import { makeCourse, readHolds } from "../_test-utils/teams-courses";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { ownDb } from "../access/own-db";
import { changeWhoLearnsAlone, seeWhoLearnsAlone } from "../cover/who-learns-alone";
import { takeLibraryCourse } from "../trainings/take-library-course";
import { findKeepGoing } from "./find-keep-going";
import { searchLibrary } from "./search-library";
import { seeLibraryCourse } from "./see-library-course";

async function payingWorld() {
  const world = await makeTeamsWorld({ isPaid: false });
  await startPaying(world);
  return world;
}

/** The first chapter alone, so there's one the words are about. */
async function named(course: Awaited<ReturnType<typeof makeCourse>>, title: string) {
  await db
    .update(tables.chapters)
    .set({ title })
    .where(matching.chapters({ id: { in: course.chapterIds.slice(0, 1) } }));

  return course;
}

function take(world: TeamsWorld, course: Awaited<ReturnType<typeof makeCourse>>) {
  return get(world, {
    capability: takeLibraryCourse,
    sent: { chapterIds: course.chapterIds.slice(0, 1), courseId: course.courseId, title: "Excel" },
  });
}

describe("zoonk's courses, for a company", () => {
  it("are found by what's typed, public ones alone, and open whole", async () => {
    const [world, other] = await Promise.all([payingWorld(), payingWorld()]);
    const subject = `Zymurgy${randomUUID().slice(0, 8)}`;

    const [ours, theirs] = await Promise.all([
      makeCourse({
        chapters: [["Yeast", "Malt"], ["Hops"]],
        contentStatus: "pending",
        organizationId: null,
      }).then((course) => named(course, `${subject} basics`)),
      makeCourse({ organizationId: other.organizationId }).then((course) =>
        named(course, `${subject} secrets`),
      ),
    ]);

    const search = (words: string) =>
      get(world, { capability: searchLibrary, sent: { words } }).then(({ courses }) => courses);

    // The chapter that's about it is what's found, with its own size, and not the whole course around it.
    await expect(search(subject)).resolves.toMatchObject([
      {
        chapter: { lessons: 2, title: `${subject} basics` },
        chapters: 2,
        id: ours.courseId,
        lessons: 3,
      },
    ]);

    await expect(search(`the malt in ${subject}`)).resolves.toMatchObject([{ id: ours.courseId }]);
    await expect(search(`${subject} for everyday spreadsheets`)).resolves.toStrictEqual([]);

    const see = (chapterId?: string) =>
      ask(world, { capability: seeLibraryCourse, sent: { chapterId } });

    await expect(see(ours.chapterIds[1])).resolves.toMatchObject({
      data: {
        chapters: [
          {
            id: ours.chapterIds[0],
            lessons: [
              { isWritten: false, title: "Yeast" },
              { isWritten: false, title: "Malt" },
            ],
          },
          { id: ours.chapterIds[1], lessons: [{ title: "Hops" }] },
        ],
        course: { id: ours.courseId },
      },
      status: "ready",
    });

    await expect(see(theirs.chapterIds[0])).resolves.toMatchObject({ status: "notFound" });
    await expect(readHolds(world.organizationId)).resolves.toStrictEqual([]);
  });

  it("learned alone: everyone, some teams or nobody, and never a team of another company's", async () => {
    const [world, other] = await Promise.all([payingWorld(), payingWorld()]);
    const support = world.groupId("Support");

    const change = (sent: { groupIds?: string[]; who: string }) =>
      ask(world, { capability: changeWhoLearnsAlone, sent });

    await expect(change({ who: "someGroups" })).resolves.toMatchObject({ reason: "teamNeeded" });

    await expect(
      change({ groupIds: [other.groupId("Support")], who: "someGroups" }),
    ).resolves.toMatchObject({ status: "notFound" });

    await expect(change({ groupIds: [support], who: "someGroups" })).resolves.toMatchObject({
      status: "ready",
    });

    const seen = await get(world, { capability: seeWhoLearnsAlone });

    expect(seen.who).toBe("someGroups");

    expect(seen.groups.filter(({ hasOwnCourses }) => hasOwnCourses)).toMatchObject([
      { id: support },
    ]);
  });

  it("go on alone at the chapter after, for whoever may learn anything, and never a company's own", async () => {
    const world = await payingWorld();
    const { nina } = world.people;

    const [ours, own] = await Promise.all([
      makeCourse({ chapters: [["Cells"], ["Formulas"]], organizationId: null }),
      makeCourse({ organizationId: world.organizationId }),
    ]);

    const { trainingId } = await take(world, ours);

    const { trainingId: ownTraining } = world.refunds;

    await world.db
      .update(tables.teamsTrainings)
      .set({ isOpen: true })
      .where(eq(tables.teamsTrainings.id, trainingId));

    await world.db
      .update(tables.teamsEditions)
      .set({ courseId: own.courseId })
      .where(eq(tables.teamsEditions.trainingId, ownTraining));

    const next = (id: string) =>
      findKeepGoing(
        {
          db: ownDb(db, {
            organizationId: world.organizationId,
            personId: nina.id,
            role: "learns",
            userId: nina.userId,
          }),
          tx: db,
        },
        { language: "en", now: new Date(), trainingId: id, userId: nina.userId },
      );

    const letLearn = (who: string) =>
      get(world, { capability: changeWhoLearnsAlone, sent: { who } });

    await letLearn("nobody");

    await expect(next(trainingId)).resolves.toBeNull();

    await letLearn("everyone");

    await expect(next(trainingId)).resolves.toStrictEqual({
      chapterId: ours.chapterIds[1],
      courseId: ours.courseId,
    });

    await expect(next(ownTraining)).resolves.toBeNull();
  });
});
