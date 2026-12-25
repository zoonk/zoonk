import { eq, foundRow, tables } from "@zoonk/db";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { type OneSchool, closeTerms, writeColumns, writeDays } from "../_test-utils/term-marks";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { type SchoolChanges } from "../places/place-schema";
import { VELDORA_RULES } from "../seed/invented-rules";
import { type SeededName } from "../seed/seeded-ids";
import { changeGrading } from "../settings/grading";
import { makeNextYear } from "../years/next-year";
import { closeSchoolYear } from "../years/open-and-close";
import { readYear } from "../years/saved-year";
import { decideYear, seeCouncil } from "./council";
import { closeClassYear, seePapers } from "./papers";
import { toReportCard } from "./report-card";

const PASSES = ["Pia", "Kowal"] as const;
const FAILS = ["Quentin", "Shaw"] as const;
const AWAY = ["Rosa", "Medina"] as const;
const MOVED = ["Silas", "Greer"] as const;
const EVERYONE = [PASSES, FAILS, AWAY, MOVED] as const satisfies readonly SeededName[];

const CLASS = "Blue";
const DAYS = 20;
const DAYS_AWAY = 8;
/** Each of these closes up to ten terms, one after another. */
const A_WHOLE_YEAR_MS = 120_000;

const TEXAN_SCALE = { better: "higher", kind: "number", max: 100, min: 0, step: 1 } as const;

/** Each student's marks by subject, a term after another. `null` is a term before they came. */
type Marks = Record<string, readonly (readonly (number | string | null)[])[]>;

async function ready<T>(answer: Promise<{ status: string } | { data: T; status: "ready" }>) {
  const result = await answer;

  if (!("data" in result)) {
    throw new Error(JSON.stringify(result));
  }

  return result.data;
}

/** A class at the end of its year, with every term closed. */
async function finishYear({
  grade,
  marks,
  place,
  recovery = {},
  rules,
  year,
}: {
  grade: string;
  marks: Marks;
  place: string;
  recovery?: Partial<Record<string, readonly (readonly [SeededName, number])[]>>;
  rules?: SchoolChanges;
  year: number;
}): Promise<OneSchool> {
  const subjects = Object.keys(marks);

  const school = await makeOneSchool({
    classes: [{ grade, name: CLASS, students: EVERYONE, subjects }],
    place,
    rules,
    year,
  });

  const { rules: opened } = await school.within((db) => readYear(db, school.yearId));
  const termKeys = opened.terms.map(({ key }) => key);
  vi.setSystemTime(new Date(`${opened.ends}T12:00:00Z`));

  // Whoever moved came on the first day of the last term but one, or of the last.
  const firstTerm = marks[subjects[0] ?? ""]?.[3]?.findIndex((mark) => mark !== null) ?? 0;

  await school.within((db) =>
    db
      .update(tables.enrollments)
      .set({ startsOn: new Date(opened.terms[firstTerm]?.starts ?? opened.starts) })
      .where(eq(tables.enrollments.id, school.enrollmentId(MOVED)))
      .returning()
      .then(foundRow),
  );

  await writeDays({
    className: CLASS,
    days: DAYS,
    missed: [[AWAY, DAYS_AWAY]],
    rules: opened,
    school,
    students: EVERYONE,
  });

  await writeColumns(school, [
    ...subjects.flatMap((subject) =>
      termKeys.map((termKey, index) => ({
        className: CLASS,
        marks: EVERYONE.flatMap((student, at) => {
          const mark = marks[subject]?.[at]?.[index] ?? null;
          return mark === null ? [] : [[student, mark] as const];
        }),
        subject,
        termKey,
      })),
    ),
    ...Object.entries(recovery).map(([subject, second = []]) => ({
      className: CLASS,
      isRecovery: true,
      marks: second,
      subject,
      termKey: termKeys.at(-1) ?? "",
    })),
  ]);

  for (const subject of subjects) {
    // oxlint-disable-next-line no-await-in-loop -- One subject after another.
    await closeTerms({ className: CLASS, school, subject, termKeys });
  }

  return school;
}

async function readCards(school: OneSchool) {
  const { facts } = await ready(askSchool(seePapers, { classId: school.classId(CLASS) }));

  return facts.students.map((student) => {
    const card = toReportCard({ facts, student, termKey: null });

    return {
      facts: Object.fromEntries(card.facts.map(({ label, value }) => [label, value])),
      rows: Object.fromEntries(card.rows.map(({ label, values }) => [label, values.join(" ")])),
      student: card.student,
    };
  });
}

