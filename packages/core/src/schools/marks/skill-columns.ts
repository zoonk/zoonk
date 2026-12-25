import "server-only";
import { foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { subjectGradesSchema } from "../classes/class-shape";
import { toItemName } from "../library/shared-items";
import { findCurriculum } from "../places/curricula-for";
import { isBySkill } from "../places/passing-rule";
import { yearRulesSchema } from "../places/year-schema";
import { findColumnScale } from "./book-cell";
import { COUNTS_FOR_NOTHING } from "./cell";
import { findTerm, holdSubject, isTermClosed } from "./hold-subject";
import { toLineColumnKey } from "./mark-columns";
import { type MarkBook } from "./read-mark-book";

const ITEM = {
  columns: { code: true, id: true, shortTitle: true, text: true },
  with: { framework: { columns: { source: true, textUse: true } } },
} as const;

const MOST_SKILLS = 60;
const MOST_HABITS = 12;
const MOST_NAME = 60;

/** The grades of a class's students that have a level for each skill. */
export function listSkillGrades({
  rules,
  students,
}: Pick<MarkBook, "rules" | "students">): string[] {
  const grades = new Set(students.map(({ gradeKey }) => gradeKey));
  return [...grades].filter((grade) => isBySkill({ grade, rules }));
}

/** Whether some of a class's students get a level for each habit of work. */
function marksHabits({ rules, students }: Pick<MarkBook, "rules" | "students">): boolean {
  return students.some((student) => findColumnScale(rules, student, "habit") !== null);
}

/**
 * Columns for the official skills a term is reported on, and for how students work. They're the same columns
 * as any other, filled and closed the same way, and nothing is ever made of them.
 */
export const addSkillColumns = defineSchoolChange({
  area: "marks",
  input: z.strictObject({
    classSubjectId: uuidSchema(),
    habits: z.array(z.string().trim().min(1).max(MOST_NAME)).max(MOST_HABITS),
    itemIds: z.array(uuidSchema()).max(MOST_SKILLS),
    termKey: z.string(),
  }),
  name: "addSkillColumns",
  output: z.object({}),
  run: async ({ db, now, school, target }, { classSubjectId, habits, itemIds, termKey }) => {
    const { classId } = target;
    const { book, subjectKey } = await holdSubject({ classId, classSubjectId, db, now, school });
    const term = findTerm(book, termKey);

    if (isTermClosed({ book, subjectKey, termKey })) {
      return refuse("termClosed");
    }

    const grades = listSkillGrades(book);

    if (itemIds.length > 0 && grades.length === 0) {
      return refuse("notBySkill");
    }

    if (habits.length > 0 && !marksHabits(book)) {
      return refuse("noHabits");
    }

    const items =
      itemIds.length > 0
        ? await db.query.curriculumItems.findMany({
            ...ITEM,
            orderBy: { position: "asc" },
            where: {
              gradeKeys: { arrayOverlaps: grades },
              id: { in: itemIds },
              isTeachable: true,
              subjectKeys: { arrayContains: [subjectKey] },
            },
          })
        : [];

    if (items.length !== new Set(itemIds).size) {
      return refuse("notThere");
    }

    const skills = items.map((item) => ({
      key: toLineColumnKey({ kind: "skill", termKey: term.key, what: item.id }),
      title: toItemName(item).title,
    }));

    const ways = habits.map((title) => ({
      key: toLineColumnKey({ kind: "habit", termKey: term.key, what: title }),
      title,
    }));

    const rows = [...skills, ...ways].map((column) => ({
      ...column,
      classId: book.classId,
      classSubjectId,
      termKey: term.key,
      weight: COUNTS_FOR_NOTHING,
    }));

    if (rows.length > 0) {
      await db.insert(tables.markColumns).values(rows).onConflictDoNothing();
    }

    return {
      after: { titles: [...skills, ...ways].map(({ title }) => title) },
      before: null,
      output: {},
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

/** The official skills a class's reports could have a level for, in the curriculum's order. */
export const seeSkillsToGrade = defineSchoolRead({
  area: "marks",
  forChangers: true,
  input: z.strictObject({ classSubjectId: uuidSchema() }),
  name: "seeSkillsToGrade",
  output: z.object({
    skills: z.array(z.object({ code: z.string().nullable(), id: z.string(), title: z.string() })),
  }),
  run: async ({ db }, { classSubjectId }) => {
    const { grades, schoolClass, subjectKey } = foundRow(
      await db.query.classSubjects.findFirst({
        columns: { grades: true, subjectKey: true },
        where: { id: classSubjectId },
        with: {
          schoolClass: {
            columns: { gradeKeys: true },
            with: { year: { columns: { rules: true } } },
          },
        },
      }),
    );

    const rules = yearRulesSchema.parse(schoolClass.year.rules);
    const own = subjectGradesSchema.parse(grades);

    const followed = schoolClass.gradeKeys.flatMap((gradeKey) => {
      if (!isBySkill({ grade: gradeKey, rules })) {
        return [];
      }

      const curriculum =
        own.find((one) => one.grade === gradeKey)?.curriculum ??
        findCurriculum({ day: rules.starts, grade: gradeKey, place: rules, subject: subjectKey });

      return curriculum
        ? [{ framework: { publisherId: curriculum }, gradeKeys: { arrayContains: [gradeKey] } }]
        : [];
    });

    if (followed.length === 0) {
      return { skills: [] };
    }

    const items = await db.query.curriculumItems.findMany({
      ...ITEM,
      orderBy: { position: "asc" },
      where: { OR: followed, isTeachable: true, subjectKeys: { arrayContains: [subjectKey] } },
    });

    return { skills: items.map((item) => toItemName(item)) };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
