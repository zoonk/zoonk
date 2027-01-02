import { randomUUID } from "node:crypto";
import { eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { signInToSchool } from "../_test-utils/sign-in";
import { ready } from "../_test-utils/test-school";
import { withinSchool } from "../_test-utils/within-school";
import { askSchool } from "../access/run-school-capability";
import { writeSchool } from "../seed/write-school";
import { seeTownUse, seeTownUseSquare, seeUse, seeUseSquare } from "./see-use";

const NOW = new Date("2026-10-14T15:00:00Z");
const MATH = { gradeKey: "6", subjectKey: "math" };

/** Only a school with classes is in a year. */
const CLASSES = [
  { grade: "6", name: "6A", students: [["Ana", "Cole"]], subjects: ["math"] },
] as const;

const shared = { confirmed: true, place: "US-TX", timeZone: "America/Chicago", year: 2026 };

/** By month: how many did something, of how many, and how many pieces in all. */
const writeUse = (
  schoolId: string,
  rows: readonly { done: number; enrolled: number; month: string; students: number }[],
  gradeKey = MATH.gradeKey,
) =>
  withinSchool(schoolId, async (client) => {
    await client
      .insert(tables.resultTallies)
      .values(
        rows.map(({ month, ...row }) => ({
          ...MATH,
          about: "use" as const,
          gradeKey,
          month: new Date(month),
          ...row,
        })),
      );
  });

describe("how much students do, in Results", () => {
  const key = randomUUID();
  let townId: string;
  let ids: string[];
  let office: Awaited<ReturnType<typeof userFixture>>;
  let principal: Awaited<ReturnType<typeof userFixture>>;

  beforeEach(async () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    office = await userFixture({ name: "Tess Moreau" });
    principal = await userFixture({ name: "Paula Nadar" });
    const own = `${key}-${randomUUID()}`;

    townId = await writeSchool({
      ...shared,
      classes: [],
      key: own,
      kind: "network",
      name: "Alder County",
      staff: [
        {
          email: office.email,
          name: ["Tess", "Moreau"],
          place: { network: true },
          role: "townOffice",
        },
      ],
    });

    ids = await Promise.all(
      ["Aspen", "Birch", "Cedar"].map((name, index) =>
        writeSchool({
          ...shared,
          classes: CLASSES,
          key: `${own}-${name}`,
          name,
          parentKey: own,
          staff:
            index === 2
              ? [{ email: principal.email, name: ["Paula", "Nadar"], role: "principal" }]
              : [],
        }),
      ),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("opens on the last month with any work, and counts a school that did none of it", async () => {
    const [aspen = "", birch = "", cedar = ""] = ids;

    await writeUse(aspen, [
      { done: 90, enrolled: 30, month: "2026-09-01", students: 30 },
      { done: 0, enrolled: 30, month: "2026-10-01", students: 0 },
    ]);

    await writeUse(birch, [{ done: 0, enrolled: 20, month: "2026-09-01", students: 0 }]);
    await writeUse(cedar, [{ done: 10, enrolled: 50, month: "2026-09-01", students: 10 }]);

    await signInToSchool(office);

    await expect(
      ready(askSchool(seeTownUse, { month: null, schoolId: townId })),
    ).resolves.toMatchObject({
      cells: [{ ...MATH, each: 1, share: 0.4 }],
      month: "2026-09-01",
      months: ["2026-09-01"],
    });

    await signInToSchool(principal);

    await expect(ready(askSchool(seeUse, { month: null, schoolId: cedar }))).resolves.toMatchObject(
      { cells: [{ ...MATH, each: 0.2, share: 0.2 }] },
    );
  });

  it("never shows a handful of students, nor a school whose number would give them away", async () => {
    const [aspen = "", birch = "", cedar = ""] = ids;
    const month = "2026-10-01";
    await writeUse(aspen, [{ done: 2, enrolled: 3, month, students: 1 }]);
    await writeUse(birch, [{ done: 9, enrolled: 9, month, students: 9 }]);
    await writeUse(cedar, [{ done: 20, enrolled: 20, month, students: 10 }]);

    await signInToSchool(office);

    await expect(
      ready(askSchool(seeTownUseSquare, { ...MATH, month, schoolId: townId })),
    ).resolves.toMatchObject({
      parts: [
        { each: null, name: "Aspen", share: null },
        { each: null, name: "Birch", share: null },
        { each: 1, name: "Cedar", share: 0.5 },
      ],
      students: 32,
    });
  });

  it("opens a grade that did nothing in a month on that month, and not on its last good one", async () => {
    const [aspen = "", birch = ""] = ids;

    await writeUse(aspen, [
      { done: 10, enrolled: 10, month: "2026-09-01", students: 10 },
      { done: 0, enrolled: 10, month: "2026-10-01", students: 0 },
    ]);

    await writeUse(birch, [{ done: 5, enrolled: 10, month: "2026-10-01", students: 5 }], "7");
    await signInToSchool(office);

    await expect(
      ready(askSchool(seeTownUseSquare, { ...MATH, month: "2026-10-01", schoolId: townId })),
    ).resolves.toMatchObject({ month: "2026-10-01", share: 0, students: 10 });
  });

  it("counts somebody who changed class once in the grade, and in both classes", async () => {
    const names = Array.from({ length: 10 }, (_, index) => [`Student ${index}`, "Reis"] as const);
    const [moved = names[0]!] = names;

    const school = await makeOneSchool({
      classes: [
        { grade: "6", name: "6A", students: names.slice(0, 5), subjects: ["math"] },
        { grade: "6", name: "6B", students: names.slice(5), subjects: ["math"] },
      ],
    });

    await school.within(async (db) => {
      const own = { classId: school.classId("6A"), personId: school.personId(moved) };
      const enrollmentId = school.enrollmentId(moved);

      const { id: assignmentId } = foundRow(
        await db
          .insert(tables.assignments)
          .values({
            classId: own.classId,
            classSubjectId: school.subjectId("6A", "math"),
            kind: "practice",
          })
          .returning(),
      );

      await db
        .insert(tables.works)
        .values({
          ...own,
          assignmentId,
          enrollmentId,
          finishedAt: new Date("2026-10-06T15:00:00Z"),
          state: "finished",
        });

      await db
        .update(tables.enrollments)
        .set({ endsOn: new Date("2026-10-08") })
        .where(eq(tables.enrollments.id, enrollmentId));

      await db
        .insert(tables.enrollments)
        .values({
          classId: school.classId("6B"),
          gradeKey: "6",
          personId: own.personId,
          startsOn: new Date("2026-10-09"),
        });
    });

    await expect(
      ready(askSchool(seeUseSquare, { ...MATH, month: "2026-10-01", schoolId: school.schoolId })),
    ).resolves.toMatchObject({
      parts: [
        { name: "6A", share: 0.2 },
        { name: "6B", share: 0 },
      ],
      share: 0.1,
      students: 10,
    });
  });
});
