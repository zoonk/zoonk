import "server-only";
import { tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { workInSchool } from "../access/work-in-school";
import { type ClosedTerm } from "../marks/closed-term";
import { roundToStep } from "../places/round-to-step";
import { ruleFor } from "../places/rule-for";
import { readYear } from "../years/saved-year";
import { seededClassId, seededEnrollmentId, seededId, seededSubjectId } from "./seeded-ids";
import { type SeededSchool } from "./write-school";

/** By a student's full name, then by subject. */
type ByStudent<Value> = Partial<Record<string, Partial<Record<string, Value>>>>;

export type SeededClassYear = {
  className: string;
  comments?: ByStudent<string>;
  /** Each term's, for the students whose year is worth looking at. The rest get ordinary ones. */
  marks?: ByStudent<number[]>;
  recovery?: ByStudent<number>;
  school: SeededSchool;
};

const LOWEST = 6.2;
const SPREAD = 3.4;
const TURNS = 7;
const STEP = 0.1;
const BEST = 10;

/** Between 6.2 and 9.6 of 10, the same each time it's written. */
function toOrdinaryMark(
  turn: number,
  { better, max, min }: { better: "higher" | "lower"; max: number; min: number },
): number {
  const share = (LOWEST + (((turn * TURNS) % (TURNS * 2 + 1)) / (TURNS * 2 + 1)) * SPREAD) / BEST;
  const from = better === "higher" ? share : 1 - share;
  return roundToStep({ rounding: "nearest", step: STEP, value: min + from * (max - min) });
}

/** A year of one class so far, with every term that's over closed and all but the last of them shared. */
export async function seedClassYear({
  className,
  comments = {},
  marks = {},
  recovery = {},
  school: { classes, key },
}: SeededClassYear): Promise<void> {
  const classId = seededClassId(key, className);

  const {
    grade = "",
    students = [],
    subjects = [],
  } = classes.find(({ name }) => name === className) ?? {};

  await workInSchool(seededId(key, "school"), async ({ db }) => {
    const { rules } = await readYear(db, seededId(key, "year"));
    const today = toIsoDay(new Date());
    const terms = rules.terms.filter(({ ends }) => ends < today);
    const scale = ruleFor({ grade, rules: rules.scales, stages: rules.stages });

    if (scale?.kind !== "number" || terms.length === 0) {
      return;
    }

    const columns = subjects.flatMap((subject) => {
      const base = {
        classId,
        classSubjectId: seededSubjectId(key, { name: className, subject }),
        subject,
      };

      return [
        ...terms.map((term, index) => ({
          ...base,
          createdAt: new Date(`${term.starts}T15:00:00Z`),
          id: seededId(key, "column", className, subject, term.key),
          index,
          isRecovery: false,
          key: `prova-${term.key}`,
          termKey: term.key,
          title: "Prova",
        })),
        {
          ...base,
          createdAt: new Date(`${rules.ends}T15:00:00Z`),
          id: seededId(key, "column", className, subject, "recovery"),
          index: -1,
          isRecovery: true,
          key: "recovery",
          termKey: terms.at(-1)?.key ?? "",
          title: "Recuperação",
        },
      ];
    });

    if (columns.length > 0) {
      await db
        .insert(tables.markColumns)
        .values(columns.map(({ index: _index, subject: _subject, ...column }) => column))
        .onConflictDoNothing();
    }

    const given = columns.flatMap((column, at) =>
      students.flatMap((name, position) => {
        const full = name.join(" ");
        const { index, isRecovery, subject } = column;

        const number = isRecovery
          ? recovery[full]?.[subject]
          : (marks[full]?.[subject]?.[index] ?? toOrdinaryMark(position * 3 + at, scale));

        return number === undefined
          ? []
          : [{ column, enrollmentId: seededEnrollmentId(key, name), full, number }];
      }),
    );

    if (given.length > 0) {
      await db
        .insert(tables.marks)
        .values(
          given.map(({ column, enrollmentId, number }) => ({
            classId,
            columnId: column.id,
            enrollmentId,
            number,
          })),
        )
        .onConflictDoNothing();
    }

    const lastKey = terms.at(-1)?.key;

    await db
      .insert(tables.termResults)
      .values(
        given.flatMap(({ column, enrollmentId, full, number }) => {
          const { classSubjectId, isRecovery, subject, termKey } = column;
          const term = terms.find((one) => one.key === termKey);
          const closedAt = new Date(`${term?.ends}T20:00:00Z`);
          const isShared = termKey !== lastKey;

          return isRecovery
            ? []
            : [
                {
                  calculated: {
                    gradeKey: grade,
                    parts: [
                      {
                        assignmentId: null,
                        cell: {
                          from: null,
                          isAsked: false,
                          isTyped: true,
                          state: "given",
                          value: number,
                        },
                        columnId: column.id,
                        enrollmentId,
                        kind: "byHand",
                        line: null,
                        title: column.title,
                        weight: 1,
                      },
                    ],
                    value: number,
                  } satisfies ClosedTerm,
                  classId,
                  classSubjectId,
                  closedAt,
                  comment: isShared ? null : (comments[full]?.[subject] ?? null),
                  enrollmentId,
                  familySeesAt: isShared ? closedAt : null,
                  studentSeesAt: isShared ? closedAt : null,
                  termKey,
                },
              ];
        }),
      )
      .onConflictDoNothing();
  });
}
