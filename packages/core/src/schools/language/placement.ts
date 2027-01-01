import "server-only";
import { eq, foundRow, sql, tables } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { canTakeBank } from "../../language/level-test/_utils/level-test-bank";
import { levelTestAnswerInputSchema } from "../../language/level-test/level-test-contract";
import { type LanguagePath, loadLanguagePath } from "../../library/courses/load-language-path";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { subjectGradesSchema, toCourseSubject } from "../classes/class-shape";
import { oweSchoolWork } from "../due/school-due";
import { findClassCourse } from "../work/class-course";
import { isOldEnough } from "../work/old-enough";
import { type SelfInClass, findSelfInClass, findStudentInClass } from "../work/student-in-class";
import { readMyWeek } from "./language-weeks";
import { loadSchoolCheck, readCheck, showCheck, takeCheckAnswer } from "./level-check";
import { readLanguagePlace } from "./student-place";

const subject = z.strictObject({ classSubjectId: uuidSchema(), courseId: uuidSchema() });
const student = subject.extend({ personId: uuidSchema() });
const load = ({ courseId }: z.output<typeof subject>) => loadLanguagePath(courseId);
const target = ({ classSubjectId }: z.output<typeof subject>) => ({ classSubject: classSubjectId });

async function holdPlace(db: SchoolsDb, courseId: string, personId: string) {
  await db.insert(tables.studentCourses).values({ courseId, personId }).onConflictDoNothing();

  await db.execute(
    sql`SELECT id FROM student_courses WHERE person_id=${personId}::uuid AND course_id=${courseId}::uuid FOR UPDATE`,
  );

  return foundRow(await db.query.studentCourses.findFirst({ where: { courseId, personId } }));
}

export async function ownPath(
  given: SelfInClass,
  path: LanguagePath | null,
  classSubjectId: string,
) {
  const found = await findSelfInClass(given);

  if (!path || !found?.isYearOpen || !isOldEnough({ age: found.age ?? 0, stage: path.stage })) {
    return refuse("notForYou");
  }

  const { db } = given;

  const followed = await findClassCourse({
    classSubjectId,
    db,
    gradeKey: found.student.gradeKey,
    rules: found.rules,
  });

  if (followed.courseId !== path.courseId) {
    return refuse("notForYou");
  }

  return path;
}

async function studentPath(
  given: SelfInClass & { loaded: LanguagePath | null },
  input: z.output<typeof student>,
) {
  const {
    db,
    now,
    school,
    target: { classId },
    loaded,
  } = given;

  const { classSubjectId, courseId, personId } = input;
  const found = await findStudentInClass({ classId, db, now, personId, school });

  if (!loaded || !found?.isYearOpen || !isOldEnough({ age: found.age ?? 0, stage: loaded.stage })) {
    return refuse("notFound");
  }

  const followed = await findClassCourse({
    classSubjectId,
    db,
    gradeKey: found.student.gradeKey,
    rules: found.rules,
  });

  if (followed.courseId !== courseId) {
    return refuse("notFound");
  }

  return loaded;
}

async function oweFirst({
  db,
  path,
  now,
  personId,
}: {
  db: SchoolsDb;
  path: LanguagePath;
  now: Date;
  personId: string;
}) {
  const { waiting } = await readLanguagePlace({ db, path, personId });

  if (waiting && !waiting.ready) {
    await oweSchoolWork(db, { dueAt: now, kind: "writeLanguageLesson", rowId: waiting.id });
  }
}

export const moveLanguageStudent = defineSchoolChange({
  alsoChanges: ["learning"],
  area: "teaching",
  input: student.extend({ chapterId: uuidSchema().nullable() }),
  isOnPhone: true,
  load,
  name: "moveLanguageStudent",
  needsLessons: true,
  output: z.object({ before: uuidSchema().nullable() }),
  run: async (given, input) => {
    const { db, actor, now } = given;
    const { courseId, personId, chapterId } = input;
    const path = await studentPath(given, input);

    if (chapterId && !path.lessons.some((one) => one.chapterId === chapterId)) {
      return refuse("notFound");
    }

    const held = await holdPlace(db, courseId, personId);

    await db
      .update(tables.studentCourses)
      .set({ chapterId, check: null, movedById: actor.personId })
      .where(eq(tables.studentCourses.id, held.id));

    await oweFirst({ db, now, path, personId });

    return {
      after: { chapterId },
      before: { chapterId: held.chapterId },
      output: { before: held.chapterId },
    };
  },
  target,
});

export const seeLanguageStudent = defineSchoolRead({
  area: "learning",
  input: student,
  isOnPhone: true,
  load,
  name: "seeLanguageStudent",
  needsLessons: true,
  output: z.object({
    chapterId: uuidSchema().nullable(),
    chapters: z.array(z.object({ id: uuidSchema(), picture: lessonIconSchema, title: z.string() })),
  }),
  run: async (given, input) => {
    const path = await studentPath(given, input);
    const { waiting } = await readLanguagePlace({ db: given.db, path, personId: input.personId });

    return {
      chapterId: waiting?.chapterId ?? null,
      chapters: [...new Map(path.lessons.map((one) => [one.chapterId, one.chapterTitle]))].map(
        ([id, title]) => ({
          id,
          picture: path.lessons.find((one) => one.chapterId === id)?.picture ?? null,
          title,
        }),
      ),
    };
  },
  target,
});