/** Every line below was worked out by hand from the place's own rule, before the code ran. */
describe("a year's report card", { timeout: A_WHOLE_YEAR_MS }, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("Brazil: the terms' average, recovery, the council's word and 75% of attendance", async () => {
    const school = await finishYear({
      grade: "6",
      marks: {
        math: [
          [7.5, 8, 8.5, 8],
          [4, 5, 5, 6],
          [9, 9, 9, 9],
          [null, null, 6, 7],
        ],
        portuguese: [
          [6, 6, 6, 6],
          [7, 7, 7, 7],
          [9, 9, 9, 9],
          [null, null, 8, 7],
        ],
      },
      place: "BR",
      // LDB, art. 24, V, e: 5.0 with 5.5 in the second exam keeps the better, and 5.5 is still under 6.
      recovery: { math: [[FAILS, 5.5]] },
      year: 2026,
    });

    const classId = school.classId(CLASS);

    await expect(changeSchool(closeClassYear, { classId })).resolves.toStrictEqual({
      reason: "toDecide",
      status: "refused",
    });

    const council = await ready(askSchool(seeCouncil, { classId }));

    // Under 75% of attendance the law decides alone (LDB, art. 24, VI), so only one is left to people.
    expect(council?.students.map(({ name }) => name.full)).toStrictEqual(["Quentin Shaw"]);

    await ready(
      changeSchool(decideYear, {
        classId,
        decision: "passed",
        enrollmentId: school.enrollmentId(FAILS),
        present: ["Paula Nadar"],
        why: "Went from 4 to 6",
      }),
    );

    await ready(changeSchool(closeClassYear, { classId }));

    await expect(readCards(school)).resolves.toStrictEqual([
      {
        facts: {
          Faltas: "0",
          Frequência: "100%",
          "Média para passar": "6,0",
          Resultado: "Aprovado",
        },
        rows: { "Língua Portuguesa": "6,0 6,0 6,0 6,0 6,0", Matemática: "7,5 8,0 8,5 8,0 8,0" },
        student: "Pia Kowal",
      },
      {
        facts: {
          Faltas: "0",
          Frequência: "100%",
          "Média para passar": "6,0",
          Resultado: "Aprovado pelo conselho",
        },
        rows: { "Língua Portuguesa": "7,0 7,0 7,0 7,0 7,0", Matemática: "4,0 5,0 5,0 6,0 5,5" },
        student: "Quentin Shaw",
      },
      {
        facts: {
          Faltas: "8",
          Frequência: "60%",
          "Média para passar": "6,0",
          Resultado: "Reprovado",
        },
        rows: { "Língua Portuguesa": "9,0 9,0 9,0 9,0 9,0", Matemática: "9,0 9,0 9,0 9,0 9,0" },
        student: "Rosa Medina",
      },
      {
        facts: {
          Faltas: "0",
          Frequência: "100%",
          "Média para passar": "6,0",
          Resultado: "Aprovado",
        },
        rows: { "Língua Portuguesa": "– – 8,0 7,0 7,5", Matemática: "– – 6,0 7,0 6,5" },
        student: "Silas Greer",
      },
    ]);
  });

  it("Texas: 70 in each subject, a letter beside the number, and no credit under 75% of the days", async () => {
    const school = await finishYear({
      grade: "6",
      marks: {
        english: [
          [75, 71],
          [80, 80],
          [95, 95],
          [null, 90],
        ],
        math: [
          [80, 90],
          [60, 70],
          [95, 95],
          [null, 88],
        ],
      },
      place: "US-TX",
      year: 2026,
    });

    await ready(changeSchool(closeClassYear, { classId: school.classId(CLASS) }));
    const cards = await readCards(school);

    expect(cards).toStrictEqual([
      {
        facts: { Result: "Passed" },
        rows: { "English language arts": "90 A", Mathematics: "88 B" },
        student: "Silas Greer",
      },
      {
        facts: { Result: "Passed" },
        rows: { "English language arts": "73 C", Mathematics: "85 B" },
        student: "Pia Kowal",
      },
      {
        // 12 of 20 days: under the 75% that even a plan needs. Texas prints no attendance, but this decided it.
        facts: { Attendance: "60%", Result: "Stays in the grade" },
        rows: { "English language arts": "95 A", Mathematics: "95 A" },
        student: "Rosa Medina",
      },
      {
        // 65 in mathematics, under 70.
        facts: { Attendance: "100%", Result: "Stays in the grade" },
        rows: { "English language arts": "80 B", Mathematics: "65 F" },
        student: "Quentin Shaw",
      },
    ]);

    // The year closes, and the next one asks for 80. What was printed stays as it was.
    const { yearId } = school;
    await ready(changeSchool(closeSchoolYear, { yearId }));

    await ready(
      changeSchool(makeNextYear, {
        groups: [{ classId: school.classId(CLASS), gradeKey: "6", to: "new" }],
        yearId,
      }),
    );

    const next = await school.within((db) =>
      db.query.schoolYears.findFirst({ where: { state: "draft" } }),
    );

    await ready(
      changeSchool(changeGrading, {
        change: { scale: { ...TEXAN_SCALE, pass: 80 } },
        grades: ["6"],
        seen: null,
        yearId: next?.id ?? "",
      }),
    );

    await expect(readCards(school)).resolves.toStrictEqual(cards);

    await expect(
      changeSchool(closeClassYear, { classId: school.classId(CLASS) }),
    ).resolves.toStrictEqual({ reason: "yearClosed", status: "refused" });
  });

  it("England: words and attendance once a year, and everyone goes on", async () => {
    const school = await finishYear({
      grade: "5",
      marks: {
        english: [
          ["expected", "expected", "greater"],
          ["towards", "towards", "towards"],
          ["greater", "greater", "greater"],
          [null, "expected", "expected"],
        ],
        math: [
          ["greater", "greater", "greater"],
          ["towards", "expected", "expected"],
          ["expected", "expected", "expected"],
          [null, "towards", "expected"],
        ],
      },
      place: "GB-ENG",
      year: 2026,
    });

    await ready(changeSchool(closeClassYear, { classId: school.classId(CLASS) }));

    await expect(readCards(school)).resolves.toStrictEqual([
      {
        facts: { Attendance: "100%", "Sessions missed": "0" },
        rows: { English: "As expected", Mathematics: "As expected" },
        student: "Silas Greer",
      },
      {
        facts: { Attendance: "100%", "Sessions missed": "0" },
        rows: { English: "As expected", Mathematics: "Above what’s expected" },
        student: "Pia Kowal",
      },
      {
        facts: { Attendance: "60%", "Sessions missed": "8" },
        rows: { English: "Above what’s expected", Mathematics: "As expected" },
        student: "Rosa Medina",
      },
      {
        facts: { Attendance: "100%", "Sessions missed": "0" },
        rows: { English: "Working towards what’s expected", Mathematics: "As expected" },
        student: "Quentin Shaw",
      },
    ]);
  });

  it("a country with five terms where 1 is best: one failed subject goes along, two don't", async () => {
    const school = await finishYear({
      grade: "4",
      marks: {
        sea: [
          [2, 2, 2, 2, 2],
          [4, 4, 4, 4, 4],
          [1, 1, 1, 1, 1],
          [null, null, null, 1, 2],
        ],
        sky: [
          [3, 3, 4, 4, 4],
          [5, 5, 5, 5, 5],
          [1, 1, 1, 1, 1],
          [null, null, null, 3, 3],
        ],
      },
      place: "ZZ",
      recovery: {
        sea: [[FAILS, 4]],
        sky: [
          [PASSES, 3.5],
          [FAILS, 5],
        ],
      },
      rules: VELDORA_RULES,
      year: 2027,
    });

    const classId = school.classId(CLASS);

    await ready(
      changeSchool(decideYear, {
        classId,
        decision: "failed",
        enrollmentId: school.enrollmentId(FAILS),
        present: ["Paula Nadar"],
        why: "Two subjects below the line, twice",
      }),
    );

    await ready(changeSchool(closeClassYear, { classId }));

    await expect(readCards(school)).resolves.toStrictEqual([
      {
        // 3.6 goes to the closest half, 3.5, and a second 3.5 leaves it there: one subject goes along.
        facts: { Attendance: "100%", Result: "Passed" },
        rows: { Sea: "2.0 2.0 2.0 2.0 2.0 2.0", Sky: "3.0 3.0 4.0 4.0 4.0 3.5" },
        student: "Pia Kowal",
      },
      {
        facts: { Attendance: "100%", Result: "Stays in the grade" },
        rows: { Sea: "4.0 4.0 4.0 4.0 4.0 4.0", Sky: "5.0 5.0 5.0 5.0 5.0 5.0" },
        student: "Quentin Shaw",
      },
      {
        // The best marks there are, and under the 70% where a plan could still help.
        facts: { Attendance: "60%", Result: "Stays in the grade" },
        rows: { Sea: "1.0 1.0 1.0 1.0 1.0 1.0", Sky: "1.0 1.0 1.0 1.0 1.0 1.0" },
        student: "Rosa Medina",
      },
      {
        facts: { Attendance: "100%", Result: "Passed" },
        rows: { Sea: "– – – 1.0 2.0 1.5", Sky: "– – – 3.0 3.0 3.0" },
        student: "Silas Greer",
      },
    ]);
  });
});
