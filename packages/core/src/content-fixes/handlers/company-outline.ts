import { type CourseLevel, sql } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import { getAvailableCourseSlug } from "../../library/_utils/available-course-slug";
import { chapterArchive, courseArchive, lessonArchive } from "./company-content-archive";
import { createHandler } from "./company-create";
import {
  allocateChapters,
  allocateLessons,
  chapterFields,
  chapterRow,
  companyProvenance,
  insertChapters,
  insertLessons,
  lessonFields,
  lessonRow,
  outlineText,
  outlineTitle,
  toChapterFields,
  toLessonFields,
} from "./company-outline-rows";
import { idSchema } from "./fix-handler";
import { newRowIds } from "./new-row-ids";

const MAX_CHAPTERS = 20;
const FIRST_LEVEL: CourseLevel = "beginner";

const courseFields = z.strictObject({
  audience: z
    .enum(["public", "team"])
    .default("public")
    .meta({ description: "team: only the company's own members can open it" }),
  chapters: z.array(chapterFields).min(1).max(MAX_CHAPTERS),
  description: outlineText,
  language: z.enum(SUPPORTED_LOCALES),
  productId: idSchema.optional().meta({ description: "The product it teaches" }),
  title: outlineTitle,
});

const outlineRules =
  "Each lesson is a title, what it covers and what someone can do after it; its screens are written when the first person reaches it.";

export const courseCreate = createHandler({
  example: {
    chapters: [
      {
        description: "Get a bike ready for a first ride.",
        lessons: [
          { description: "Set the saddle so your knees don't hurt.", title: "Saddle height" },
        ],
        title: "Before you ride",
      },
    ],
    description: "Everything to do before a first ride.",
    language: "en",
    title: "Your first ride",
  },
  fields: courseFields,
  model: "Course",
  prepare: async (db, { allocated, fields }) => {
    const product = fields.productId
      ? await db.product.findUnique({
          select: { archivedAt: true },
          where: { id: fields.productId },
        })
      : null;

    return product?.archivedAt
      ? { problem: "That product is archived. Restore it, or leave productId out." }
      : {
          row: {
            ...fields,
            chapters: allocated?.chapters ?? (await allocateChapters(db, fields.chapters)),
          },
        };
  },
  row: courseFields.extend({ chapters: z.array(chapterRow).min(1) }),
  rules: `create: { title, description, language, chapters, audience?, productId? } adds a course and opens it. ${outlineRules}`,
  table: sql`courses`,
  toFields: ({ chapters, ...course }) => ({
    ...course,
    chapters: chapters.map((chapter) => toChapterFields(chapter)),
  }),
  undo: courseArchive.undoCreate,
  unit: (id) => ({ id, kind: "course" }),
  write: async (tx, { id, organizationId, row }, context) => {
    await lockCourseHome({ homeId: organizationId, transaction: tx });
    const visibility = row.audience === "team" ? "private" : "public";
    const { language } = row;

    await tx.course.create({
      data: {
        ...companyProvenance(context),
        description: row.description,
        format: "core",
        id,
        isPublished: visibility === "public",
        language,
        normalizedTitle: normalizeString(row.title),
        organizationId,
        outlineStatus: "completed",
        productId: row.productId,
        slug: await getAvailableCourseSlug(tx, {
          home: { organizationId },
          language,
          title: row.title,
        }),
        title: row.title,
        visibility,
      },
    });

    await insertChapters(tx, {
      chapters: row.chapters,
      context,
      courseId: id,
      home: { language, level: FIRST_LEVEL, organizationId, targetLanguage: null, visibility },
    });
  },
});

const newChapterFields = chapterFields.extend({ courseId: idSchema });

export const chapterCreate = createHandler({
  fields: newChapterFields,
  model: "Chapter",
  planRoots: ({ courseId }) => ({ courseIds: [courseId] }),
  prepare: async (db, { allocated, fields }) => {
    const course = await db.course.findUnique({ where: { id: fields.courseId } });

    return !course || course.archivedAt
      ? { problem: "That course is archived. Restore it before adding a chapter." }
      : {
          row: {
            ...fields,
            lessons: allocated?.lessons ?? (await allocateLessons(db, fields.lessons)),
          },
        };
  },
  row: newChapterFields.extend({ lessons: z.array(lessonRow).min(1) }),
  rules: `create: { courseId, title, description, lessons } adds a chapter at the end of a course; Course.setChapters moves it. ${outlineRules}`,
  table: sql`library_chapters`,
  toFields: ({ lessons, ...chapter }) => ({
    ...chapter,
    lessons: lessons.map((lesson) => toLessonFields(lesson)),
  }),
  undo: chapterArchive.undoCreate,
  unit: (id) => ({ id, kind: "chapter" }),
  write: async (tx, { id, organizationId, row }, context) => {
    const [course, last] = [
      await tx.course.findUniqueOrThrow({ where: { id: row.courseId } }),
      await tx.courseChapter.findFirst({
        orderBy: [{ level: "desc" }, { position: "desc" }],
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

export const lessonCreate = createHandler({
  fields: newLessonFields,
  model: "Lesson",
  planRoots: ({ chapterId }) => ({ chapterIds: [chapterId] }),
  prepare: async (db, { allocated, fields }) => {
    const [skillId] = allocated ? [allocated.skillId] : await newRowIds(db, 1);
    return { row: { ...fields, skillId: idSchema.parse(skillId) } };
  },
  row: newLessonFields.extend({ skillId: idSchema }),
  rules: `create: { chapterId, title, description, canDo? } adds a lesson at the end of a chapter; Chapter.setLessons moves it. ${outlineRules}`,
  table: sql`library_lessons`,
  toFields: ({ skillId: _skillId, ...lesson }) => lesson,
  undo: lessonArchive.undoCreate,
  unit: (id) => ({ id, kind: "lesson" }),
  write: async (tx, { id, organizationId, row }, context) => {
    const { chapterId, ...lesson } = row;

    const [chapter, last] = [
      await tx.chapter.findUniqueOrThrow({ where: { id: chapterId } }),
      await tx.chapterLesson.aggregate({ _max: { position: true }, where: { chapterId } }),
    ];

    await insertLessons(tx, {
      chapterId,
      context,
      home: { ...chapter, organizationId },
      lessons: [{ ...lesson, id }],
    });

    await tx.chapterLesson.create({
      data: { chapterId, lessonId: id, position: (last._max.position ?? -1) + 1 },
    });
  },
});
