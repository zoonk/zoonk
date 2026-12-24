import { beforeEach, describe, expect, it } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { type SchoolsDb } from "../access/in-schools";
import { askSchool, changeSchool } from "../access/run-school-capability";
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
    const { settings } = await db.school.findUniqueOrThrow({ where: { id: school.schoolId } });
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
  const column = await db.markColumn.create({
    data: {
      classId,
      classSubjectId: subjectId,
      key: enrollmentId,
      termKey: "1",
      title: "Fractions",
    },
  });

  await db.mark.create({ data: { classId, columnId: column.id, enrollmentId, number } });
}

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

      const roll = await db.attendanceRoll.create({
        data: {
          classId: school.classId("6A"),
          day: new Date("2026-09-01"),
          expected: [school.enrollmentId(AVA), school.enrollmentId(BEN)],
          takenAt: new Date("2026-09-01T14:00:00Z"),
        },
      });

      await db.attendanceMark.create({
        data: {
          classId: school.classId("6A"),
          code: "unexcused",
          enrollmentId: school.enrollmentId(AVA),
          meaning: "unexcused",
          rollId: roll.id,
        },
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
      history: await db.schoolHistory.findMany({
        select: { actorName: true, after: true, capability: true },
        where: { capability: "changeGrading" },
      }),
      marks: await db.mark.findMany({ orderBy: { number: "asc" }, select: { number: true } }),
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

  it("counts who falls under a new attendance line", async () => {
    const asked = { change: { attendance: 0.9 }, grades: ["6"], yearId: school.yearId };

    await expect(askSchool(previewGrading, asked)).resolves.toMatchObject({
      data: { effects: { ...NOTHING, nowUnder: 1 } },
    });
  });

  it("never goes under the law, and says which", async () => {
    const texan = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [], subjects: ["math"] }],
    });

    const asked = { change: { attendance: 0.8 }, grades: ["6"], yearId: texan.yearId };

    await expect(askSchool(previewGrading, asked)).resolves.toMatchObject({
      data: { law: { at: "Tex. Educ. Code 25.092(a), (a-1)" }, least: 0.9, status: "invalid" },
    });

    await expect(changeSchool(changeGrading, { ...asked, seen: null })).resolves.toStrictEqual({
      reason: "underTheLaw",
      status: "refused",
    });
  });
});
