import { desc, eq, foundRow, max, tables } from "@zoonk/db";
import { z } from "zod";
import { chapterArchive, lessonArchive } from "./company-content-archive";
import { createHandler } from "./company-create";
import {
  FIRST_LEVEL,
  type LessonFields,
  allocateLessons,
  chapterFields,
  chapterRow,
  lessonFields,
  lessonRow,
  lessonRules,
  rowsNamedInChapter,
  rowsNamedInLesson,
  teamsLessonRules,
  toLessonFields,
  toPrepared,
  toReaders,
  writeLesson,
} from "./company-outline-fields";
import { insertChapters, insertLessons } from "./company-outline-rows";
import { idSchema } from "./fix-handler";
import { newRowIds } from "./new-row-ids";
import { roomProblem } from "./page-course";
import {
  findPageCourse,
  listPicked,
  pageChapterFields,
  pageLessonFields,
  partProblem,
  pickProblem,
  rowsNamedInPageChapter,
  toPageChapter,
  toPageChapterFields,
  toPageLesson,
} from "./page-outline";

const teamChapterFields = chapterFields.extend({ courseId: idSchema });

const newPageChapterFields = pageChapterFields.extend({
  courseId: idSchema,
  lessons: pageChapterFields.shape.lessons.default([]),
});

/** `isPage` tells what was sent, to prepare it again the same. */
const newChapterRow = chapterRow
  .omit({ id: true })
  .extend({ courseId: idSchema, isPage: z.boolean().optional() });

const NOT_PAGE_SHAPE =
  "A chapter on your page is { courseId, title, lessons }, with no description.";

const NOT_TEAM_SHAPE = "description: say what it covers, and what each of its lessons does.";

