import { type TransactionClient, sql } from "@zoonk/db";
import { CourseLevel } from "@zoonk/db/enums";
import { z } from "zod";
import {
  CHAPTER_ORGANIZATION_SELECT,
  COURSE_ORGANIZATION_SELECT,
  LESSON_ORGANIZATION_SELECT,
  getContentOrganizationId,
  getCourseOrganizationId,
} from "../../library/_utils/content-organization";
import { attachChapterToCourseInTransaction } from "../../library/chapters/attach-course-chapter";
import { placeChapterLessonsInTransaction } from "../../library/lessons/place-chapter-lessons";
import { stopReplacingLessons } from "../../plans/_utils/stop-replacing-lessons";
import { collectionHandler, collectionIds, sharedProblem } from "./collection-handler";
import { idSchema } from "./fix-handler";

const rules =
  "Every child exists, is public with no owner, belongs to the same company or to the library as its container, and shares the language and target language; positions come from the order. No identity, address or learner history changes. Plans refresh at the next planning write.";

const COURSE_OWNER = { organization: COURSE_ORGANIZATION_SELECT.organization } as const;
const CHAPTER_OWNER = { homeCourse: CHAPTER_ORGANIZATION_SELECT.homeCourse } as const;
const LESSON_OWNER = { homeChapter: LESSON_ORGANIZATION_SELECT.homeChapter } as const;

function organizationProblem(
  organizationId: string | null,
  children: readonly (Parameters<typeof getContentOrganizationId>[0] & { id: string })[],
): string | undefined {
  const other = children.find((child) => getContentOrganizationId(child) !== organizationId);
  return other && `Child ${other.id} belongs to another company or to the library.`;
}

const chaptersSchema = z
  .array(
    z.strictObject({
      area: z.string().nullable(),
      chapterId: idSchema,
      level: z.enum(CourseLevel),
    }),
  )
  .min(1);

export type CourseChapterPlace = z.infer<typeof chaptersSchema>[number];

async function listTaughtSkillIds(
  tx: TransactionClient,
  lessonIds: readonly string[],
): Promise<string[]> {
  const skills = await tx.lessonSkill.findMany({
    distinct: ["skillId"],
    orderBy: { skillId: "asc" },
    where: { lessonId: { in: [...lessonIds] } },
  });

  return skills.map((row) => row.skillId);
}

/** Makes `chapters` the course's chapters, in this order within each level. */
export async function writeCourseChapters(
  tx: TransactionClient,
  { chapters, courseId }: { chapters: readonly CourseChapterPlace[]; courseId: string },
): Promise<void> {
  const removed = { chapterId: { notIn: chapters.map((chapter) => chapter.chapterId) }, courseId };

  const lessons = await tx.chapterLesson.findMany({
    where: { chapter: { courses: { some: removed } } },
  });

  await tx.courseChapter.deleteMany({ where: removed });

  await tx.$executeRaw`
      WITH temporary AS (
        SELECT chapter_id,
          (LEAST(MIN(position) OVER (), 0) - ROW_NUMBER() OVER (ORDER BY chapter_id))::int AS position
        FROM course_chapters WHERE course_id = ${courseId}::uuid
      )
      UPDATE course_chapters AS placement SET position = temporary.position
      FROM temporary WHERE placement.course_id = ${courseId}::uuid AND placement.chapter_id = temporary.chapter_id
    `;

  const positions = new Map<string, number>();

  for (const chapter of chapters) {
    const position = positions.get(chapter.level) ?? 0;
    // oxlint-disable-next-line no-await-in-loop -- Each attach shares the approval's interactive transaction, which runs one statement at a time.
    await attachChapterToCourseInTransaction(tx, { ...chapter, courseId, position });
    positions.set(chapter.level, position + 1);
  }

  await stopReplacingLessons(tx, {
    courseIds: [courseId],
    skillIds: await listTaughtSkillIds(
      tx,
      lessons.map((row) => row.lessonId),
    ),
  });
}

