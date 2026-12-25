import { randomUUID } from "node:crypto";
import { foundRow, tables } from "@zoonk/db";
import { beforeEach, describe, expect, it } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { type SchoolsDb } from "../access/in-schools";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { type ClosedTerm } from "../marks/closed-term";
import { findPlace } from "../places/find-place";
import { ruleFor } from "../places/rule-for";
import { readSchoolSettings } from "../schools/school-settings";
import { readYear } from "../years/saved-year";
import { changeGrading, previewGrading } from "./grading";

type School = Awaited<ReturnType<typeof makeOneSchool>>;

const AVA = ["Ava", "Moss"] as const;
const BEN = ["Ben", "Ito"] as const;
const NOAH = ["Noah", "Reyes"] as const;

const NOTHING = { labels: 0, nowFail: 0, nowPass: 0, nowUnder: 0, underNoMore: 0 };

function readScale(school: School, grade: string) {
  return school.within(async (db) => {
    const { rules } = await readYear(db, school.yearId);
    return ruleFor({ grade, rules: rules.scales, stages: rules.stages });
  });
}

function readSettings(school: School) {
  return school.within(async (db) => {
    const { settings } = foundRow(
      await db.query.schools.findFirst({ where: { id: school.schoolId } }),
    );

    return readSchoolSettings(settings);
  });
}

async function addMark(
  db: SchoolsDb,
  {
    classId,
    enrollmentId,
    number,
    subjectId,
  }: Record<"classId" | "enrollmentId" | "subjectId", string> & { number: number },
) {
  const column = foundRow(
    await db
      .insert(tables.markColumns)
      .values({
        classId,
        classSubjectId: subjectId,
        key: enrollmentId,
        termKey: "1",
        title: "Fractions",
      })
      .returning(),
  );

  await db.insert(tables.marks).values({ classId, columnId: column.id, enrollmentId, number });
}

const toScale = (max: number) => ({
  scale: {
    better: "higher" as const,
    kind: "number" as const,
    max,
    min: 0,
    pass: max / 2,
    step: 1,
  },
});