export const chapterCreate = createHandler({
  fields: z.union([teamChapterFields, newPageChapterFields]),
  model: "Chapter",
  named: (fields) =>
    "description" in fields
      ? [fields.courseId, rowsNamedInChapter(fields)]
      : [fields.courseId, rowsNamedInPageChapter(fields)],
  planRoots: ({ courseId }) => ({ courseIds: [courseId] }),
  prepare: async (db, { allocated, fields, organizationId, scope }) => {
    const { courseId } = fields;

    const [course, page] = await Promise.all([
      db.query.courses.findFirst({ where: { id: courseId } }),
      findPageCourse(db, { id: courseId }),
    ]);

    if (!course || course.archivedAt) {
      return { problem: "That course is archived. Restore it before adding a chapter." };
    }

    const readers = toReaders(course, { page: page?.kind ?? null, scope });

    if ("description" in fields) {
      return page
        ? { problem: NOT_PAGE_SHAPE }
        : toPrepared(
            await allocateLessons(db, {
              allocated: allocated?.lessons,
              lessons: fields.lessons,
              readers,
            }),
            (lessons) => ({ ...fields, lessons }),
          );
    }

    if (!page) {
      return { problem: NOT_TEAM_SHAPE };
    }

    const chapter = toPageChapter(fields);

    const problem =
      (allocated
        ? await roomProblem(db, { adds: chapter.lessons.length, organizationId })
        : null) ??
      partProblem(page, {
        chapterIds: [fields.originalId],
        lessonIds: chapter.lessons.map(({ originalId }) => originalId),
      }) ??
      (await pickProblem(db, {
        inCourse: page.lessonIds,
        language: course.language,
        lessonIds: listPicked(fields).map(({ id }) => id),
        organizationId,
      }));

    return problem
      ? { problem }
      : toPrepared(
          await allocateLessons(db, {
            allocated: allocated?.lessons,
            lessons: chapter.lessons,
            readers,
          }),
          (lessons) => ({ ...chapter, courseId, isPage: true, lessons }),
        );
  },
  row: newChapterRow,
  rules: `create: { courseId, title, description, lessons } adds a chapter at the end of a team's course, and { courseId, title, lessons } at the end of one on the page, where a lesson is { title, screens } or { id }; Course.setChapters moves it. ${lessonRules}`,
  table: "library_chapters",
  teams: {
    rules: `create: { courseId, title, description, lessons } adds a chapter at the end of a course; Course.setChapters moves it. ${teamsLessonRules}`,
  },
  toFields: ({ courseId, isPage, lessons, ...chapter }) =>
    isPage
      ? { courseId, ...toPageChapterFields({ ...chapter, lessons, toFields: toLessonFields }) }
      : {
          courseId,
          description: chapter.description,
          lessons: lessons.map((lesson) => toLessonFields(lesson)),
          title: chapter.title,
        },
  undo: chapterArchive.undoCreate,
  unit: (id) => ({ id, kind: "chapter" }),
  write: async (tx, { id, organizationId, row }, context) => {
    const { courseId, isPage: _isPage, ...chapter } = row;

    const [course, last] = [
      foundRow(await tx.query.courses.findFirst({ where: { id: courseId } })),
      await tx.query.courseChapters.findFirst({
        orderBy: (place) => [desc(place.level), desc(place.position)],
        where: { courseId },
      }),
    ];

    await insertChapters(tx, {
      chapters: [{ ...chapter, id }],
      context,
      courseId,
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

const teamLessonFields = lessonFields.extend({ chapterId: idSchema });
const newPageLessonFields = pageLessonFields.extend({ chapterId: idSchema });

const newLessonRow = lessonRow
  .omit({ id: true })
  .extend({ chapterId: idSchema, isPage: z.boolean().optional() });

export const lessonCreate = createHandler({
  fields: z.union([teamLessonFields, newPageLessonFields]),
  model: "Lesson",
  named: ({ chapterId, ...lesson }) => [
    chapterId,
    "originalId" in lesson && lesson.originalId,
    rowsNamedInLesson(lesson),
  ],
  planRoots: ({ chapterId }) => ({ chapterIds: [chapterId] }),
  prepare: async (db, { allocated, fields, id, organizationId, scope }) => {
    const { chapterId, ...sent } = fields;

    const [chapter, [skillId], page] = [
      foundRow(await db.query.chapters.findFirst({ where: { id: chapterId } })),
      allocated ? [allocated.skillId] : await newRowIds(db, 1),
      await findPageCourse(db, { courseChapters: { chapterId } }),
    ];

    const ofTeam = "description" in sent ? sent : null;

    if (!page && !ofTeam) {
      return { problem: "description: say what the lesson covers." };
    }

    const lesson: LessonFields = page || !ofTeam ? toPageLesson(sent) : ofTeam;

    const problem = page
      ? ((allocated ? await roomProblem(db, { adds: 1, organizationId }) : null) ??
        partProblem(page, { lessonIds: [lesson.originalId] }))
      : null;

    if (problem) {
      return { problem };
    }

    return toPrepared(
      await writeLesson(db, {
        allocated: allocated?.written,
        fields: lesson,
        ids: { id, skillId: idSchema.parse(skillId) },
        readers: toReaders(chapter, { page: page?.kind ?? null, scope }),
      }),
      ({ id: _id, ...row }) => ({ chapterId, ...row, ...(page && { isPage: true }) }),
    );
  },
  row: newLessonRow,
  rules: `create: { chapterId, ...lesson } adds a lesson at the end of a chapter; Chapter.setLessons moves it, or takes in one the page has. On the page a lesson is { title, screens }: without screens it waits for Lesson.setScreens, and nobody sees it until then. ${lessonRules}`,
  table: "library_lessons",
  teams: {
    rules: `create: { chapterId, ...lesson } adds a lesson at the end of a chapter; Chapter.setLessons moves it. ${teamsLessonRules}`,
  },
  toFields: ({ chapterId, isPage, ...row }) => {
    const { originalId, ...lesson } = toLessonFields(row);
    const { screens, title } = lesson;

    return isPage
      ? { chapterId, ...(originalId && { originalId }), ...(screens && { screens }), title }
      : { chapterId, ...lesson };
  },
  undo: lessonArchive.undoCreate,
  unit: (id) => ({ id, kind: "lesson" }),
  write: async (tx, { id, organizationId, row }, context) => {
    const { chapterId, isPage: _isPage, ...lesson } = row;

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
