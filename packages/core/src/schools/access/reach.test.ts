import { randomUUID } from "node:crypto";
import { type Filter, db, foundRow, sql, tables } from "@zoonk/db";
import { beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { addAnswers } from "../_test-utils/add-answers";
import { type Persona, type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { defineSchoolList, defineSchoolRead } from "./define-school-capability";
import { inSchools } from "./in-schools";
import { askSchool } from "./run-school-capability";
import { workInSchool } from "./work-in-school";

const EVERYONE = ["family", "staff", "student"] as const;
const titles = z.array(z.object({ title: z.string().nullable() }));

/** What this test gives, beside the lesson every class of the world already has. */
const PRACTICE = { kind: "practice" } satisfies Filter<"assignments">;

const listGiven = defineSchoolList({
  area: "work",
  audiences: EVERYONE,
  from: () => "everySchool",
  input: z.strictObject({}),
  name: "listGiven",
  output: titles,
  run: ({ reach }) => reach.assignments.findMany({ where: PRACTICE }),
});

const listWorks = defineSchoolList({
  area: "work",
  audiences: EVERYONE,
  from: () => "everySchool",
  input: z.strictObject({}),
  name: "listWorks",
  output: titles,
  run: async ({ reach }) => {
    const works = await reach.works.findMany({
      where: { assignment: PRACTICE },
      with: { assignment: true },
    });

    return works.map(({ assignment }) => ({ title: assignment.title }));
  },
});

const seeGiven = defineSchoolRead({
  area: "work",
  audiences: EVERYONE,
  input: z.strictObject({ assignmentId: z.string() }),
  name: "seeGiven",
  output: z.object({ title: z.string().nullable() }),
  run: ({ db: client }, { assignmentId }) =>
    client.query.assignments.findFirst({ where: { id: assignmentId } }).then(foundRow),
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

describe("what someone reaches", () => {
  let world: SchoolWorld;
  let given: Record<string, string>;

  beforeAll(async () => {
    world = await makeSchoolWorld();
    const { classId, classSubjectId, enrollmentId, personId, schoolId } = world.home;

    const made = await workInSchool(schoolId, async ({ db: client }) => {
      const science = foundRow(
        await client.query.classSubjects.findFirst({ where: { classId, subjectKey: "science" } }),
      );

      const ben = foundRow(
        await client.query.enrollments.findFirst({
          where: { classId, person: { givenName: "Ben" } },
        }),
      );

      await client.insert(tables.assignments).values([
        { classId, classSubjectId, kind: "practice", title: "math for all" },
        { classId, classSubjectId: science.id, kind: "practice", title: "science for all" },
        {
          classId,
          classSubjectId,
          enrollmentIds: [ben.id],
          kind: "practice",
          title: "math for Ben",
        },
      ]);

      const assignments = await client.query.assignments.findMany({ where: PRACTICE });

      await client
        .insert(tables.works)
        .values(
          assignments.map(({ id, title }) => ({
            assignmentId: id,
            classId,
            enrollmentId: title === "math for Ben" ? ben.id : enrollmentId,
            personId: title === "math for Ben" ? ben.personId : personId,
          })),
        );

      return assignments;
    });

    given = Object.fromEntries((made ?? []).map(({ id, title }) => [title ?? "", id]));
  });

  it.each<[Persona, string[], string[]]>([
    ["mathTeacher", ["math for Ben", "math for all"], ["math for Ben", "math for all"]],
    // The whole class is theirs, but for the subject that names its own teacher.
    ["homeroom", ["science for all"], ["science for all"]],
    // What was given to somebody else is that student's business.
    ["student", ["math for all", "science for all"], ["math for all", "science for all"]],
    ["mother", ["math for all", "science for all"], ["math for all", "science for all"]],
    ["father", [], []],
    ["finance", [], []],
  ])("given work and works for the %s", async (persona, assignments, works) => {
    await world.signIn(persona);

    const [listed, done] = [await askSchool(listGiven, {}), await askSchool(listWorks, {})].map(
      (answer) => (answer.status === "ready" ? answer.data.map(({ title }) => title) : []),
    );

    expect(listed?.toSorted()).toStrictEqual(assignments);
    expect(done?.toSorted()).toStrictEqual(works);

    const opened = await Promise.all(
      Object.entries(given).map(async ([title, assignmentId]) => {
        const { status } = await askSchool(seeGiven, { assignmentId });
        return status === "ready" ? [title] : [];
      }),
    );

    // One by one they get what the list shows, and no more.
    expect(opened.flat().toSorted()).toStrictEqual(assignments);
  });

  it("follows a skill merged into another, in every school", async () => {
    const { home, stranger } = world;
    const [duplicate, survivor] = [randomUUID(), randomUUID()];

    for (const one of [home, stranger]) {
      // oxlint-disable-next-line no-await-in-loop -- Each is a school's own transaction.
      await workInSchool(one.schoolId, ({ db: client }) =>
        addAnswers(client, { ...one, answers: "R", skillId: duplicate }),
      );
    }

    await db.execute(sql`SELECT move_school_skill(${duplicate}::uuid, ${survivor}::uuid)`);

    const moved = await inSchools({ read: [home.schoolId, stranger.schoolId] }, (client) =>
      client.query.workAnswers.findMany({
        columns: { personId: true, skillId: true },
        where: { skillId: { in: [duplicate, survivor] } },
      }),
    );

    expect(new Set(moved.map(({ personId }) => personId))).toStrictEqual(
      new Set([home.personId, stranger.personId]),
    );

    expect(moved.every(({ skillId }) => skillId === survivor)).toBe(true);
  });
});
