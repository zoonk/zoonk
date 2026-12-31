import { type TransactionClient, asc } from "@zoonk/db";
import { z } from "zod";
import { placeChapterLessonsInTransaction } from "../../library/lessons/place-chapter-lessons";
import { isPrivateTo } from "../_utils/fix-scope";
import { PRIVATE_CONTENT } from "../_utils/resolved-change";
import { collectionHandler, collectionIds, sharedProblem } from "./collection-handler";
import { idSchema } from "./fix-handler";
import { writeCourseChapters } from "./structure-placements";

const outlineSchema = z
  .array(z.strictObject({ chapterId: idSchema, lessonIds: collectionIds }))
  .min(1);

export type CourseOutline = z.infer<typeof outlineSchema>;

async function readOutline(db: TransactionClient, courseId: string) {
  const rows = await db.query.courseChapters.findMany({
    orderBy: (row) => [asc(row.level), asc(row.position)],
    where: { courseId },
    with: { chapter: { with: { lessons: { orderBy: { position: "asc" } } } } },
  });

  return rows.map(({ area, chapter, chapterId, level }) => ({
    area,
    chapter,
    chapterId,
    lessonIds: chapter.lessons.map(({ lessonId }) => lessonId),
    level,
  }));
}

const sortIds = (ids: readonly string[]) => ids.toSorted().join(",");

/** The same chapters and lessons, each lesson once: this moves what's there and nothing else. */
function isSameContent(before: CourseOutline, after: CourseOutline): boolean {
  const chapters = (outline: CourseOutline) => sortIds(outline.map(({ chapterId }) => chapterId));
  const lessons = (outline: CourseOutline) => sortIds(outline.flatMap((row) => row.lessonIds));
  return chapters(before) === chapters(after) && lessons(before) === lessons(after);
}

/** Puts a company's course in order in one go, since a lesson that moves leaves one chapter for another. */
export const courseOutline = collectionHandler({
  audience: "company",
  load: async (db, id, value, scope) => {
    const after = outlineSchema.parse(value);

    const course = await db.query.courses.findFirst({
      where: { id },
      with: { academyCourse: { columns: { originalId: true } } },
    });

    if (!course) {
      return;
    }

    const rows = await readOutline(db, id);
    const lessonIds = rows.flatMap((row) => row.lessonIds);

    const lessons =
      lessonIds.length > 0
        ? await db.query.lessons.findMany({ where: { id: { in: lessonIds } } })
        : [];

    const before = rows.map((row) => ({ chapterId: row.chapterId, lessonIds: row.lessonIds }));

    const problems = [
      isPrivateTo(scope, { ownerId: course.userId, visibility: course.visibility }) &&
        PRIVATE_CONTENT,
      course.academyCourse?.originalId &&
        `A translation follows its original's order. Name that one: ${course.academyCourse.originalId}.`,
      !isSameContent(before, after) &&
        "Name every chapter of the course once, and between them every lesson it has.",
      // A team's course can hold a chapter everyone reads, where nothing of the team's may move.
      ...rows.map(({ chapter, chapterId }) => {
        const next = after.find((row) => row.chapterId === chapterId);
        return next && sharedProblem(chapter, lessons, next.lessonIds, scope);
      }),
      course.visibility === "private" &&
        after.some((row) => row.lessonIds.length === 0) &&
        "A chapter keeps at least one lesson. Archive the chapter instead.",
    ];

    return {
      before,
      problem: problems.find((problem) => typeof problem === "string"),
      roots: { chapterIds: rows.map(({ chapterId }) => chapterId), courseIds: [id] },
      unit: { id, kind: "course" },
    };
  },
  model: "Course",
  op: "setOutline",
  rules:
    "setOutline: [{ chapterId, lessonIds }, …], every chapter of the course in its new order, each with its lessons in theirs. A lesson moves by standing in another chapter. It adds and removes nothing.",
  schema: outlineSchema,
  table: "courses",
  write: async (tx, id, value) => {
    const after = outlineSchema.parse(value);
    const rows = await readOutline(tx, id);

    for (const { chapterId, lessonIds } of after) {
      // oxlint-disable-next-line no-await-in-loop -- An interactive transaction runs one statement at a time.
      await placeChapterLessonsInTransaction(tx, { chapterId, lessonIds });
    }

    await writeCourseChapters(tx, {
      chapters: after.flatMap(({ chapterId }) => {
        const row = rows.find((each) => each.chapterId === chapterId);
        return row ? [{ area: row.area, chapterId, level: row.level }] : [];
      }),
      courseId: id,
    });
  },
});
