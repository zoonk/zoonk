import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { endOfPlan } from "../_test-utils/plan-end";
import { type Persona, type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import {
  defineSchoolChange,
  defineSchoolList,
  defineSchoolRead,
} from "../access/define-school-capability";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { answerGivenLesson, startLesson } from "../work/play-lesson";

const ofClass = z.strictObject({ classId: uuidSchema() });
const done = z.object({});
const target = ({ classId }: { classId: string }) => ({ class: classId });

const seeRolls = defineSchoolRead({
  area: "attendance",
  input: ofClass,
  name: "seeRolls",
  output: z.object({ count: z.number() }),
  run: async ({ db: client }) => ({ count: await client.$count(tables.attendanceRolls) }),
  target,
});

const takeRoll = defineSchoolChange({
  area: "attendance",
  input: ofClass,
  name: "takeRoll",
  output: done,
  run: async () => ({ after: {}, before: null, output: {} }),
  target,
});

const playLesson = defineSchoolChange({
  area: "learning",
  audiences: ["student"],
  input: ofClass,
  name: "playLesson",
  output: done,
  run: async () => ({ after: {}, before: null, output: {} }),
  target,
});

const listResults = defineSchoolList({
  area: "results",
  from: () => "everySchool",
  input: z.strictObject({}),
  name: "listResults",
  output: z.array(z.object({ schoolId: z.string() })),
  run: ({ reach }) => reach.schoolPeople.findMany({ columns: { schoolId: true } }),
});

describe("a school's plan", () => {
  let world: SchoolWorld;

  beforeAll(async () => {
    world = await makeSchoolWorld();
  });

  /** The town's contract, on which both its schools stand, ends this many days ago. */
  function endPlan(daysAgo: number) {
    return db
      .update(tables.subscriptions)
      .set({ periodEnd: endOfPlan(daysAgo) })
      .where(eq(tables.subscriptions.referenceId, world.townId));
  }

  async function walk(persona: Persona) {
    const { classId } = world.home;

    return world.as(persona, async () => {
      const seen = await askSchool(seeRolls, { classId });
      const changed = await changeSchool(takeRoll, { classId });
      const played = await changeSchool(playLesson, { classId });

      return {
        changed: "reason" in changed ? changed.reason : changed.status,
        played: "reason" in played ? played.reason : played.status,
        seen: seen.status,
      };
    });
  }

  it("goes on 60 days after a payment was due, for a teacher, a student and a principal", async () => {
    await endPlan(-200);

    const contract = foundRow(
      await db.query.organizationContracts.findFirst({ where: { organizationId: world.townId } }),
    );

    await db
      .insert(tables.contractPayments)
      .values({
        amount: 100n,
        contractId: contract.id,
        dueOn: new Date(Date.now() - 60 * MS_PER_DAY),
      });

    const teacher = { changed: "ready", played: "notFound", seen: "ready" };

    await expect(walk("homeroom")).resolves.toStrictEqual(teacher);
    await expect(walk("principal")).resolves.toStrictEqual(teacher);

    await expect(walk("student")).resolves.toStrictEqual({
      changed: "notFound",
      played: "ready",
      seen: "notFound",
    });
  });

  it("works for 30 days after its last, is only read for 90 more, and then is gone", async () => {
    await endPlan(1);

    await expect(walk("homeroom")).resolves.toMatchObject({ changed: "ready", seen: "ready" });

    await endPlan(31);

    await expect(walk("homeroom")).resolves.toMatchObject({ changed: "planEnded", seen: "ready" });

    await expect(walk("student")).resolves.toMatchObject({ played: "planEnded" });

    const { assignmentId, lessonId, stepId, workId } = world.home.given;

    // The lesson the student already opened goes on to its end, and no other one starts.
    await world.as("student", async () => {
      await expect(
        changeSchool(answerGivenLesson, {
          answer: { kind: "check", optionId: "likely" },
          attemptId: randomUUID(),
          durationMs: 4000,
          stepId,
          workId,
        }),
      ).resolves.toMatchObject({ data: { outcome: { status: "checked" } }, status: "ready" });

      await expect(
        changeSchool(startLesson, { assignmentId, lessonId, version: 1 }),
      ).resolves.toStrictEqual({ reason: "planEnded", status: "refused" });
    });

    await endPlan(121);

    await expect(walk("homeroom")).resolves.toMatchObject({
      changed: "notFound",
      seen: "notFound",
    });
  });

  it("shows a town only the schools its contract covers", async () => {
    await endPlan(-200);

    await db
      .update(tables.organizationContracts)
      .set({ coveredIds: [world.home.schoolId] })
      .where(eq(tables.organizationContracts.organizationId, world.townId));

    const results = await world.as("townOffice", () => askSchool(listResults, {}));
    const seen = results.status === "ready" ? results.data.map(({ schoolId }) => schoolId) : [];

    expect(new Set(seen)).toStrictEqual(new Set([world.townId, world.home.schoolId]));
  });
});
