import { type Filter, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { type z } from "zod";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { type AiSettings, changeAiSettings, seeAiSettings } from "./ai-settings";
import {
  AI_CONSENT,
  type StudentTool,
  type TeacherTool,
  mayTeacherUseAi,
  mayUseAi,
} from "./may-use-ai";

let world: SchoolWorld;

const read = async () => {
  const answer = await world.as("principal", () =>
    askSchool(seeAiSettings, { schoolId: world.home.schoolId }),
  );

  return answer.status === "ready" ? answer.data : null;
};

const change = (sent: z.input<typeof changeAiSettings.input>["change"]) =>
  world.as("principal", () =>
    changeSchool(changeAiSettings, { change: sent, schoolId: world.home.schoolId }),
  );

const gradeOf = (settings: AiSettings | null, key: string) =>
  settings?.stages.flatMap(({ grades }) => grades).find((grade) => grade.key === key);

const mayRead = (tool: TeacherTool) =>
  workInSchool(world.home.schoolId, ({ db: client, school }) =>
    mayTeacherUseAi({ db: client, enrollmentId: world.home.enrollmentId, school, tool }),
  );

const mayStudentUse = (tool: StudentTool) =>
  workInSchool(world.home.schoolId, ({ db: client, school }) =>
    mayUseAi({ db: client, enrollmentId: world.home.enrollmentId, now: new Date(), school, tool }),
  );

const setGrade = (gradeKey: string) =>
  workInSchool(world.home.schoolId, ({ db: client }) =>
    client
      .update(tables.enrollments)
      .set({ gradeKey })
      .where(eq(tables.enrollments.id, world.home.enrollmentId))
      .returning()
      .then(foundRow),
  );

/** A photo of their page and reading aloud, which are the child's, and a first read, which is the teacher's. */
const listOpen = () =>
  Promise.all([mayStudentUse("handwriting"), mayStudentUse("readAloud"), mayRead("writing")]);

describe("a school's own say on AI", () => {
  beforeAll(async () => {
    world = await makeSchoolWorld();
  });

  beforeEach(forbidAi);

  it("starts with students heard, and off for what writes to one or reads their work", async () => {
    const settings = await read();
    const grades = settings?.stages.flatMap((stage) => stage.grades) ?? [];

    expect(grades.length).toBeGreaterThan(5);
    expect(new Set(grades.map(({ help }) => help))).toStrictEqual(new Set(["off"]));

    expect(settings?.tools).toStrictEqual({
      comments: false,
      handwriting: false,
      messages: true,
      plansAndTests: true,
      questions: true,
      readAloud: true,
      writing: false,
    });
  });

  it("changes some grades and leaves the rest, one tool and leaves the others", async () => {
    await change({ grades: ["6", "7"], help: "with-teacher" });
    await change({ isOn: true, tool: "writing" });

    const settings = await read();

    expect(gradeOf(settings, "6")?.help).toBe("with-teacher");
    expect(gradeOf(settings, "5")?.help).toBe("off");
    expect(settings?.tools).toMatchObject({ comments: false, writing: true });
    await expect(mayRead("writing")).resolves.toBe(true);
    await expect(mayRead("comments")).resolves.toBe(false);
  });

  it("never lets a teacher's tool read a child whose family said no", async () => {
    await change({ isOn: true, tool: "writing" });

    const { personId } = world.home;

    await workInSchool(world.home.schoolId, ({ db: client }) =>
      client
        .insert(tables.schoolConsents)
        .values({
          answer: false,
          answeredAt: new Date(),
          answeredBy: "Maya Moss",
          personId,
          proof: {},
          purpose: AI_CONSENT,
        })
        .returning()
        .then(foundRow),
    );

    await expect(mayRead("writing")).resolves.toBe(false);

    await workInSchool(world.home.schoolId, ({ db: client }) =>
      client.delete(tables.schoolConsents).where(eq(tables.schoolConsents.personId, personId)),
    );
  });

  it("lets a child have a page read only where they may use AI, be heard in every grade, and a teacher their tools", async () => {
    for (const tool of ["handwriting", "readAloud", "writing"] as const) {
      // oxlint-disable-next-line no-await-in-loop -- One change after another.
      await change({ isOn: true, tool });
    }

    await change({ grades: ["6"], help: "on" });
    await setGrade("6");

    await expect(listOpen()).resolves.toStrictEqual([true, true, true]);

    // Nobody has the class open.
    await change({ grades: ["6"], help: "with-teacher" });

    await expect(listOpen()).resolves.toStrictEqual([false, true, true]);

    const { classSubjectId, schoolId } = world.home;
    const openUntil = new Date(Date.now() + MS_PER_HOUR);

    await workInSchool(schoolId, ({ db: client }) =>
      client
        .insert(tables.classSessions)
        .values({ classSubjectId, day: new Date(), openUntil })
        .returning()
        .then(foundRow),
    );

    await expect(listOpen()).resolves.toStrictEqual([true, true, true]);

    // A teacher being there opens nothing in a grade that's off.
    await setGrade("5");

    await expect(listOpen()).resolves.toStrictEqual([false, true, true]);

    // Turned on where it was allowed, and the country allows none.
    await change({ grades: ["5"], help: "on" });

    await expect(listOpen()).resolves.toStrictEqual([true, true, true]);

    const where = { id: world.home.schoolId } satisfies Filter<"schools">;
    await db.update(tables.schools).set({ place: "BR" }).where(matching.schools(where));

    // There a teacher leads it, and one has the class open.
    await expect(listOpen()).resolves.toStrictEqual([false, true, true]);

    await workInSchool(schoolId, ({ db: client }) =>
      client.delete(tables.classSessions).where(eq(tables.classSessions.openUntil, openUntil)),
    );

    await expect(listOpen()).resolves.toStrictEqual([false, false, true]);

    await db.update(tables.schools).set({ place: "US-TX" }).where(matching.schools(where));
    await change({ isOn: false, tool: "readAloud" });

    await expect(listOpen()).resolves.toStrictEqual([true, false, true]);

    await setGrade("6");
  });

  it("goes no further than the country, whoever asks", async () => {
    await db
      .update(tables.schools)
      .set({ place: "BR" })
      .where(eq(tables.schools.id, world.home.schoolId));

    expect(gradeOf(await read(), "5")).toMatchObject({ help: "off", most: "off" });
    expect(gradeOf(await read(), "6")).toMatchObject({ most: "with-teacher" });

    await expect(change({ grades: ["5"], help: "with-teacher" })).resolves.toStrictEqual({
      reason: "pastTheLaw",
      status: "refused",
    });

    await expect(change({ grades: ["6"], help: "on" })).resolves.toStrictEqual({
      reason: "pastTheLaw",
      status: "refused",
    });

    await expect(read()).resolves.toMatchObject({ law: expect.stringContaining("http") });
  });
});
