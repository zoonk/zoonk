import { type CourseLevel, desc, eq, foundRow, matching, max, tables } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import { askForAcademy } from "../../brands/academy/owe-academy";
import { getAvailableCourseSlug } from "../../library/_utils/available-course-slug";
import { findJoinProblem, makeCourseTraining } from "../../teams/trainings/course-training";
import { ONLY_THEIR_PEOPLE, toAudience } from "../_utils/fix-scope";
import { answerProblem, offerCourse } from "./company-answer";
import { chapterArchive, courseArchive, lessonArchive } from "./company-content-archive";
import { createHandler } from "./company-create";
import {
  allocateChapters,
  allocateLessons,
  chapterFields,
  chapterRow,
  lessonFields,
  lessonRow,
  outlineText,
  outlineTitle,
  rowsNamedInChapter,
  rowsNamedInLesson,
  toChapterFields,
  toLessonFields,
  toPrepared,
  toReaders,
  writeLesson,
} from "./company-outline-fields";
import { companyProvenance, insertChapters, insertLessons } from "./company-outline-rows";
import { idSchema } from "./fix-handler";
import { newRowIds } from "./new-row-ids";

const MAX_CHAPTERS = 20;
const FIRST_LEVEL: CourseLevel = "beginner";

const courseFields = z.strictObject({
  audience: z
    .enum(["public", "team"])
    .optional()
    .meta({ description: "team: only the company's own members can open it" }),
  chapters: z.array(chapterFields).min(1).max(MAX_CHAPTERS),
  description: outlineText,
  language: z.enum(SUPPORTED_LOCALES),
  problemId: idSchema
    .optional()
    .meta({ description: "The problem it answers, from list_problems, when customers brought it" }),
  productId: idSchema.optional().meta({ description: "The product it teaches" }),
  title: outlineTitle,
  trainingId: idSchema
    .optional()
    .meta({
      description:
        "The training this is another language of, from list_trainings. Without it, it's a new one",
    }),
});

const teamsLessonRules =
  "Each lesson is { title, description, canDo?, ideas?, screens? }. Send its screens, and writing it costs nothing: describe_changes with guide: lesson says how. Without them, nobody can say yes to the course until a person there has Zoonk write them, on the company's bill.";

