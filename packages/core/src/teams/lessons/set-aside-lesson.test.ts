import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { beforeEach, describe, expect, it } from "vitest";
import { readLessonRepairBase } from "../../library/lessons/_utils/lesson-repair-base";
import { setAsidePublishedLesson } from "../../library/quality/set-aside-published-lesson";
import { get } from "../_test-utils/ask-teams";
import { takeLesson } from "../_test-utils/catalog-course";
import { writeCourse } from "../_test-utils/given-course";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { setCourseMark } from "../trainings/set-course-test";
import { finishWaiting } from "../work/finish-waiting";
import { openSetAside } from "../writing/write-anew";
import { seeCourse } from "./see-course";
import { seeLessonToCome } from "./see-lesson-to-come";

const MINUTES = 4;
const THAT_DAY = new Date("2026-04-07T15:00:00Z");

const ofTraining = (trainingId: string) => eq(tables.teamsProofs.trainingId, trainingId);

describe("a lesson our checks set aside after a company gave its course", () => {
  let world: TeamsWorld;
  let lessonIds: string[];

  beforeEach(async () => {
    world = await makeTeamsWorld();

    const made = await Promise.all(
      ["The day decides", "Say no and still help", "What do you offer?"].map((title) =>
        playableLessonFixture({
          lesson: {
            estimatedMinutes: MINUTES,
            language: "en",
            organizationId: world.organizationId,
            title,
            visibility: "private",
          },
          steps: ["explanation", "check"],
        }),
      ),
    );

    const lessons = made.map(({ lesson }) => lesson);
    lessonIds = lessons.map(({ id }) => id);
    await writeCourse(world, { lessons, trainingId: world.refunds.trainingId });

    await world.db
      .update(tables.teamsTrainings)
      .set({ mark: null })
      .where(eq(tables.teamsTrainings.id, world.refunds.trainingId));
  });

  /** The course the world comes with, whose third lesson is its test. */
  const tested = async () => {
    world = await makeTeamsWorld();
    return world.refunds;
  };

  const take = async (persona: Persona, ids: readonly string[]) => {
    for (const lessonId of ids) {
      // oxlint-disable-next-line no-await-in-loop -- One lesson after the other, as somebody takes them.
      await takeLesson(world, { givenId: world.refunds.workOf(persona), lessonId, persona });
    }
  };

  const setAside = async (lessonId: string) => {
    const version = 1;
    const repairBase = (await readLessonRepairBase({ lessonId, version })) ?? "";

    await expect(setAsidePublishedLesson({ lessonId, repairBase, version })).resolves.toBe(true);

    await expect(
      db.$count(
        tables.followUps,
        matching.followUps({ key: `finishWaiting:${world.organizationId}` }),
      ),
    ).resolves.toBe(1);

    await finishWaiting({ organizationId: world.organizationId });
  };

  const readWork = (persona: Persona) =>
    world.db.query.teamsWorks
      .findFirst({ where: { id: world.refunds.workOf(persona) } })
      .then(foundRow);

  const listTheirs = async (persona: Persona) => {
    const { lessons } = await get(world, {
      as: persona,
      capability: seeCourse,
      sent: { givenId: world.refunds.workOf(persona) },
    });

    return lessons.map(({ id }) => id);
  };

  it("ends for whoever did the rest, on the day they did it, with a proof of what they did", async () => {
    const [first = "", second = "", last = ""] = lessonIds;
    await take("nina", [first, second]);
    await take("priya", [first]);

    await world.db
      .update(tables.teamsOwnParts)
      .set({ doneAt: THAT_DAY })
      .where(
        matching.teamsOwnParts({
          doneAt: { isNotNull: true },
          workId: world.refunds.workOf("nina"),
        }),
      );

    await setAside(last);

    const [nina, priya, noah, proofs] = await Promise.all([
      readWork("nina"),
      readWork("priya"),
      readWork("noah"),
      world.db.query.teamsProofs.findMany({ where: { trainingId: world.refunds.trainingId } }),
    ]);

    expect(nina.doneOn).toStrictEqual(new Date("2026-04-07"));
    expect(priya.doneOn).toBeNull();
    expect(noah.doneOn).toBeNull();
    expect(proofs).toHaveLength(1);

    expect(proofs[0]).toMatchObject({
      doneOn: new Date("2026-04-07"),
      personId: nina.personId,
      plannedMinutes: 2 * MINUTES,
    });

    expect(proofs[0]?.textHashes).toHaveLength(2);

    // Whoever is in it, and whoever hasn't begun, goes on with the others.
    await expect(listTheirs("priya")).resolves.toStrictEqual([first, second]);
    await expect(listTheirs("noah")).resolves.toStrictEqual([first, second]);

    await take("priya", [second]);
    await take("noah", [first, second]);

    const others = await Promise.all([readWork("priya"), readWork("noah")]);

    expect(others.map(({ doneOn }) => doneOn !== null)).toStrictEqual([true, true]);
  });

  it("is theirs again once it's written again, and what somebody finished stays finished", async () => {
    const [first = "", second = "", last = ""] = lessonIds;
    await take("nina", [first, second]);
    await take("priya", [first]);
    await setAside(last);

    const done = await readWork("nina");
    const { organizationId } = world;
    await db.transaction((tx) => openSetAside(tx, { lessonIds: [last], organizationId }));

    await db
      .update(tables.steps)
      .set({ createdAt: new Date(), id: randomUUID(), version: 2 })
      .where(matching.steps({ lessonId: last, position: 0 }));

    await db.delete(tables.steps).where(matching.steps({ lessonId: last, version: 1 }));

    await db
      .update(tables.lessons)
      .set({ contentStatus: "completed" })
      .where(eq(tables.lessons.id, last));

    await finishWaiting({ organizationId });

    expect(done.doneOn).not.toBeNull();
    await expect(readWork("nina")).resolves.toStrictEqual(done);
    await expect(listTheirs("priya")).resolves.toStrictEqual(lessonIds);

    await take("priya", [second]);

    await expect(readWork("priya")).resolves.toMatchObject({ doneOn: null });

    const part = await world.db.query.teamsOwnParts.findFirst({
      where: { lessonId: last, workId: world.refunds.workOf("priya") },
    });

    // Not the screens our checks took away.
    expect(part).toMatchObject({ doneAt: null, lessonVersion: null });
  });

  it("never ends a course for somebody who hasn't passed its test, until a person takes the test out", async () => {
    const { lessons, trainingId } = await tested();
    const [first = "", second = "", testId = ""] = lessons.map(({ id }) => id);
    await take("nina", [first, second]);
    await setAside(testId);

    await expect(readWork("nina")).resolves.toMatchObject({ doneOn: null });
    await expect(listTheirs("nina")).resolves.toStrictEqual([first, second, testId]);

    // Whoever runs its courses has the test written again, never whoever has to pass it.
    await expect(
      get(world, {
        as: "nina",
        capability: seeLessonToCome,
        sent: { givenId: world.refunds.workOf("nina"), lessonId: testId },
      }),
    ).resolves.toMatchObject({ canAsk: false, isGoing: false });

    await take("noah", [first, second]);

    await expect(readWork("noah")).resolves.toMatchObject({ doneOn: null });
    await expect(world.db.$count(tables.teamsProofs, ofTraining(trainingId))).resolves.toBe(0);

    await get(world, { capability: setCourseMark, sent: { mark: null, trainingId } });
    await finishWaiting({ organizationId: world.organizationId });

    await expect(world.db.$count(tables.teamsProofs, ofTraining(trainingId))).resolves.toBe(2);
  });
});
