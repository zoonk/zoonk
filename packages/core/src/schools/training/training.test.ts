import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { catalogCourseFixture } from "@zoonk/testing/fixtures/library-courses";
import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { asSchool } from "../../_test-utils/school-class";
import { getPublicCertificate } from "../../certificates/get-public-certificate";
import { loadCatalogCourse } from "../../courses/training-courses";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { ready } from "../_test-utils/test-school";
import { changeSchool } from "../access/run-school-capability";
import { takeRecords } from "../data/take-records";
import { changePerson } from "../people/change-person";
import { getTraining, getTrainingHours, getTrainingLesson } from "./get-training";
import { answerTraining, finishTraining, keepTrainingClock, startTraining } from "./play-training";

const START = new Date("2026-09-14T15:00:00Z");
const RIGHT = { kind: "check", optionId: "likely" } as const;
const WRONG = { kind: "check", optionId: "size" } as const;
const provenance = { generatedAt: new Date(0), model: "test", promptVersion: "1", runId: "test" };

/** A course of two lessons, each a screen to read and one to answer. */
async function makeCourse({ isTraining = true }: { isTraining?: boolean } = {}) {
  const { course, lessons } = await catalogCourseFixture({
    isTraining,
    lessonCounts: [1, 1],
    title: `Teaching fractions ${randomUUID()}`,
  });

  const lessonIds = lessons.flat().map(({ id }) => id);

  await db
    .insert(tables.steps)
    .values(
      lessonIds.flatMap((lessonId) =>
        (["explanation", "check"] as const).map((kind, position) => ({
          content: playableStepContent[kind],
          kind,
          lessonId,
          position,
          ...provenance,
        })),
      ),
    );

  return { course, lessonIds };
}

function pass(minutes: number) {
  vi.setSystemTime(Date.now() + minutes * MS_PER_MINUTE);
}

