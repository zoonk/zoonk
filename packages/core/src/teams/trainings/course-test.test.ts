import { prisma } from "@zoonk/db";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { beforeEach, describe, expect, it } from "vitest";
import { setAiPrice } from "../../_test-utils/company-learner";
import { loadLessonSpecInputs } from "../../library/curriculum/lesson-spec-inputs";
import { loadPublishedLessonInputs } from "../../library/lessons/_utils/lesson-writing-inputs";
import { parseStoredLessonSpec } from "../../library/lessons/_utils/stored-lesson-spec";
import { ask, get } from "../_test-utils/ask-teams";
import { startPaying } from "../_test-utils/paying-team";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { systemDb } from "../access/system-db";
import { openStaleLessons } from "../languages/write-language";
import { seeCourse } from "../lessons/see-course";
import { finishWaiting } from "../work/finish-waiting";
import { finishWork } from "../work/finish-work";
import { giveMissing } from "../work/give-missing";
import { markLessonRead } from "./change-training";
import { findCourseTest } from "./course-test";
import { seeTraining } from "./see-training";
import { setCourseMark, writeCourseTest } from "./set-course-test";

async function writeQuestions(lessonId: string) {
  await libraryStepFixture({ kind: "check", lessonId });
  await prisma.lesson.update({ data: { contentStatus: "completed" }, where: { id: lessonId } });
}

