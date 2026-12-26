import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { settleHold } from "../../brands/billing/charges";
import { MAX_LESSON_DRAFTS } from "../../library/generation/held-back-drafts";
import { holdBackLessonDraft } from "../../library/generation/hold-back-lesson";
import { ask, get } from "../_test-utils/ask-teams";
import { makeCatalogCourse, takeLesson } from "../_test-utils/catalog-course";
import { startPaying } from "../_test-utils/paying-team";
import { readHolds } from "../_test-utils/teams-courses";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { give } from "../giving/give";
import { seeLibraryCourse } from "../library/see-library-course";
import { seeMyCourses } from "../today/see-my-courses";
import { measureLibraryCourses } from "../trainings/find-library-chapters";
import { takeLibraryCourse } from "../trainings/take-library-course";
import { finishWaiting } from "../work/finish-waiting";
import { settleLibraryEditions } from "../writing/settle-editions";
import { seeCourse } from "./see-course";
import { seeLessonToCome } from "./see-lesson-to-come";
import { askForLesson } from "./write-ahead";

const CHAPTERS = [
  ["Cells", "Sums"],
  ["Averages", "Dates", "Names"],
  ["Charts", "Tables", "Filters"],
];

const EVERY = CHAPTERS.flat().length;
const FIRST = 5;

async function wholeCourse() {
  const world = await makeTeamsWorld({ isPaid: false });
  await startPaying(world);
  const course = await makeCatalogCourse(CHAPTERS);

  const { trainingId, writing } = await get(world, {
    capability: takeLibraryCourse,
    sent: { courseId: course.courseId, title: "Excel" },
  });

  const giveTo = (...personas: Persona[]) =>
    get(world, {
      capability: give,
      sent: {
        by: null,
        to: { kind: "some", personIds: personas.map((persona) => world.people[persona].id) },
        what: { kind: "training", trainingId },
        whoeverJoins: false,
      },
    });

  const workOf = async (persona: Persona) => {
    const works = await world.db.query.teamsWorks.findMany({
      where: { personId: world.people[persona].id, trainingId },
    });

    return works.map(({ id }) => id);
  };

  /** As the workflow does once a run ends. */
  const finishWriting = async (lessonIds: readonly string[]) => {
    await course.write(lessonIds);
    const holds = await readHolds(world.organizationId);
    await Promise.all(holds.map(({ id }) => settleHold(id)));
    await settleLibraryEditions(lessonIds);
  };

  const failWriting = async (lessonId: string) => {
    const holds = await readHolds(world.organizationId);
    await Promise.all(holds.map(({ id }) => settleHold(id)));

    await db
      .update(tables.lessons)
      .set({ contentStatus: "failed" })
      .where(eq(tables.lessons.id, lessonId));
  };

  return { ...course, failWriting, finishWriting, giveTo, trainingId, workOf, world, writing };
}

async function listAsked({ organizationId }: TeamsWorld): Promise<(string | null)[]> {
  const holds = await readHolds(organizationId);
  return holds.map(({ lessonId }) => lessonId);
}

