import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { subjectGradesSchema } from "../classes/class-shape";
import { toItemName } from "../library/shared-items";
import { findCurriculum } from "../places/curricula-for";
import { ruleFor } from "../places/rule-for";
import { yearRulesSchema } from "../places/year-schema";
import { findColumnScale } from "./book-cell";
import { COUNTS_FOR_NOTHING } from "./cell";
import { findTerm, holdSubject, isTermClosed } from "./hold-subject";
import { toLineColumnKey } from "./mark-columns";
import { type MarkBook } from "./read-mark-book";

const ITEM = {
  code: true,
  framework: { select: { source: true, textUse: true } },
  id: true,
  shortTitle: true,
  text: true,
} as const;

const MOST_SKILLS = 60;
const MOST_HABITS = 12;
const MOST_NAME = 60;

/** Whether some of a class's students have a level for each skill. */
export function isBySkill({ rules, students }: Pick<MarkBook, "rules" | "students">): boolean {
  const { reportCard, stages } = rules;

  return students.some(
    ({ gradeKey }) => ruleFor({ grade: gradeKey, rules: reportCard.bySkill, stages }) !== null,
  );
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

    if (itemIds.length > 0 && !isBySkill(book)) {
      return refuse("notBySkill");
    }

    if (habits.length > 0 && !marksHabits(book)) {
      return refuse("noHabits");
    }

    const grades = [...new Set(book.students.map(({ gradeKey }) => gradeKey))];

    const items = await db.curriculumItem.findMany({
      orderBy: { position: "asc" },
      select: ITEM,
      where: {
        gradeKeys: { hasSome: grades },
        id: { in: itemIds },
        isTeachable: true,
        subjectKeys: { has: subjectKey },
      },
    });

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

    await db.markColumn.createMany({
      data: [...skills, ...ways].map((column) => ({
        ...column,
        classId: book.classId,
        classSubjectId,
        termKey: term.key,
        weight: COUNTS_FOR_NOTHING,
      })),
      skipDuplicates: true,
    });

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
    const { grades, schoolClass, subjectKey } = await db.classSubject.findUniqueOrThrow({
      select: {
        grades: true,
        schoolClass: { select: { gradeKeys: true, year: { select: { rules: true } } } },
        subjectKey: true,
      },
      where: { id: classSubjectId },
    });

    const rules = yearRulesSchema.parse(schoolClass.year.rules);
    const own = subjectGradesSchema.parse(grades);

    const followed = schoolClass.gradeKeys.flatMap((gradeKey) => {
      const curriculum =
        own.find((one) => one.grade === gradeKey)?.curriculum ??
        findCurriculum({ day: rules.starts, grade: gradeKey, place: rules, subject: subjectKey });

      return curriculum
        ? [{ framework: { publisherId: curriculum }, gradeKeys: { has: gradeKey } }]
        : [];
    });

    const items = await db.curriculumItem.findMany({
      orderBy: { position: "asc" },
      select: ITEM,
      where: { OR: followed, isTeachable: true, subjectKeys: { has: subjectKey } },
    });

    return { skills: items.map((item) => toItemName(item)) };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