export const checkLanguageStart = defineSchoolChange({
  area: "learning",
  audiences: ["student"],
  input: subject.extend({ answer: levelTestAnswerInputSchema.nullable() }),
  isOnPhone: true,
  isOwnWork: true,
  load: loadSchoolCheck,
  name: "checkLanguageStart",
  needsLessons: true,
  output: z.object({
    question: z
      .object({
        audio: z.string().nullable(),
        id: z.string(),
        multiple: z.boolean(),
        options: z.array(z.string()),
        passage: z.string().nullable(),
        prompt: z.string(),
      })
      .nullable(),
  }),
  run: async (given, { answer, classSubjectId, courseId }) => {
    const {
      actor: { personId },
      db,
      loaded,
      now,
    } = given;

    const end = { after: {}, before: null, output: { question: null } };

    if (!loaded || loaded.bank.questions.length === 0) {
      return end;
    }

    const path = await ownPath(given, loaded.path, classSubjectId);
    const held = await holdPlace(db, courseId, personId);

    if (held.movedById || held.level) {
      return end;
    }

    const initial = readCheck(held.check, held.id);
    const progress = answer ? takeCheckAnswer({ ...loaded, progress: initial }, answer) : initial;
    const step = showCheck({ ...loaded, progress });

    if (step.kind === "ask") {
      await db
        .update(tables.studentCourses)
        .set({ check: progress })
        .where(eq(tables.studentCourses.id, held.id));

      return { after: {}, before: null, output: { question: step.question } };
    }

    await db
      .update(tables.studentCourses)
      .set({ chapterId: step.chapterId, check: null, level: step.level })
      .where(eq(tables.studentCourses.id, held.id));

    await oweFirst({ db, now, path, personId });
    return end;
  },
  target,
});

export const seeMyLanguage = defineSchoolRead({
  area: "learning",
  audiences: ["student"],
  input: subject,
  isOnPhone: true,
  load: async ({ courseId }) => {
    const path = await loadLanguagePath(courseId);
    return { hasCheck: path ? await canTakeBank(path) : false, path };
  },
  name: "seeMyLanguage",
  needsLessons: true,
  output: z.object({
    check: z.enum(["none", "offer", "start"]),
    due: z.int(),
    lesson: z
      .object({
        id: uuidSchema(),
        picture: lessonIconSchema,
        review: z.boolean(),
        title: z.string(),
      })
      .nullable(),
    /** The lesson they're on, which may not be written yet. Null past the last one. */
    lessonOn: uuidSchema().nullable(),
    targetLanguage: z.string(),
    week: z.object({ minutes: z.int(), target: z.int() }),
  }),
  run: async (given, { classSubjectId, courseId }) => {
    const {
      actor: { personId },
      db,
      loaded: { hasCheck, path: loaded },
    } = given;

    const row = await db.query.classSubjects.findFirst({
      where: { id: classSubjectId, subjectKey: toCourseSubject(courseId) },
    });

    if (!row) {
      return refuse("notForYou");
    }

    const grade = subjectGradesSchema.parse(row.grades).find((entry) => entry.course === courseId);

    if (!grade?.language) {
      return refuse("notForYou");
    }

    const targetLanguage = grade.language.to;
    const week = await readMyWeek(given, classSubjectId);

    if (!loaded) {
      return { check: "none" as const, due: 0, lesson: null, lessonOn: null, targetLanguage, week };
    }

    const path = await ownPath(given, loaded, classSubjectId);
    const { next, place, review, waiting } = await readLanguagePlace({ db, path, personId });
    const current = next ?? review.at(-1);

    const due = await db.query.studentWords.findMany({
      columns: { id: true },
      limit: 10,
      where: {
        dueOn: { lte: getDateInTimeZone({ date: given.now, timeZone: given.school.timeZone }) },
        language: targetLanguage,
        personId,
      },
    });

    const isPlaced = Boolean(place?.level || place?.movedById);
    const { check: comesFirst } = grade.language;

    const entry =
      (place?.check || comesFirst) && review.length === 0 ? ("start" as const) : ("offer" as const);
    // Whoever began at lesson 1 before the questions were written may still take it. In a class new to it, nobody does.
    const isLate = review.length > 0 && !comesFirst;
    const check = isPlaced || isLate || !hasCheck ? ("none" as const) : entry;

    return {
      check,
      due: due.length,
      lesson: current
        ? { id: current.id, picture: current.picture, review: !next, title: current.title }
        : null,
      lessonOn: waiting?.id ?? null,
      targetLanguage,
      week,
    };
  },
  target,
});