describe("a rule changed in week ten", () => {
  let school: School;

  beforeEach(async () => {
    school = await makeOneSchool({
      classes: [
        { grade: "6", name: "6A", students: [AVA, BEN], subjects: ["math"] },
        { grade: "9", name: "9A", students: [NOAH], subjects: ["math"] },
      ],
      // A state with no file of its own, so its pass mark is where we start and not its law.
      place: "US-OR",
      timeZone: "America/Los_Angeles",
    });

    await school.within(async (db) => {
      const marks = [
        ["6A", AVA, 62],
        ["6A", BEN, 91],
        ["9A", NOAH, 62],
      ] as const;

      for (const [name, student, number] of marks) {
        // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
        await addMark(db, {
          classId: school.classId(name),
          enrollmentId: school.enrollmentId(student),
          number,
          subjectId: school.subjectId(name, "math"),
        });
      }

      const roll = foundRow(
        await db
          .insert(tables.attendanceRolls)
          .values({
            classId: school.classId("6A"),
            day: new Date("2026-09-01"),
            expected: [school.enrollmentId(AVA), school.enrollmentId(BEN)],
            takenAt: new Date("2026-09-01T14:00:00Z"),
          })
          .returning(),
      );

      await db
        .insert(tables.attendanceMarks)
        .values({
          classId: school.classId("6A"),
          code: "unexcused",
          enrollmentId: school.enrollmentId(AVA),
          meaning: "unexcused",
          rollId: roll.id,
        });
    });
  });

  it("says what a new pass mark does, asks, and changes that and nothing else", async () => {
    const scale = {
      bands: [
        { from: 90, label: "A" },
        { from: 70, label: "B" },
        { from: 0, label: "C" },
      ],
      better: "higher" as const,
      kind: "number" as const,
      max: 100,
      min: 0,
      pass: 70,
      step: 1,
    };

    const asked = { change: { scale }, grades: ["6"], yearId: school.yearId };
    const effects = { ...NOTHING, labels: 1, nowFail: 1 };

    await expect(askSchool(previewGrading, asked)).resolves.toStrictEqual({
      data: { effects, status: "ready" },
      status: "ready",
    });

    await expect(changeSchool(changeGrading, { ...asked, seen: null })).resolves.toStrictEqual({
      reason: "changedMeanwhile",
      status: "refused",
    });

    await expect(readScale(school, "6")).resolves.toMatchObject({ pass: 60 });

    await expect(changeSchool(changeGrading, { ...asked, seen: effects })).resolves.toStrictEqual({
      data: { effects },
      status: "ready",
    });

    await expect(readScale(school, "6")).resolves.toMatchObject({ pass: 70 });
    await expect(readScale(school, "7")).resolves.toMatchObject({ pass: 60 });
    await expect(readScale(school, "9")).resolves.toMatchObject({ pass: 60 });

    const { history, marks } = await school.within(async (db) => ({
      history: await db.query.schoolHistories.findMany({
        columns: { actorName: true, after: true, capability: true },
        where: { capability: "changeGrading" },
      }),
      marks: await db.query.marks.findMany({
        columns: { number: true },
        orderBy: { number: "asc" },
      }),
    }));

    expect(marks).toStrictEqual([{ number: 62 }, { number: 62 }, { number: 91 }]);

    expect(history).toMatchObject([
      { actorName: "Paula Nadar", after: { effects, grades: ["6"], when: "now" } },
    ]);
  });

  it("keeps the scale marks were given on, and starts another with the next year", async () => {
    const change = {
      scale: {
        better: "higher" as const,
        kind: "number" as const,
        max: 10,
        min: 0,
        pass: 6,
        step: 0.5,
      },
    };

    const asked = { change, grades: ["6"], yearId: school.yearId };

    await expect(askSchool(previewGrading, asked)).resolves.toStrictEqual({
      data: { marks: 2, status: "nextYear" },
      status: "ready",
    });

    await expect(changeSchool(changeGrading, { ...asked, seen: null })).resolves.toStrictEqual({
      reason: "hasMarks",
      status: "refused",
    });

    await changeSchool(changeGrading, { ...asked, seen: null, when: "nextYear" });

    await expect(readScale(school, "6")).resolves.toMatchObject({ max: 100 });

    const { place } = await readSettings(school);

    expect(place.scales).toContainEqual(expect.objectContaining({ for: ["6"], max: 10 }));
    expect(new Set(place.scales?.map(({ key }) => key)).size).toBe(place.scales?.length);
  });

  it("keeps the scale of a closed term whose student went to another grade since", async () => {
    const enrollmentId = school.enrollmentId(NOAH);

    await school.within((db) =>
      db
        .insert(tables.termResults)
        .values({
          calculated: {
            gradeKey: "8",
            parts: [
              {
                assignmentId: null,
                cell: { from: null, isAsked: false, isTyped: true, state: "given", value: 84 },
                columnId: randomUUID(),
                enrollmentId,
                kind: "byHand",
                line: null,
                title: "Fractions",
                weight: 1,
              },
            ],
            value: 84,
          } satisfies ClosedTerm,
          classId: school.classId("9A"),
          classSubjectId: school.subjectId("9A", "math"),
          closedAt: new Date(),
          enrollmentId,
          termKey: "1",
        })
        .returning()
        .then(foundRow),
    );

    await expect(
      askSchool(previewGrading, { change: toScale(10), grades: ["8"], yearId: school.yearId }),
    ).resolves.toMatchObject({ data: { marks: 1, status: "nextYear" } });
  });

  it("keeps what waits for next year when other grades change now", async () => {
    const { yearId } = school;
    const later = { change: toScale(10), grades: ["6"], yearId };
    const now = { change: toScale(20), grades: ["12"], yearId };
    await changeSchool(changeGrading, { ...later, seen: null, when: "nextYear" });

    await expect(changeSchool(changeGrading, { ...now, seen: NOTHING })).resolves.toMatchObject({
      status: "ready",
    });

    await expect(readScale(school, "12")).resolves.toMatchObject({ max: 20 });
    await expect(readScale(school, "6")).resolves.toMatchObject({ max: 100 });

    const { place } = await readSettings(school);
    const { scales, stages } = findPlace({ changes: place, code: "US-OR" });
    const nextOf = (grade: string) => ruleFor({ grade, rules: scales, stages });

    expect(["6", "9", "12"].map((grade) => nextOf(grade))).toMatchObject([
      { max: 10 },
      { max: 100 },
      { max: 20 },
    ]);
  });

  it("turns habits of work on beside numbers, and keeps their levels once somebody has one", async () => {
    const levels = [
      { key: "low", label: { en: "Needs improvement" }, value: 1 },
      { key: "high", label: { en: "Satisfactory" }, value: 2 },
    ];

    const ask = (habits: { levels: typeof levels } | null) => ({
      change: { habits },
      grades: ["6"],
      yearId: school.yearId,
    });

    // The marks out of 100 that are already there have nothing to do with it.
    await expect(askSchool(previewGrading, ask({ levels }))).resolves.toMatchObject({
      data: { effects: NOTHING, status: "ready" },
    });

    await changeSchool(changeGrading, { ...ask({ levels }), seen: null });

    await school.within(async (db) => {
      const classId = school.classId("6A");
      const classSubjectId = school.subjectId("6A", "math");

      const { id } = foundRow(
        await db
          .insert(tables.markColumns)
          .values({
            classId,
            classSubjectId,
            key: "habit:1:listens",
            termKey: "1",
            title: "Listens",
          })
          .returning(),
      );

      await db
        .insert(tables.marks)
        .values({ classId, columnId: id, enrollmentId: school.enrollmentId(AVA), level: "high" });
    });

    const renamed = levels.map((level) =>
      level.key === "high" ? { ...level, label: { en: "Does it well" } } : level,
    );

    await expect(askSchool(previewGrading, ask({ levels: renamed }))).resolves.toMatchObject({
      data: { effects: { ...NOTHING, labels: 1 }, status: "ready" },
    });

    const others = renamed.map((level, index) => ({ ...level, key: `other-${index}` }));

    for (const habits of [{ levels: others }, null]) {
      // oxlint-disable-next-line no-await-in-loop -- One school, asked twice.
      await expect(askSchool(previewGrading, ask(habits))).resolves.toMatchObject({
        data: { marks: 1, status: "nextYear" },
      });
    }

    // A pass mark still moves without them.
    await expect(
      askSchool(previewGrading, { change: toScale(10), grades: ["6"], yearId: school.yearId }),
    ).resolves.toMatchObject({ data: { marks: 2, status: "nextYear" } });
  });

  it("counts who falls under a new attendance line", async () => {
    const asked = {
      change: { attendance: { decides: true, share: 0.9 } },
      grades: ["6"],
      yearId: school.yearId,
    };

    await expect(askSchool(previewGrading, asked)).resolves.toMatchObject({
      data: { effects: { ...NOTHING, nowUnder: 1 } },
    });
  });

  it("leaves a line that's only watched as it was, and fails nobody for it", async () => {
    const early = await makeOneSchool({
      classes: [{ grade: "pequenas", name: "Girassol", students: [], subjects: [] }],
      place: "BR",
    });

    const { yearId } = early;

    const read = () =>
      early.within(async (db) => {
        const { rules } = await readYear(db, yearId);

        return ruleFor({
          grade: "pequenas",
          rules: rules.attendance.minimums,
          stages: rules.stages,
        });
      });

    const before = await read();

    expect(before).toMatchObject({ decides: false, share: 0.6 });

    const save = (attendance: { decides: boolean; share: number }) =>
      changeSchool(changeGrading, {
        change: { attendance },
        grades: ["pequenas"],
        seen: NOTHING,
        yearId,
      });

    await save({ decides: false, share: 0.6 });

    const { for: _before, ...rule } = before ?? {};

    await expect(read()).resolves.toMatchObject(rule);

    await save({ decides: true, share: 0.7 });

    await expect(read()).resolves.toMatchObject({ decides: true, share: 0.7 });
  });

  it("never goes under the law, and says which", async () => {
    const texan = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [], subjects: ["math"] }],
    });

    const asked = {
      change: { attendance: { decides: true, share: 0.8 } },
      grades: ["6"],
      yearId: texan.yearId,
    };

    await expect(askSchool(previewGrading, asked)).resolves.toMatchObject({
      data: { law: { at: "Tex. Educ. Code 25.092(a), (a-1)" }, least: 0.9, status: "invalid" },
    });

    await expect(changeSchool(changeGrading, { ...asked, seen: null })).resolves.toStrictEqual({
      reason: "underTheLaw",
      status: "refused",
    });
  });
});
