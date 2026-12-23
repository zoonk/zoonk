import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { makeCourse } from "../_test-utils/teams-courses";
import { makeCompany } from "../_test-utils/teams-world";
import { addEdition, createTraining } from "./create-training";
import { getEdition } from "./get-edition";

const TITLE = "Refunds after 30 days";

function create(input: Parameters<typeof createTraining>[1]) {
  return prisma.$transaction((tx) => createTraining(tx, input));
}

function markReady(organizationId: string, language: string) {
  return prisma.teamsEdition.updateMany({
    data: { readyAt: new Date() },
    where: { language, organizationId },
  });
}

describe(createTraining, () => {
  it("makes a draft of the company's own course, or of chapters picked from Zoonk's library", async () => {
    const { db, organizationId } = await makeCompany();

    const [own, library] = await Promise.all([
      makeCourse({ organizationId }),
      makeCourse({ chapters: [["One"], ["Two"], ["Three"]], organizationId: null }),
    ]);

    const picked = [library.chapterIds[2] ?? "", library.chapterIds[0] ?? ""];

    const made = await Promise.all([
      create({ course: { id: own.courseId }, organizationId, title: TITLE }),
      create({
        course: { chapterIds: picked, id: library.courseId },
        organizationId,
        title: "Two of Zoonk's",
      }),
    ]);

    expect(made).toMatchObject([{ status: "created" }, { status: "created" }]);

    const trainings = await db.teamsTraining.findMany({
      include: { editions: true },
      orderBy: { title: "asc" },
    });

    expect(trainings).toMatchObject([
      { editions: [{ courseId: own.courseId, readyAt: null }], state: "draft", title: TITLE },
      { editions: [{ chapterIds: picked, courseId: library.courseId }], state: "draft" },
    ]);

    await markReady(organizationId, "en");

    await expect(
      getEdition({ language: null, organizationId, trainingId: trainings[1]?.id ?? "" }),
    ).resolves.toMatchObject({ lessons: [{ title: "Three" }, { title: "One" }] });
  });

  it("refuses any course the company may not give, and leaves nothing behind", async () => {
    const [{ db, organizationId }, other, user] = await Promise.all([
      makeCompany(),
      makeCompany({ name: "Harbor Dental" }),
      userFixture(),
    ]);

    const [theirs, library, elsewhere, language, unlisted] = await Promise.all([
      makeCourse({ organizationId: other.organizationId }),
      makeCourse({ organizationId: null }),
      makeCourse({ organizationId: null }),
      makeCourse({ organizationId: null }),
      makeCourse({ organizationId: null }),
    ]);

    const [personal] = await Promise.all([
      prisma.course.create({
        data: {
          language: "en",
          normalizedTitle: "mine",
          slug: randomUUID(),
          title: "Mine",
          userId: user.id,
          visibility: "private",
        },
      }),
      prisma.course.update({ data: { targetLanguage: "it" }, where: { id: language.courseId } }),
      prisma.course.update({ data: { visibility: "private" }, where: { id: unlisted.courseId } }),
    ]);

    const forged = [
      { id: theirs.courseId },
      { id: personal.id },
      { id: randomUUID() },
      { id: language.courseId },
      { id: unlisted.courseId },
      { chapterIds: elsewhere.chapterIds, id: library.courseId },
    ];

    const answers = await Promise.all(
      forged.map((course) => create({ course, organizationId, title: TITLE })),
    );

    expect(answers).toStrictEqual(forged.map(() => ({ status: "notTeachable" })));
    await expect(db.teamsTraining.count()).resolves.toBe(0);
  });
});

describe(getEdition, () => {
  it("gives somebody their language once all of it is written, and the main one until then", async () => {
    const { db, organizationId } = await makeCompany();

    const [english, spanish] = await Promise.all([
      makeCourse({ organizationId }),
      makeCourse({ language: "es", organizationId }),
    ]);

    const made = await create({ course: { id: english.courseId }, organizationId, title: TITLE });
    const trainingId = made.status === "created" ? made.trainingId : "";
    const course = { id: spanish.courseId };

    const add = () =>
      prisma.$transaction((tx) => addEdition(tx, { course, organizationId, trainingId }));

    await expect(add()).resolves.toMatchObject({ status: "created", trainingId });
    await expect(add()).resolves.toStrictEqual({ status: "languageTaken" });
    await expect(db.teamsTraining.count()).resolves.toBe(1);

    const read = (language: string) => getEdition({ language, organizationId, trainingId });

    await expect(read("en")).resolves.toBeNull();

    await markReady(organizationId, "en");

    await expect(read("es")).resolves.toMatchObject({ courseId: english.courseId, language: "en" });

    await markReady(organizationId, "es");

    await expect(read("es")).resolves.toMatchObject({ courseId: spanish.courseId, language: "es" });
    await expect(read("pt")).resolves.toMatchObject({ language: "en" });
  });

  it("knows nothing of another company's training", async () => {
    const [{ organizationId }, other] = await Promise.all([makeCompany(), makeCompany()]);
    const course = await makeCourse({ organizationId });
    const made = await create({ course: { id: course.courseId }, organizationId, title: TITLE });
    await markReady(organizationId, "en");

    await expect(
      getEdition({
        language: "en",
        organizationId: other.organizationId,
        trainingId: made.status === "created" ? made.trainingId : "",
      }),
    ).resolves.toBeNull();
  });
});
