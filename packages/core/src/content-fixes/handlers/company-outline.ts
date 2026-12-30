import { desc, eq, foundRow, max, tables } from "@zoonk/db";
import { z } from "zod";
import { findPageKind } from "../../brands/lessons/_utils/page-kind";
import { chapterArchive, lessonArchive } from "./company-content-archive";
import { createHandler } from "./company-create";
import {
  FIRST_LEVEL,
  allocateLessons,
  chapterFields,
  lessonFields,
  lessonRow,
  lessonRules,
  rowsNamedInChapter,
  rowsNamedInLesson,
  toChapterFields,
  toLessonFields,
  toPrepared,
  toReaders,
  writeLesson,
} from "./company-outline-fields";
import { insertChapters, insertLessons } from "./company-outline-rows";
import { idSchema } from "./fix-handler";
import { newRowIds } from "./new-row-ids";
import { roomProblem } from "./page-course";

const newChapterFields = chapterFields.extend({ courseId: idSchema });

export const chapterCreate = createHandler({
  fields: newChapterFields,
  model: "Chapter",
  named: ({ courseId, ...chapter }) => [courseId, rowsNamedInChapter(chapter)],
  planRoots: ({ courseId }) => ({ courseIds: [courseId] }),
  prepare: async (db, { allocated, fields, scope }) => {
    const [course, page] = await Promise.all([
      db.query.courses.findFirst({ where: { id: fields.courseId } }),
      findPageKind(db, { id: fields.courseId }),
    ]);

    if (!course || course.archivedAt) {
      return { problem: "That course is archived. Restore it before adding a chapter." };
    }

    if (page) {
      return {
        problem: "A lesson on the page has no chapters. Make another one with Course.create.",
      };
    }

    return toPrepared(
      await allocateLessons(db, {
        allocated: allocated?.lessons,
        lessons: fields.lessons,
        readers: toReaders(course, { page: null, scope }),
      }),
      (lessons) => ({ ...fields, lessons }),
    );
  },
  row: newChapterFields.extend({ lessons: z.array(lessonRow).min(1) }),
  rules: `create: { courseId, title, description, lessons } adds a chapter at the end of a course; Course.setChapters moves it. ${lessonRules}`,
  table: "library_chapters",
  toFields: ({ lessons, ...chapter }) => ({
    ...chapter,
    lessons: lessons.map((lesson) => toLessonFields(lesson)),
  }),
  undo: chapterArchive.undoCreate,
  unit: (id) => ({ id, kind: "chapter" }),
  write: async (tx, { id, organizationId, row }, context) => {
    const [course, last] = [
      foundRow(await tx.query.courses.findFirst({ where: { id: row.courseId } })),
      await tx.query.courseChapters.findFirst({
        orderBy: (place) => [desc(place.level), desc(place.position)],
        where: { courseId: row.courseId },
      }),
    ];

    await insertChapters(tx, {
      chapters: [{ ...toChapterFields({ ...row, id }), id, lessons: row.lessons }],
      context,
      courseId: row.courseId,
      home: {
        language: course.language,
        level: last?.level ?? FIRST_LEVEL,
        organizationId,
        targetLanguage: course.targetLanguage,
        visibility: course.visibility,
      },
    });
  },
});

const newLessonFields = lessonFields.extend({ chapterId: idSchema });
const newLessonRow = lessonRow.omit({ id: true }).extend({ chapterId: idSchema });

export const lessonCreate = createHandler({
  fields: newLessonFields,
  model: "Lesson",
  named: ({ chapterId, ...lesson }) => [chapterId, rowsNamedInLesson(lesson)],
  planRoots: ({ chapterId }) => ({ chapterIds: [chapterId] }),
  prepare: async (
    db,
    { allocated, fields: { chapterId, ...lesson }, id, organizationId, scope },
  ) => {
    const [chapter, [skillId], page] = [
      foundRow(await db.query.chapters.findFirst({ where: { id: chapterId } })),
      allocated ? [allocated.skillId] : await newRowIds(db, 1),
      await findPageKind(db, { courseChapters: { chapterId } }),
    ];

    const problem = page && allocated ? await roomProblem(db, { adds: 1, organizationId }) : null;

    if (problem) {
      return { problem };
    }

    return toPrepared(
      await writeLesson(db, {
        allocated: allocated?.written,
        fields: lesson,
        ids: { id, skillId: idSchema.parse(skillId) },
        readers: toReaders(chapter, { page, scope }),
      }),
      ({ id: _id, ...row }) => ({ chapterId, ...row }),
    );
  },
  row: newLessonRow,
  rules: `create: { chapterId, ...lesson } adds a lesson at the end of a chapter; Chapter.setLessons moves it. ${lessonRules}`,
  table: "library_lessons",
  toFields: ({ chapterId, ...lesson }) => ({ chapterId, ...toLessonFields(lesson) }),
  undo: lessonArchive.undoCreate,
  unit: (id) => ({ id, kind: "lesson" }),
  write: async (tx, { id, organizationId, row }, context) => {
    const { chapterId, ...lesson } = row;

    const [chapter, [last]] = [
      foundRow(await tx.query.chapters.findFirst({ where: { id: chapterId } })),
      await tx
        .select({ position: max(tables.chapterLessons.position) })
        .from(tables.chapterLessons)
        .where(eq(tables.chapterLessons.chapterId, chapterId)),
    ];

    await insertLessons(tx, {
      chapterId,
      context,
      home: { ...chapter, organizationId },
      lessons: [{ ...lesson, id }],
    });

    await tx
      .insert(tables.chapterLessons)
      .values({ chapterId, lessonId: id, position: (last?.position ?? -1) + 1 });
  },
});
