import { randomUUID } from "node:crypto";
import { foundRow, tables } from "@zoonk/db";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { parseIsoDay } from "@zoonk/utils/calendar-day";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addPerson } from "../_test-utils/add-person";
import { BO, makeTestSchool, ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { seeNewcomer } from "../day/newcomer";
import { listMyWork } from "../student/list-my-work";
import { draftFirstTest } from "./first-test-for";
import { giveTest } from "./give-test";
import { seeTest } from "./see-test";

describe("a new student's first test", () => {
  beforeEach(() => {
    forbidAi();
    vi.useFakeTimers({ now: new Date("2026-09-15T15:00:00.000Z"), toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is the class's, for them alone, ready before they come and made once", async () => {
    const school = await makeTestSchool();
    const classId = school.classId("6A");
    const classSubjectId = school.subjectId("6A", "math");
    const enrollmentId = randomUUID();

    await school.within(async (db) => {
      const { id: personId } = await addPerson(db, {
        familyName: "Reyes",
        givenName: "Nina",
        searchName: "nina reyes",
      });

      await db
        .insert(tables.enrollments)
        .values({
          classId,
          gradeKey: "6",
          id: enrollmentId,
          kind: "main",
          personId,
          startsOn: parseIsoDay("2026-09-17"),
        })
        .returning()
        .then(foundRow);
    });

    const readOwn = async () =>
      (await ready(askSchool(seeNewcomer, { enrollmentId }))).firstTests.map(({ own }) => own);

    // A class that never took one has none to give.
    await expect(readOwn()).resolves.toStrictEqual([]);

    const classTest = await school.give([], true);

    await expect(readOwn()).resolves.toStrictEqual([null]);

    const asked = { classSubjectId, enrollmentId, title: "What Ana already knows" };
    const { assignmentId } = await ready(changeSchool(draftFirstTest, asked));

    await expect(ready(changeSchool(draftFirstTest, asked))).resolves.toStrictEqual({
      assignmentId,
    });

    await expect(readOwn()).resolves.toStrictEqual([{ assignmentId, isDone: false }]);

    const draft = await ready(askSchool(seeTest, { assignmentId }));

    // Its day is never before they come.
    expect(draft).toMatchObject({
      firstDay: "2026-09-17",
      isFirst: true,
      nextDay: "2026-09-17",
      offersCards: false,
      title: "What Ana already knows",
    });

    expect(draft.questions).toHaveLength(3);
    expect(draft.students).toMatchObject([{ enrollmentId }]);

    await ready(changeSchool(giveTest, { assignmentId, when: null }));
    const { sheets, students } = await school.paperOf(assignmentId);

    expect(students.map((one) => one.enrollmentId)).toStrictEqual([enrollmentId]);

    expect(sheets.map((one) => one.enrollmentId)).toStrictEqual([enrollmentId]);

    // Nobody else in the class hears of it.
    const { work } = await school.asStudent(BO, () => ready(askSchool(listMyWork, {})));

    expect(work.map(({ id }) => id)).toStrictEqual([classTest]);
  });
});