/** Makes `lessonIds` the chapter's lessons, in this order. */
export async function writeChapterLessons(
  tx: TransactionClient,
  { chapterId, lessonIds }: { chapterId: string; lessonIds: readonly string[] },
): Promise<void> {
  const [removed, courses] = [
    await tx.chapterLesson.findMany({ where: { chapterId, lessonId: { notIn: [...lessonIds] } } }),
    await tx.courseChapter.findMany({ where: { chapterId } }),
  ];

  await placeChapterLessonsInTransaction(tx, { chapterId, lessonIds });

  await stopReplacingLessons(tx, {
    courseIds: courses.map((course) => course.courseId),
    skillIds: await listTaughtSkillIds(
      tx,
      removed.map((row) => row.lessonId),
    ),
  });
}

export const courseChapters = collectionHandler({
  audience: "everyone",
  load: async (db, id, value, scope) => {
    const after = chaptersSchema.parse(value);

    const [row, chapters] = await Promise.all([
      db.course.findUnique({
        include: {
          ...COURSE_OWNER,
          courseChapters: { orderBy: [{ level: "asc" }, { position: "asc" }] },
        },
        where: { id },
      }),
      db.chapter.findMany({
        include: CHAPTER_OWNER,
        where: { id: { in: after.map((chapter) => chapter.chapterId) } },
      }),
    ]);

    if (!row) {
      return null;
    }

    return {
      before: row.courseChapters.map(({ area, chapterId, level }) => ({ area, chapterId, level })),
      problem:
        sharedProblem(
          { ...row, ownerId: row.userId },
          chapters,
          after.map((chapter) => chapter.chapterId),
          scope,
        ) ?? organizationProblem(getCourseOrganizationId(row), chapters),
      roots: {
        chapterIds: [
          ...new Set([
            ...row.courseChapters.map((chapter) => chapter.chapterId),
            ...after.map((chapter) => chapter.chapterId),
          ]),
        ],
        courseIds: [id],
      },
      unit: { id, kind: "course" },
    };
  },
  model: "Course",
  op: "setChapters",
  rules: `setChapters: [{ chapterId, level, area }], the course's final chapters in order. ${rules}`,
  schema: chaptersSchema,
  table: sql`courses`,
  write: (tx, id, value) =>
    writeCourseChapters(tx, { chapters: chaptersSchema.parse(value), courseId: id }),
});

export const chapterLessons = collectionHandler({
  audience: "everyone",
  load: async (db, id, value, scope) => {
    const after = collectionIds.parse(value);

    const [row, lessons] = await Promise.all([
      db.chapter.findUnique({
        include: { ...CHAPTER_OWNER, lessons: { orderBy: { position: "asc" } } },
        where: { id },
      }),
      db.lesson.findMany({ include: LESSON_OWNER, where: { id: { in: after } } }),
    ]);

    const orphan =
      row &&
      (await db.lesson.findFirst({
        where: {
          chapters: { none: { chapterId: { not: id } } },
          id: { in: row.lessons.map((lesson) => lesson.lessonId), notIn: after },
          skills: { some: {} },
        },
      }));

    return (
      row && {
        before: row.lessons.map((lesson) => lesson.lessonId),
        effects: row.lessons
          .filter((lesson) => !after.includes(lesson.lessonId))
          .map((lesson) => ({ id: lesson.lessonId, kind: "structureAddressKept" as const })),
        problem: orphan
          ? `Lesson ${orphan.id} still teaches skills and has no other chapter. Use Lesson.setSkills before removing it.`
          : (sharedProblem(row, lessons, after, scope) ??
            organizationProblem(getContentOrganizationId(row), lessons)),
        roots: {
          chapterIds: [id],
          lessonIds: [...new Set([...after, ...row.lessons.map((lesson) => lesson.lessonId)])],
        },
        unit: { id, kind: "chapter" },
      }
    );
  },
  model: "Chapter",
  op: "setLessons",
  rules: `setLessons: [lessonId, …], the chapter's final lessons in order. ${rules} A chapter keeps at least one lesson. A move adds the lesson to its new chapter before proposing its removal. A lesson leaving its home chapter keeps its address.`,
  schema: collectionIds.min(1),
  table: sql`library_chapters`,
  write: (tx, id, value) =>
    writeChapterLessons(tx, { chapterId: id, lessonIds: collectionIds.parse(value) }),
});