const outlineRules =
  "Each lesson is { title, description, canDo?, ideas?, screens? }. With screens it's ready once approved, and writing it costs nothing: describe_changes with guide: lesson says how. Without them, Zoonk's AI writes it when the first person reaches it, on the company's bill.";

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
  // A training isn't content: `findJoinProblem` checks its id.
  named: ({ chapters, trainingId: _trainingId, ...course }) => [
    course,
    chapters.map((chapter) => rowsNamedInChapter(chapter)),
  ],
  prepare: async (db, { allocated, fields, scope }) => {
    const product = fields.productId
      ? await db.query.products.findFirst({
          columns: { archivedAt: true },
          where: { id: fields.productId },
        })
      : null;

    if (product?.archivedAt) {
      return { problem: "That product is archived. Restore it, or leave productId out." };
    }

    const { language, problemId, trainingId } = fields;
    const audience = toAudience({ asked: fields.audience, scope });

    if (!audience) {
      return { problem: ONLY_THEIR_PEOPLE };
    }

    const problem = trainingId && (await findJoinProblem(db, { language, scope, trainingId }));

    if (problem) {
      return { problem };
    }

    if (problemId && audience === "team") {
      return { problem: "problemId is for a course customers take. Leave it out of a team's." };
    }

    const taken = problemId ? await answerProblem(db, { language, problemId }) : null;

    if (taken) {
      return { problem: taken };
    }

    return toPrepared(
      await allocateChapters(db, {
        allocated: allocated?.chapters,
        chapters: fields.chapters,
        readers: { language, scope, targetLanguage: null, teamOnly: audience === "team" },
      }),
      (chapters) => ({ ...fields, audience, chapters }),
    );
  },
  row: courseFields.extend({ chapters: z.array(chapterRow).min(1) }),
  rules: `create: { title, description, language, chapters, audience?, problemId?, productId? } adds a course of up to 20 chapters with up to 10 lessons each. People pick it on the company's page by its title, so say what they'll be able to do, as they'd say it: "Get paid on time". ${outlineRules}`,
  table: "courses",
  teams: {
    rules: `create: { title, description, language, chapters, trainingId? } adds a course for the company's own people, up to 20 chapters with up to 10 lessons each. Its title says what they'll be able to do: "Give a refund after 30 days". It's a draft: nobody gets it before a person there read every lesson and said yes. ${teamsLessonRules}`,
  },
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

    // Zoonk.com lists it like any other course, so before the academy is live only the company sees it.
    const isLive =
      (await tx.$count(
        tables.brandSites,
        matching.brandSites({ organizationId, state: "ready" }),
      )) > 0;

    await tx
      .insert(tables.courses)
      .values({
        ...companyProvenance(context),
        description: row.description,
        format: "core",
        id,
        isPublished: isLive && visibility === "public",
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
      });

    await insertChapters(tx, {
      chapters: row.chapters,
      context,
      courseId: id,
      home: { language, level: FIRST_LEVEL, organizationId, targetLanguage: null, visibility },
    });

    if (visibility === "public") {
      const { description, problemId, productId, title } = row;

      await offerCourse(tx, {
        course: { description, id, language, organizationId, productId, title },
        problemId,
      });

      if (context.deciderId) {
        await askForAcademy(tx, { organizationId, userId: context.deciderId });
      }
    }

    await makeCourseTraining(tx, {
      courseId: id,
      deciderId: context.deciderId,
      organizationId,
      title: row.title,
      trainingId: row.trainingId,
    });
  },
});

const CHAPTER_RULES =
  "create: { courseId, title, description, lessons } adds a chapter at the end of a course; Course.setChapters moves it.";

const LESSON_RULES =
  "create: { chapterId, ...lesson } adds a lesson at the end of a chapter; Chapter.setLessons moves it.";

const newChapterFields = chapterFields.extend({ courseId: idSchema });

export const chapterCreate = createHandler({
  fields: newChapterFields,
  model: "Chapter",
  named: ({ courseId, ...chapter }) => [courseId, rowsNamedInChapter(chapter)],
  planRoots: ({ courseId }) => ({ courseIds: [courseId] }),
  prepare: async (db, { allocated, fields, scope }) => {
    const course = await db.query.courses.findFirst({ where: { id: fields.courseId } });

    if (!course || course.archivedAt) {
      return { problem: "That course is archived. Restore it before adding a chapter." };
    }

    return toPrepared(
      await allocateLessons(db, {
        allocated: allocated?.lessons,
        lessons: fields.lessons,
        readers: toReaders(course, scope),
      }),
      (lessons) => ({ ...fields, lessons }),
    );
  },
  row: newChapterFields.extend({ lessons: z.array(lessonRow).min(1) }),
  rules: `${CHAPTER_RULES} ${outlineRules}`,
  table: "library_chapters",
  teams: { rules: `${CHAPTER_RULES} ${teamsLessonRules}` },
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
  prepare: async (db, { allocated, fields: { chapterId, ...lesson }, id, scope }) => {
    const [chapter, [skillId]] = [
      foundRow(await db.query.chapters.findFirst({ where: { id: chapterId } })),
      allocated ? [allocated.skillId] : await newRowIds(db, 1),
    ];

    return toPrepared(
      await writeLesson(db, {
        allocated: allocated?.written,
        fields: lesson,
        ids: { id, skillId: idSchema.parse(skillId) },
        readers: toReaders(chapter, scope),
      }),
      ({ id: _id, ...row }) => ({ chapterId, ...row }),
    );
  },
  row: newLessonRow,
  rules: `${LESSON_RULES} ${outlineRules}`,
  table: "library_lessons",
  teams: { rules: `${LESSON_RULES} ${teamsLessonRules}` },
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