describe("a whole course of Zoonk's, given at once", () => {
  it("has only its first lessons written, and reaches people once those are there", async () => {
    const { chapterIds, finishWriting, giveTo, lessonIds, trainingId, workOf, world, writing } =
      await wholeCourse();

    const edition = foundRow(
      await world.db.query.teamsEditions.findFirst({ where: { trainingId } }),
    );

    const first = lessonIds.slice(0, FIRST);

    expect(edition).toMatchObject({ chapterIds, readyAt: null });
    expect(writing).toBe(FIRST);
    expect(new Set(await listAsked(world))).toStrictEqual(new Set(first));

    await expect(giveTo("nina")).resolves.toMatchObject({ people: 1 });
    await expect(workOf("nina")).resolves.toStrictEqual([]);

    await finishWriting(first.slice(1));

    await expect(workOf("nina")).resolves.toStrictEqual([]);

    await finishWriting(first);
    const works = await workOf("nina");

    expect(works).toHaveLength(1);

    const told = await db.$count(
      tables.teamsMessages,
      matching.teamsMessages({ kind: "given", organizationId: world.organizationId }),
    );

    expect(told).toBe(1);

    // A step that runs again gives nothing twice.
    await settleLibraryEditions(first);

    await expect(workOf("nina")).resolves.toStrictEqual(works);

    const { chapters, lessons } = await get(world, {
      as: "nina",
      capability: seeCourse,
      sent: { givenId: works[0] },
    });

    expect(chapters.map(({ id }) => id)).toStrictEqual(chapterIds);
    expect(lessons.map(({ id }) => id)).toStrictEqual(lessonIds);
    expect(lessons.filter(({ isWritten }) => isWritten)).toHaveLength(FIRST);
  });

  it("has the next lessons written as somebody gets there, once for everybody, whatever the limit says", async () => {
    const { failWriting, finishWriting, giveTo, lessonIds, workOf, world } = await wholeCourse();
    await finishWriting(lessonIds.slice(0, FIRST));
    await giveTo("nina", "priya");
    await world.db.update(tables.teamsCompanies).set({ aiLimitMicros: 1n });

    const [[nina = ""], [priya = ""]] = [await workOf("nina"), await workOf("priya")];
    const [one = "", two = ""] = lessonIds;

    const take = (persona: Persona, givenId: string, lessonId: string) =>
      takeLesson(world, { givenId, lessonId, persona });

    await Promise.all([take("nina", nina, one), take("priya", priya, one)]);

    const asked = await listAsked(world);

    expect(asked).toHaveLength(FIRST + 1);
    expect(asked).toContain(lessonIds[FIRST]);

    // It failed: its hold ended and nothing was written. Whoever goes on asks again.
    await failWriting(foundRow(lessonIds[FIRST]));

    await take("nina", nina, two);
    const again = await listAsked(world);

    expect(new Set(again.slice(FIRST + 1))).toStrictEqual(
      new Set(lessonIds.slice(FIRST, FIRST + 2)),
    );
  });

  it("is done with its last lesson, and keeps the version each was opened in", async () => {
    const { finishWriting, giveTo, lessonIds, trainingId, workOf, world } = await wholeCourse();
    await finishWriting(lessonIds.slice(0, FIRST));
    await giveTo("nina");
    const [givenId = ""] = await workOf("nina");
    const last = lessonIds.at(-1) ?? "";

    for (const lessonId of lessonIds.slice(0, FIRST)) {
      // oxlint-disable-next-line no-await-in-loop -- One lesson after the other, as somebody takes them.
      await takeLesson(world, { givenId, lessonId, persona: "nina" });
    }

    const readPart = () =>
      world.db.query.teamsOwnParts
        .findFirst({ where: { lessonId: last, trainingId } })
        .then(foundRow);

    const readWork = () =>
      world.db.query.teamsWorks.findFirst({ where: { id: givenId } }).then(foundRow);

    await expect(readPart()).resolves.toMatchObject({ doneAt: null, lessonVersion: null });
    await expect(readWork()).resolves.toMatchObject({ doneOn: null });

    await expect(
      world.db.$count(tables.teamsOwnParts, eq(tables.teamsOwnParts.trainingId, trainingId)),
    ).resolves.toBe(EVERY);

    await finishWriting(lessonIds);

    for (const lessonId of lessonIds.slice(FIRST)) {
      // oxlint-disable-next-line no-await-in-loop -- One lesson after the other, as somebody takes them.
      await takeLesson(world, { givenId, lessonId, persona: "nina" });
    }

    const work = await readWork();

    await expect(readPart()).resolves.toMatchObject({ lessonVersion: 1 });
    expect(work.doneOn).not.toBeNull();
  });

  it("writes a lesson for whoever opens it, and for nobody it wasn't given to", async () => {
    const { failWriting, finishWriting, giveTo, lessonIds, workOf, world } = await wholeCourse();
    await finishWriting(lessonIds.slice(0, FIRST));
    await giveTo("nina");
    const [givenId = ""] = await workOf("nina");
    const lessonId = lessonIds.at(-1);

    const askAs = (persona: Persona) =>
      ask(world, { as: persona, capability: askForLesson, sent: { givenId, lessonId } });

    const seeIt = () =>
      get(world, { as: "nina", capability: seeLessonToCome, sent: { givenId, lessonId } });

    await expect(seeIt()).resolves.toMatchObject({
      canAsk: true,
      isFailed: false,
      isGoing: false,
      title: "Filters",
    });

    const setLimit = (aiLimitMicros: bigint | null) =>
      world.db.update(tables.teamsCompanies).set({ aiLimitMicros });

    await setLimit(1n);

    // Far from where they are, it waits for room on the bill.
    await expect(askAs("nina")).resolves.toMatchObject({ reason: "limitFull", status: "refused" });

    await setLimit(null);

    await expect(askAs("priya")).resolves.toMatchObject({ status: "notFound" });

    const twice = await Promise.all([askAs("nina"), askAs("nina")]);

    expect(twice).toStrictEqual([
      { data: { isWritten: false }, status: "ready" },
      { data: { isWritten: false }, status: "ready" },
    ]);

    const asked = await listAsked(world);
    const { given } = await get(world, { as: "nina", capability: seeMyCourses });

    expect(asked.filter((id) => id === lessonId)).toHaveLength(1);
    expect(given.find((course) => course.givenId === givenId)).toMatchObject({ lessons: EVERY });
    await expect(seeIt()).resolves.toMatchObject({ isGoing: true });

    // Nothing is writing it anymore, so the page stops waiting and offers to try again.
    await failWriting(foundRow(lessonId));

    await expect(seeIt()).resolves.toMatchObject({ canAsk: true, isFailed: true, isGoing: false });
  });

  it("leaves out a lesson our checks set aside, and ends for whoever waited only for that one", async () => {
    const { chapterIds, courseId, finishWriting, giveTo, lessonIds, workOf, world } =
      await wholeCourse();

    const last = lessonIds.at(-1) ?? "";
    const others = lessonIds.slice(0, -1);
    await finishWriting(others);
    await giveTo("nina");
    const [givenId = ""] = await workOf("nina");

    for (const lessonId of others) {
      // oxlint-disable-next-line no-await-in-loop -- One lesson after the other, as somebody takes them.
      await takeLesson(world, { givenId, lessonId, persona: "nina" });
    }

    const readWork = () =>
      world.db.query.teamsWorks.findFirst({ where: { id: givenId } }).then(foundRow);

    await expect(readWork()).resolves.toMatchObject({ doneOn: null });

    const [draft, runId] = [{ lessonId: last, model: "test/writer", problems: [] }, "its run"];

    for (const _ of Array.from({ length: MAX_LESSON_DRAFTS })) {
      // oxlint-disable-next-line no-await-in-loop -- One draft after the other.
      await db
        .update(tables.lessons)
        .set({ contentRunId: runId, contentStatus: "running" })
        .where(eq(tables.lessons.id, last));

      // oxlint-disable-next-line no-await-in-loop -- One draft after the other.
      await holdBackLessonDraft({ ...draft, workflowRunId: runId });
    }

    const { lessons } = await get(world, { as: "nina", capability: seeCourse, sent: { givenId } });

    expect(lessons.map(({ id }) => id)).toStrictEqual(others);

    await finishWaiting({ organizationId: world.organizationId });
    const { doneOn } = await readWork();

    expect(doneOn).not.toBeNull();

    await expect(
      get(world, { capability: seeLibraryCourse, sent: { chapterId: chapterIds[0] } }),
    ).resolves.toMatchObject({
      chapters: [{}, {}, { lessons: [{ title: "Charts" }, { title: "Tables" }] }],
    });

    const sizes = await measureLibraryCourses([courseId]);

    expect(sizes.get(courseId)).toStrictEqual({ chapters: 3, lessons: EVERY - 1 });
  });
});