describe("a teacher's own training", () => {
  let world: SchoolWorld;

  beforeAll(async () => {
    world = await makeSchoolWorld();
  });

  beforeEach(() => {
    forbidAi();
    vi.useFakeTimers({ now: START, toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function start({ courseId, lessonId }: { courseId: string; lessonId: string }) {
    const { schoolId } = world.home;
    const started = await changeSchool(startTraining, { courseId, lessonId, schoolId, version: 1 });

    if (started.status !== "ready") {
      throw new Error(`Expected the lesson to start, not ${started.status}`);
    }

    const { clockId, run } = started.data;

    const step = foundRow(await db.query.steps.findFirst({ where: { kind: "check", lessonId } }));

    return {
      answer: (answer: typeof RIGHT | typeof WRONG) =>
        changeSchool(answerTraining, {
          answer,
          attemptId: randomUUID(),
          durationMs: 8000,
          runId: run.runId,
          schoolId,
          stepId: step.id,
        }),
      finish: () =>
        changeSchool(finishTraining, {
          courseId,
          lessonId,
          runId: run.runId,
          schoolId,
          version: 1,
        }),
      leave: () =>
        changeSchool(keepTrainingClock, {
          clock: { clockId, runId: run.runId, sequence: 1, state: "paused" },
          schoolId,
        }),
      run,
    };
  }

  async function takeAll({ courseId, lessonIds }: { courseId: string; lessonIds: string[] }) {
    for (const lessonId of lessonIds) {
      // oxlint-disable-next-line no-await-in-loop -- One lesson after the other.
      const opened = await start({ courseId, lessonId });
      pass(9);
      // oxlint-disable-next-line no-await-in-loop -- One lesson after the other.
      await opened.answer(RIGHT);
      // oxlint-disable-next-line no-await-in-loop -- One lesson after the other.
      await opened.finish();
    }
  }

  it("counts the time in its lessons, and gives a certificate anyone can check", async () => {
    const { schoolId } = world.home;
    const { course, lessonIds } = await makeCourse();
    const [first = "", second = ""] = lessonIds;
    const courseId = course.id;

    await world.as("mathTeacher", async () => {
      const one = await start({ courseId, lessonId: first });
      pass(6);
      await one.answer(WRONG);
      pass(2);
      await one.answer(RIGHT);

      // They close the page, and come back the next day.
      await one.leave();
      pass(24 * 60);

      const again = await start({ courseId, lessonId: first });

      expect(again.run.answers.at(-1)).toMatchObject({ isCorrect: true });

      await expect(again.finish()).resolves.toMatchObject({
        data: { certificate: null, finished: { right: 0, waiting: 0, wrong: 1 } },
      });

      const two = await start({ courseId, lessonId: second });
      pass(4);
      await two.answer(RIGHT);
      // The page stays open with nobody there.
      pass(300);

      await expect(two.finish()).resolves.toMatchObject({
        data: { certificate: { name: "Marina Duarte", title: course.title } },
      });
    });

    const mine = await world.as("mathTeacher", () => getTraining({ language: "en", schoolId }));

    const certificate =
      mine.status === "ready"
        ? mine.data.certificates.find((one) => one.courseId === courseId)
        : undefined;

    expect(certificate).toMatchObject({ minutes: 12, title: course.title });

    await expect(getPublicCertificate(certificate?.code ?? "")).resolves.toMatchObject({
      completedOn: "2026-09-15",
      lessonsStudied: 2,
      minutes: 12,
      recipientName: "Marina Duarte",
      school: { name: expect.stringContaining("Riverside Middle School · ") },
      title: course.title,
      topics: ["Chapter 1", "Chapter 2"],
    });
  });

  it("keeps nothing of what they answered, and shows nobody how they did", async () => {
    const { schoolId } = world.home;
    const { course, lessonIds } = await makeCourse();
    const [lessonId = ""] = lessonIds;
    const courseId = course.id;

    const open = await world.as("homeroom", async () => {
      const opened = await start({ courseId, lessonId });
      pass(5);
      await opened.answer(WRONG);
      return opened;
    });

    const read = () =>
      asSchool(schoolId, (client) =>
        client.query.trainingLessons.findFirst({ where: { id: open.run.runId } }).then(foundRow),
      );

    expect(JSON.stringify(await read())).not.toContain(WRONG.optionId);

    // Somebody else who has the lesson's id gets nothing of it, whoever they are.
    for (const persona of ["mathTeacher", "principal"] as const) {
      // oxlint-disable-next-line no-await-in-loop -- One person after the other.
      await world.as(persona, async () => {
        await expect(open.answer(RIGHT)).resolves.toMatchObject({
          data: { outcome: { status: "notFound" } },
        });

        await expect(open.finish()).resolves.toMatchObject({ status: "refused" });

        await expect(getTrainingLesson({ courseId, lessonId, schoolId })).resolves.toMatchObject({
          data: { run: null },
        });
      });
    }

    const records = await world.as("office", () =>
      takeRecords({ language: "en", whose: { schoolId } }),
    );

    expect(records.status).toBe("ready");

    await world.as("homeroom", () => open.finish());

    await expect(read()).resolves.toMatchObject({ place: null, seconds: 300 });

    const seen = await world.as("principal", () => getTrainingHours({ schoolId }));
    const text = JSON.stringify(seen);

    expect(seen.status).toBe("ready");
    expect(text).not.toContain("Hana");
    expect(text).not.toContain(course.title);
  });

  it("shows the school who finished what, and its town only the hours of each school", async () => {
    const { schoolId } = world.home;
    const { course, lessonIds } = await makeCourse();
    const courseId = course.id;

    await world.as("substitute", () => takeAll({ courseId, lessonIds }));

    await expect(
      world.as("principal", () => getTrainingHours({ schoolId })),
    ).resolves.toMatchObject({
      data: {
        finished: expect.arrayContaining([
          expect.objectContaining({ minutes: 18, name: "Sam Weiss", title: course.title }),
        ]),
        isTown: false,
      },
    });

    const own = await ready(world.as("principal", () => getTrainingHours({ schoolId })));
    const finished = own.finished.reduce((sum, { minutes }) => sum + minutes, 0);

    // The total is what's listed, for the school and for its town.
    expect(own.schools).toStrictEqual([expect.objectContaining({ minutes: finished })]);

    const { parentId } = foundRow(await db.query.schools.findFirst({ where: { id: schoolId } }));

    const town = await world.as("townOffice", () => getTrainingHours({ schoolId: parentId ?? "" }));

    expect(town).toMatchObject({
      data: {
        finished: [],
        isTown: true,
        schools: expect.arrayContaining([
          expect.objectContaining({ id: schoolId, minutes: finished }),
          expect.objectContaining({ id: world.sibling.schoolId, minutes: 0 }),
        ]),
      },
    });

    expect(JSON.stringify(town)).not.toContain("Weiss");

    // Asked about one of its schools, which is what that school's own page asks.
    await expect(
      world.as("townOffice", () => getTrainingHours({ schoolId })),
    ).resolves.toMatchObject({
      data: { finished: [], schools: [{ id: schoolId, minutes: finished }] },
    });
  });

  it("offers a course once our team marks it and all of it is written", async () => {
    const { schoolId } = world.home;
    const { course, lessonIds } = await makeCourse({ isTraining: false });
    const [lessonId = ""] = lessonIds;

    await world.as("mathTeacher", async () => {
      const sent = { courseId: course.id, lessonId, schoolId, version: 1 };

      await expect(changeSchool(startTraining, sent)).resolves.toMatchObject({
        reason: "notForYou",
      });

      await expect(getTrainingLesson(sent)).resolves.toStrictEqual({ status: "notFound" });

      await db
        .update(tables.courses)
        .set({ isTraining: true })
        .where(eq(tables.courses.id, course.id));

      await db
        .update(tables.lessons)
        .set({ contentStatus: "pending" })
        .where(eq(tables.lessons.id, lessonId));

      await expect(loadCatalogCourse(course.id)).resolves.toMatchObject({ isOffered: false });

      await db
        .update(tables.lessons)
        .set({ contentStatus: "completed" })
        .where(eq(tables.lessons.id, lessonId));

      await expect(changeSchool(startTraining, sent)).resolves.toMatchObject({ status: "ready" });

      // Whoever began it goes on when it's no longer offered.
      await db
        .update(tables.courses)
        .set({ isTraining: false })
        .where(eq(tables.courses.id, course.id));

      await expect(changeSchool(startTraining, sent)).resolves.toMatchObject({ status: "ready" });
    });
  });

  it("puts a name that was wrong right on the certificate too", async () => {
    const { course, lessonIds } = await makeCourse();
    await world.as("coordinator", () => takeAll({ courseId: course.id, lessonIds }));

    const row = foundRow(await db.query.certificates.findFirst({ where: { courseId: course.id } }));

    expect(row.publicName).toBe("Cora Bell");

    await world.as("office", () =>
      changeSchool(changePerson, {
        facts: { familyName: "Bell Lima", givenName: "Cora" },
        personId: row.holderId ?? "",
      }),
    );

    await expect(getPublicCertificate(row.code)).resolves.toMatchObject({
      recipientName: "Cora Bell Lima",
    });
  });
});
