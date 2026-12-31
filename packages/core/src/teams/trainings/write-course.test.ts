import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { ask } from "../_test-utils/ask-teams";
import { startPaying } from "../_test-utils/paying-team";
import { makeCourse, readHolds } from "../_test-utils/teams-courses";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { MAX_NAMINGS_A_DAY } from "../writing/course-work";
import { requestNaming } from "../writing/request-writing";
import { changeBrief } from "./brief";
import { createTraining } from "./create-training";
import { BY_HAND } from "./find-teachable-course";
import { seeTraining } from "./see-training";
import { writeWhatFailed } from "./write-again";
import { writeCourse } from "./write-course";

const NAMES = ["Money back", "Store credit", "Free repair"];

async function ownCourse({ organizationId }: TeamsWorld) {
  const course = await makeCourse({ chapters: [NAMES], contentStatus: "pending", organizationId });

  const made = await db.transaction((tx) =>
    createTraining(tx, { course: { id: course.courseId }, organizationId, title: "Refunds" }),
  );

  return { ...course, trainingId: made.status === "created" ? made.trainingId : "" };
}

type Course = Awaited<ReturnType<typeof ownCourse>>;

function askForNames(world: TeamsWorld, { courseId, trainingId }: Course) {
  const { organizationId } = world;

  return db.transaction((tx) =>
    requestNaming(tx, {
      courseId,
      payer: { kind: "company", organizationId },
      trainingId,
      userId: world.people.writer.userId,
    }),
  );
}

async function namedCourse({ limit }: { limit?: number } = {}) {
  const world = await makeTeamsWorld();
  await startPaying(world, { limit });
  const course = await ownCourse(world);
  await askForNames(world, course);
  return { ...course, world };
}

function write(
  world: TeamsWorld,
  sent: { lessonIds: readonly string[]; trainingId: string },
  as: "maya" | "writer" = "writer",
) {
  return ask(world, { as, capability: writeCourse, sent });
}

function see(world: TeamsWorld, trainingId: string) {
  return ask(world, { as: "writer", capability: seeTraining, sent: { trainingId } });
}

describe("a course whose lessons are named", () => {
  it("costs nothing and says about how much, until one press writes the kept lessons once", async () => {
    const { lessonIds, trainingId, world } = await namedCourse();
    const [first = "", second = "", third = ""] = lessonIds;

    await world.db
      .insert(tables.teamsPoints)
      .values({
        key: randomUUID(),
        lessonId: third,
        textHash: "policy",
        trainingId,
        words: "We repair it for two years.",
      });

    const seen = await see(world, trainingId);
    const lessonCents = seen.status === "ready" ? (seen.data.about?.lessonCents ?? 0) : 0;

    expect(seen).toMatchObject({
      data: {
        about: { cents: lessonCents * NAMES.length },
        editions: [{ lessons: NAMES.map((title) => ({ title, writing: "notStarted" })) }],
        stage: "named",
      },
    });

    await expect(readHolds(world.organizationId)).resolves.toStrictEqual([]);

    const kept = { lessonIds: [first, second], trainingId };

    const presses = await Promise.all([
      write(world, kept),
      write(world, kept),
      write(world, { lessonIds, trainingId }, "maya"),
    ]);

    expect(presses.every(({ status }) => status === "ready")).toBe(true);

    const [after, holds, points] = await Promise.all([
      see(world, trainingId),
      readHolds(world.organizationId),
      world.db.query.teamsPoints.findMany({ where: { trainingId } }),
    ]);

    // Whoever pressed first decides, and nobody's press holds again.
    const edition = after.status === "ready" ? after.data.editions[0] : null;
    const written = edition?.lessons.map(({ id }) => id) ?? [];
    const heldFor = holds.map(({ lessonId }) => lessonId ?? "").toSorted();

    expect(after).toMatchObject({ data: { about: null, stage: "writing" } });
    expect([lessonIds, kept.lessonIds]).toContainEqual(written);
    expect(heldFor).toStrictEqual(written.toSorted());
    expect(points[0]?.lessonId).toBe(written.includes(third) ? third : null);
  });

  it("holds for all of them or none, and stays as it was", async () => {
    const { lessonIds, trainingId, world } = await namedCourse({ limit: 1.5 });
    const [first = ""] = lessonIds;

    await expect(write(world, { lessonIds, trainingId })).resolves.toStrictEqual({
      reason: "limitFull",
      status: "refused",
    });

    await expect(readHolds(world.organizationId)).resolves.toStrictEqual([]);

    await expect(see(world, trainingId)).resolves.toMatchObject({
      data: { editions: [{ lessons: NAMES.map((title) => ({ title })) }], stage: "named" },
    });

    await expect(write(world, { lessonIds: [first], trainingId })).resolves.toMatchObject({
      data: { lessons: 1 },
    });
  });

  it("takes no lesson of another course", async () => {
    const { lessonIds, trainingId, world } = await namedCourse();

    await expect(
      write(world, { lessonIds: [...lessonIds, world.draft.lessonId], trainingId }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(readHolds(world.organizationId)).resolves.toStrictEqual([]);
  });

  it("is one of at most thirty a day the company never paid to write, even asked at once", async () => {
    const { lessonIds, trainingId, world } = await namedCourse();
    const { organizationId } = world;
    const [first = ""] = lessonIds;
    const [one, another, later] = await Promise.all([1, 2, 3].map(() => ownCourse(world)));

    await db.transaction((tx) =>
      changeBrief(tx, {
        change: ({ namings: [at = ""] }) => ({
          namings: Array.from({ length: MAX_NAMINGS_A_DAY - 1 }, () => at),
        }),
        organizationId,
        trainingId,
      }),
    );

    const answers = await Promise.all(
      [one, another].map((course) => askForNames(world, foundRow(course))),
    );

    expect(answers.map(({ status }) => status).toSorted()).toStrictEqual(["namedEnough", "owed"]);

    // Typed by hand they pay for nothing, and neither does trying again with none left to write.
    await db
      .update(tables.lessons)
      .set({ contentStatus: "completed", promptVersion: BY_HAND })
      .where(matching.lessons({ id: { in: [...lessonIds] } }));

    await ask(world, { as: "writer", capability: writeWhatFailed, sent: { trainingId } });

    await expect(askForNames(world, foundRow(later))).resolves.toStrictEqual({
      status: "namedEnough",
    });

    await db
      .update(tables.lessons)
      .set({ contentStatus: "pending", promptVersion: "test" })
      .where(eq(tables.lessons.id, first));

    await write(world, { lessonIds: [first], trainingId });

    await expect(askForNames(world, foundRow(later))).resolves.toStrictEqual({ status: "owed" });
  });
});
