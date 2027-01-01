import { db, eq, matching, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { settleHold } from "../../brands/billing/charges";
import { endWork } from "../_test-utils/end-work";
import { payingTeam, readMonth } from "../_test-utils/paying-team";
import { makeCourse, readHolds } from "../_test-utils/teams-courses";
import { makeCompany } from "../_test-utils/teams-world";
import { systemDb } from "../access/system-db";
import { type WritingPayer } from "../jobs";
import { changeBrief } from "../trainings/brief";
import { addEdition, createTraining } from "../trainings/create-training";
import { MAX_NAMINGS_A_DAY } from "./course-work";
import { holdNamedLessons } from "./hold-named-lessons";
import { findPayer, requestNaming, requestWriting } from "./request-writing";

function listOwed(userId: string) {
  return db.query.followUps.findMany({ where: { kind: "teams", userId } });
}

async function makeTraining(organizationId: string) {
  const course = await makeCourse({ contentStatus: "pending", organizationId });

  const made = await db.transaction((tx) =>
    createTraining(tx, { course: { id: course.courseId }, organizationId, title: "Refunds" }),
  );

  return { ...course, trainingId: made.status === "created" ? made.trainingId : "" };
}

type Training = Awaited<ReturnType<typeof makeTraining>>;

function name({
  organizationId,
  training: { courseId, trainingId },
  userId,
}: {
  organizationId: string;
  training: Pick<Training, "courseId" | "trainingId">;
  userId: string;
}) {
  return db.transaction(async (tx) => {
    const payer = await findPayer(tx, { organizationId, trainingId });
    return requestNaming(tx, { courseId, payer, trainingId, userId });
  });
}

async function askCourse({ organizationId }: { organizationId: string }, userId: string) {
  return name({ organizationId, training: await makeTraining(organizationId), userId });
}

function askFor({
  lessonIds,
  organizationId,
  userId,
}: {
  lessonIds: string[];
  organizationId: string;
  userId: string;
}) {
  return db.transaction((tx) =>
    requestWriting(tx, { lessons: lessonIds, payer: { kind: "company", organizationId }, userId }),
  );
}

describe(requestWriting, () => {
  it("puts a company's lessons on its bill, each with a hold its run carries", async () => {
    const [{ organizationId }, user] = await Promise.all([payingTeam(), userFixture()]);
    const { lessonIds, trainingId } = await makeTraining(organizationId);

    const asked = await db.transaction(async (tx) => {
      const payer = await findPayer(tx, { organizationId, trainingId });
      return requestWriting(tx, { lessons: lessonIds, payer, userId: user.id });
    });

    expect(asked).toMatchObject({ status: "owed" });

    const [holds, owed] = await Promise.all([readHolds(organizationId), listOwed(user.id)]);

    expect(holds).toHaveLength(lessonIds.length);

    expect(owed).toMatchObject([
      {
        input: {
          job: "writeLessons",
          lessons: expect.arrayContaining(
            holds.map(({ id }) => ({ holdId: id, lessonId: expect.any(String) })),
          ),
        },
      },
    ]);
  });

  it("names a course once however many ask, on us, and again once that ended without names", async () => {
    const [{ organizationId }, first, second] = await Promise.all([
      payingTeam(),
      userFixture(),
      userFixture(),
    ]);

    const training = await makeTraining(organizationId);
    const ask = (userId: string) => name({ organizationId, training, userId });

    await expect(
      Promise.all([ask(first.id), ask(first.id), ask(second.id)]),
    ).resolves.toStrictEqual(Array.from({ length: 3 }, () => ({ status: "owed" })));

    const listNamings = async () =>
      [...(await listOwed(first.id)), ...(await listOwed(second.id))].length;

    await expect(listNamings()).resolves.toBe(1);

    const { courseId, trainingId } = training;
    await endWork(systemDb(db, organizationId), { courseId, organizationId, trainingId });
    await ask(second.id);

    await expect(listNamings()).resolves.toBe(2);
    await expect(readHolds(organizationId)).resolves.toStrictEqual([]);
  });

  it("lets a second company pay for a lesson of ours after the first one's writing failed", async () => {
    const companies = await Promise.all([payingTeam(), payingTeam()]);
    const user = await userFixture();
    const { lessonIds } = await makeCourse({ contentStatus: "pending", organizationId: null });

    const ask = async ({ organizationId }: { organizationId: string }) => {
      const payer: WritingPayer = { kind: "company", organizationId };

      return db.transaction((tx) =>
        requestWriting(tx, { lessons: lessonIds, payer, userId: user.id }),
      );
    };

    const [first, second] = companies;

    await expect(ask(first)).resolves.toMatchObject({ status: "owed" });

    const held = await readHolds(first.organizationId);
    await Promise.all(held.map(({ id }) => settleHold(id)));

    await db
      .update(tables.lessons)
      .set({ contentStatus: "failed" })
      .where(matching.lessons({ id: { in: [...lessonIds] } }));

    await expect(ask(second)).resolves.toMatchObject({ status: "owed" });
    await expect(readHolds(second.organizationId)).resolves.toHaveLength(lessonIds.length);
  });

  it("refuses a company with no plan, and owes nothing", async () => {
    const { organizationId } = await makeCompany();
    const user = await userFixture();
    const { lessonIds } = await makeCourse({ contentStatus: "pending", organizationId });

    await expect(askFor({ lessonIds, organizationId, userId: user.id })).resolves.toStrictEqual({
      status: "noPlan",
    });

    await expect(listOwed(user.id)).resolves.toStrictEqual([]);
  });

  it("never writes another company's lesson, whoever says they pay", async () => {
    const [{ organizationId }, other, user] = await Promise.all([
      payingTeam(),
      makeCompany(),
      userFixture(),
    ]);

    const { lessonIds } = await makeTraining(other.organizationId);

    await expect(askFor({ lessonIds, organizationId, userId: user.id })).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it("sets nothing aside when the limit has room for one of two", async () => {
    const [{ organizationId }, user] = await Promise.all([
      payingTeam({ limit: 1.5 }),
      userFixture(),
    ]);

    const { lessonIds } = await makeTraining(organizationId);

    await expect(askFor({ lessonIds, organizationId, userId: user.id })).resolves.toStrictEqual({
      status: "limitFull",
    });

    await expect(readMonth(organizationId)).resolves.toMatchObject({ reservedMicros: 0n });
    await expect(listOwed(user.id)).resolves.toStrictEqual([]);
  });

  it("asks for nothing that's written already", async () => {
    const [{ organizationId }, user] = await Promise.all([payingTeam(), userFixture()]);
    const { lessonIds } = await makeCourse({ organizationId });

    await expect(askFor({ lessonIds, organizationId, userId: user.id })).resolves.toStrictEqual({
      lessonIds: [],
      status: "owed",
    });

    await expect(readHolds(organizationId)).resolves.toStrictEqual([]);
  });
});

describe(requestNaming, () => {
  it("writes one free course for somebody alone: once for the company, once for the account", async () => {
    const [first, second, user, friend] = await Promise.all([
      makeCompany(),
      makeCompany(),
      userFixture(),
      userFixture(),
    ]);

    const answers = await Promise.all([askCourse(first, user.id), askCourse(second, user.id)]);

    expect(answers.map(({ status }) => status).toSorted()).toStrictEqual(["freeUsed", "owed"]);

    const taken = answers[0]?.status === "owed" ? first : second;

    await expect(askCourse(taken, friend.id)).resolves.toStrictEqual({ status: "freeUsed" });

    await expect(listOwed(user.id)).resolves.toMatchObject([
      { input: { job: "nameCourse", payer: { kind: "free" } } },
    ]);
  });

  it("writes what failed in the free course again, and nothing else for nothing", async () => {
    const { organizationId } = await makeCompany();
    const user = await userFixture();

    const [free, other, spanish] = await Promise.all([
      makeTraining(organizationId),
      makeTraining(organizationId),
      makeCourse({ contentStatus: "pending", language: "es", organizationId }),
    ]);

    const { trainingId } = free;
    await name({ organizationId, training: free, userId: user.id });

    await db.transaction((tx) =>
      addEdition(tx, { course: { id: spanish.courseId }, organizationId, trainingId }),
    );

    const askLessons = (lessons: string[], payFor: string) =>
      db.transaction((tx) =>
        requestWriting(tx, {
          lessons,
          payer: { kind: "free", organizationId, trainingId: payFor },
          userId: user.id,
        }),
      );

    const answers = await Promise.all([
      askLessons(free.lessonIds, trainingId),
      askLessons(other.lessonIds, other.trainingId),
      askLessons(other.lessonIds, trainingId),
      askLessons(spanish.lessonIds, trainingId),
    ]);

    expect(answers.map(({ status }) => status)).toStrictEqual([
      "owed",
      "freeUsed",
      "notFound",
      "notFound",
    ]);

    await expect(
      name({ organizationId, training: { ...spanish, trainingId }, userId: user.id }),
    ).resolves.toStrictEqual({ status: "freeUsed" });
  });

  it("counts every try at the free course, so one that keeps failing stops at the day's limit", async () => {
    const { organizationId } = await makeCompany();
    const [user, training] = await Promise.all([userFixture(), makeTraining(organizationId)]);
    const { courseId, trainingId } = training;

    const failToName = async () => {
      const answer = await name({ organizationId, training, userId: user.id });
      await endWork(systemDb(db, organizationId), { courseId, organizationId, trainingId });
      return answer;
    };

    await expect(failToName()).resolves.toStrictEqual({ status: "owed" });

    await db.transaction((tx) =>
      changeBrief(tx, {
        change: ({ namings: [at = ""] }) => ({
          namings: Array.from({ length: MAX_NAMINGS_A_DAY - 1 }, () => at),
        }),
        organizationId,
        trainingId,
      }),
    );

    await expect(failToName()).resolves.toStrictEqual({ status: "owed" });
    await expect(failToName()).resolves.toStrictEqual({ status: "namedEnough" });
  });

  it("never writes another company's course, and sets nothing aside for it", async () => {
    const [{ organizationId }, other, user] = await Promise.all([
      payingTeam(),
      makeCompany(),
      userFixture(),
    ]);

    const theirs = await makeTraining(other.organizationId);

    await expect(
      name({ organizationId, training: theirs, userId: user.id }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(readHolds(organizationId)).resolves.toStrictEqual([]);
    await expect(listOwed(user.id)).resolves.toStrictEqual([]);
  });

  it("writes nothing more of a course somebody put away while it waited for room", async () => {
    const [{ organizationId }, user] = await Promise.all([payingTeam(), userFixture()]);
    const { courseId, trainingId } = await makeTraining(organizationId);

    await db
      .update(tables.teamsTrainings)
      .set({ state: "retired" })
      .where(eq(tables.teamsTrainings.id, trainingId));

    await expect(
      holdNamedLessons({
        courseId,
        isFirst: false,
        payer: { kind: "company", organizationId },
        requestId: user.id,
      }),
    ).resolves.toStrictEqual({ held: [], waiting: [] });

    await expect(readHolds(organizationId)).resolves.toStrictEqual([]);
  });

  it("leaves the free course of a company with a plan alone", async () => {
    const [{ db: client, organizationId }, user] = await Promise.all([payingTeam(), userFixture()]);
    await name({ organizationId, training: await makeTraining(organizationId), userId: user.id });

    await expect(listOwed(user.id)).resolves.toMatchObject([
      { input: { payer: { kind: "company", organizationId } } },
    ]);

    await expect(client.query.teamsCompanies.findFirst()).resolves.toMatchObject({
      freeCourseById: null,
    });
  });
});