describe("the test at the end of a company's own course", () => {
  let world: TeamsWorld;

  beforeEach(async () => {
    setAiPrice();
    world = await makeTeamsWorld();
    await startPaying(world);
  });

  it("goes into a draft at once, planned from every lesson, and somebody has to read it", async () => {
    const { lessonId, trainingId } = world.draft;
    const sent = { trainingId };
    const houseWords = { avoids: ["client"], uses: ["guest"] };

    await world.db.teamsCompany.updateMany({
      data: { wordsItAvoids: houseWords.avoids, wordsItUses: houseWords.uses },
      where: {},
    });

    await expect(
      get(world, { as: "writer", capability: writeCourseTest, sent }),
    ).resolves.toStrictEqual({ lessons: 2 });

    const { editions, notYet, test } = await get(world, { capability: seeTraining, sent });

    expect(test).toMatchObject({ isPlaced: true, isRead: false, mark: 80 });
    expect(editions[0]?.lessons.at(-1)?.id).toBe(test?.id);
    expect(notYet).toBe("unwritten");

    const lesson = await prisma.lesson.findUniqueOrThrow({ where: { id: test?.id } });
    const spec = parseStoredLessonSpec(lesson.spec);

    expect(spec?.screens.map(({ kind }) => kind)).toStrictEqual(
      Array.from({ length: 10 }, () => "check"),
    );

    expect(new Set(spec?.screens.flatMap(({ skills }) => skills))).toStrictEqual(new Set([0, 1]));
    expect(lesson).toMatchObject({ specStatus: "completed", visibility: "private" });

    await expect(loadPublishedLessonInputs(lesson.id)).resolves.toMatchObject({
      courseLessons: expect.stringContaining("Say no and still help") as string,
      houseWords,
    });

    await expect(loadLessonSpecInputs(lessonId)).resolves.toMatchObject({ prompt: { houseWords } });
  });

  it("is added to a language the course got after it, with nobody translating it", async () => {
    const { db, draft, organizationId } = world;
    const { spanishId, trainingId } = draft;
    const spanish = await db.teamsEdition.findFirstOrThrow({ where: { id: spanishId } });
    const { courseId } = spanish;
    const course = { courseId, organizationId, trainingId };

    await db.teamsEdition.deleteMany({ where: { id: spanishId } });
    await get(world, { capability: writeCourseTest, sent: { trainingId } });
    const ofFirst = await findCourseTest(prisma, { courseId: draft.courseId, organizationId });
    await writeQuestions(ofFirst?.id ?? "");
    await db.teamsEdition.create({ data: { courseId, language: "es", trainingId } });

    await expect(findCourseTest(prisma, { courseId, organizationId })).resolves.toBeNull();
    await expect(openStaleLessons(course)).resolves.toStrictEqual([]);

    const added = await findCourseTest(prisma, { courseId, organizationId });

    expect(added).toMatchObject({
      isPlaced: true,
      isWritten: false,
      title: "Las últimas preguntas",
    });

    // The one people pass today is there, whatever the new language still waits for.
    const { test } = await get(world, { capability: seeTraining, sent: { trainingId } });

    expect(test).toMatchObject({ id: ofFirst?.id, writing: "written" });

    await writeQuestions(added?.id ?? "");
    await writeQuestions(ofFirst?.id ?? "");

    // Another question in the first language is no lesson to say again.
    await expect(openStaleLessons(course)).resolves.toStrictEqual([]);
  });

  it("waits outside a course people take until somebody read it, and asks only whoever hasn't begun", async () => {
    const { db, draft, organizationId, people } = world;
    const { courseId, editionId, spanishId, trainingId } = draft;
    const now = new Date();

    await db.teamsEdition.deleteMany({ where: { id: spanishId } });
    await db.teamsEdition.updateMany({ data: { readyAt: now }, where: { id: editionId } });
    await db.teamsTraining.updateMany({ data: { state: "ready" }, where: { id: trainingId } });

    await db.teamsAssignment.create({ data: { forEveryone: true, kind: "training", trainingId } });

    const personIds = [people.nina.id, people.noah.id];
    await prisma.$transaction((tx) => giveMissing(tx, { now, organizationId, personIds }));

    const works = await db.teamsWork.findMany({
      where: { personId: { in: personIds }, trainingId },
    });

    const workOf = (id: string) => works.find(({ personId }) => personId === id)?.id ?? "";

    const see = (persona: "nina" | "noah") =>
      get(world, {
        as: persona,
        capability: seeCourse,
        sent: { givenId: workOf(people[persona].id) },
      });

    const lessonsOfNoah = await see("noah");

    // Noah began before there was a test.
    await db.teamsOwnPart.createMany({
      data: lessonsOfNoah.lessons.map(({ id: lessonId }, position) => ({
        language: "en",
        lessonId,
        lessonVersion: 1,
        position,
        trainingId,
        userId: people.noah.userId,
        workId: workOf(people.noah.id),
      })),
    });

    await get(world, { capability: writeCourseTest, sent: { trainingId } });
    const test = await findCourseTest(prisma, { courseId, organizationId });
    const lessonId = test?.id ?? "";

    expect(test).toMatchObject({ isPlaced: false });
    await expect(see("nina")).resolves.toMatchObject({ lessons: [{}, {}] });

    const use = () => ask(world, { capability: setCourseMark, sent: { mark: 70, trainingId } });

    await expect(use()).resolves.toMatchObject({ reason: "unwritten" });

    await writeQuestions(lessonId);

    await expect(use()).resolves.toMatchObject({ reason: "unread" });

    await get(world, { capability: markLessonRead, sent: { lessonId, trainingId } });

    await expect(use()).resolves.toMatchObject({ data: { mark: 70 } });

    const ofNina = await see("nina");

    expect(ofNina.lessons.map(({ isCheck }) => isCheck)).toStrictEqual([false, false, true]);
    expect(ofNina.waitsFor).toStrictEqual(["lessons", "check"]);

    const ofNoah = await see("noah");

    expect(ofNoah.lessons).toHaveLength(2);
    expect(ofNoah.waitsFor).toStrictEqual(["lessons"]);
  });

  it("is nobody's to pass once it's taken out, and whoever waited only for it is done", async () => {
    const { db, organizationId, people, refunds } = world;
    const { trainingId } = refunds;
    const workId = refunds.workOf("nina");

    await db.teamsOwnPart.createMany({
      data: refunds.lessons.map(({ id: lessonId }, position) => ({
        doneAt: position < 2 ? new Date() : null,
        isCheck: position === 2,
        language: "en",
        lessonId,
        lessonVersion: 1,
        position,
        trainingId,
        userId: people.nina.userId,
        workId,
      })),
    });

    const readWork = () =>
      systemDb(prisma, organizationId).teamsWork.findFirst({ where: { id: workId } });

    await prisma.$transaction((tx) =>
      finishWork(tx, {
        facts: { check: { passed: false } },
        now: new Date(),
        organizationId,
        workId,
      }),
    );

    await expect(readWork()).resolves.toMatchObject({ doneOn: null, result: "notYet" });

    await get(world, { capability: setCourseMark, sent: { mark: null, trainingId } });
    await finishWaiting({ organizationId });

    await expect(readWork()).resolves.toMatchObject({ doneOn: expect.any(Date) as Date });
  });
});
