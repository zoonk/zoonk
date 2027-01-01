import { type Filter, type TransactionClient } from "@zoonk/db";
import { z } from "zod";
import { onPageOf } from "../../brands/lessons/_utils/page-course-where";
import { PAGE_LESSON_LIMITS } from "../../brands/lessons/page-lesson-limits";
import {
  type LessonFields,
  type LessonRow,
  outlineTitle,
  rowsNamedInLesson,
} from "./company-outline-fields";
import { idSchema } from "./fix-handler";
import { writtenScreensFields } from "./lesson-screens/schema";
import { describeLesson } from "./page-course";

const MAX_CHAPTER_LESSONS = 40;

export const pageTitle = outlineTitle.max(PAGE_LESSON_LIMITS.title);

const sayAgain = (what: string) =>
  idSchema
    .optional()
    .meta({
      description: `In another language's course: the ${what} of the original this one says`,
    });

export const pageLessonFields = z.strictObject({
  originalId: sayAgain("lesson"),
  screens: writtenScreensFields.screens,
  title: pageTitle,
});

const pickedLessonFields = z.strictObject({
  id: idSchema.meta({ description: "A lesson the page has already, which stays there too" }),
});

export const pageChapterFields = z.strictObject({
  lessons: z.array(z.union([pickedLessonFields, pageLessonFields])).max(MAX_CHAPTER_LESSONS),
  originalId: sayAgain("chapter"),
  title: pageTitle,
});

export type PageChapterFields = z.infer<typeof pageChapterFields>;

/** Every row a chapter points at. */
export function rowsNamedInPageChapter({ lessons, originalId }: PageChapterFields) {
  return [
    originalId,
    lessons.map((lesson) =>
      "id" in lesson ? lesson.id : [lesson.originalId, rowsNamedInLesson(lesson)],
    ),
  ];
}

export const listPicked = ({ lessons }: Pick<PageChapterFields, "lessons">) =>
  lessons.flatMap((lesson, position) => ("id" in lesson ? [{ id: lesson.id, position }] : []));

export function toPageLesson({
  originalId,
  screens,
  title,
}: z.infer<typeof pageLessonFields>): LessonFields {
  return {
    description: describeLesson(screens ?? []) || title,
    ...(originalId && { originalId }),
    ...(screens && { screens }),
    title,
  };
}

/** Nobody reads what a page's chapter covers, so its name says that too. */
export function toPageChapter(chapter: PageChapterFields) {
  const { lessons, originalId, title } = chapter;
  const picked = listPicked(chapter);

  return {
    description: title,
    lessons: lessons.flatMap((lesson) => ("id" in lesson ? [] : [toPageLesson(lesson)])),
    ...(originalId && { originalId }),
    ...(picked.length > 0 && { picked }),
    title,
  };
}

/** The other way around, to prepare again what was stored. */
export function toPageChapterFields({
  lessons,
  originalId,
  picked = [],
  title,
  toFields,
}: {
  lessons: readonly LessonRow[];
  originalId?: string;
  picked?: readonly { id: string; position: number }[];
  title: string;
  toFields: (row: LessonRow) => LessonFields;
}): PageChapterFields {
  const written = lessons.map((row) => {
    const { screens } = toFields(row);

    return {
      ...(row.originalId && { originalId: row.originalId }),
      ...(screens && { screens }),
      title: row.title,
    };
  });

  return {
    lessons: picked
      .toSorted((one, other) => one.position - other.position)
      .reduce<PageChapterFields["lessons"]>(
        (all, { id, position }) => all.toSpliced(position, 0, { id }),
        written,
      ),
    ...(originalId && { originalId }),
    title,
  };
}

/** Why a course can't take in these lessons, which have to be the page's, in the course's language. */
export async function pickProblem(
  db: TransactionClient,
  {
    inCourse = [],
    language,
    lessonIds,
    organizationId,
  }: {
    /** What the course has already. */
    inCourse?: readonly string[];
    language: string;
    lessonIds: readonly string[];
    organizationId: string;
  },
): Promise<string | null> {
  const again = lessonIds.find(
    (id, index) => lessonIds.indexOf(id) !== index || inCourse.includes(id),
  );

  if (again) {
    return `Lesson ${again} is in this course already.`;
  }

  if (lessonIds.length === 0) {
    return null;
  }

  const found = await db.query.lessons.findMany({
    columns: { id: true },
    where: {
      chapters: { chapter: { courses: { course: onPageOf(organizationId) } } },
      id: { in: [...lessonIds] },
      language,
      ownerId: { isNull: true },
      visibility: "public",
    },
  });

  const missing = lessonIds.find((id) => !found.some((row) => row.id === id));
  return missing ? `Your page has no lesson ${missing} in ${language}.` : null;
}

const LESSONS = {
  columns: { chapterId: true },
  with: {
    chapter: {
      columns: {},
      with: {
        lessons: {
          columns: { lessonId: true },
          with: {
            lesson: {
              columns: { contentStatus: true },
              with: {
                translations: {
                  columns: { language: true },
                  where: {
                    chapters: {
                      chapter: { courses: { course: { archivedAt: { isNull: true } } } },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
} as const;

/** A course of the page as something is added to it, or null for one that isn't the page's. */
export async function findPageCourse(db: TransactionClient, course: Filter<"courses">) {
  const place = await db.query.academyCourses.findFirst({
    where: { course: { ...course, archivedAt: { isNull: true } } },
    with: {
      course: { columns: {}, with: { courseChapters: LESSONS } },
      original: { with: { course: { columns: {}, with: { courseChapters: LESSONS } } } },
    },
  });

  if (!place) {
    return null;
  }

  const { language, original, position } = place;

  const listLessons = ({ courseChapters }: typeof place.course) =>
    courseChapters.flatMap(({ chapter }) => chapter.lessons);

  const lessonIds = listLessons(place.course).map(({ lessonId }) => lessonId);

  return {
    isAlone: position !== null && lessonIds.length === 1,
    kind: place.kind ?? original?.kind ?? "why",
    lessonIds,
    /** What a translation can still say: the original's chapters and lessons that aren't in its language. */
    original: original && {
      chapterIds: original.course.courseChapters.map(({ chapterId }) => chapterId),
      lessonIds: listLessons(original.course).flatMap(({ lesson, lessonId }) =>
        lesson.translations.some((row) => row.language === language) ? [] : [lessonId],
      ),
    },
  };
}

/** Why a part can't be added to a course of the page. A translation takes only what its original has. */
export function partProblem(
  { isAlone, original }: NonNullable<Awaited<ReturnType<typeof findPageCourse>>>,
  {
    chapterIds = [],
    lessonIds,
  }: { chapterIds?: readonly (string | undefined)[]; lessonIds: readonly (string | undefined)[] },
): string | null {
  if (isAlone) {
    return "That's a lesson by itself. Make a course with Course.create, and take the lesson in by its id.";
  }

  const named = [...chapterIds, ...lessonIds];

  if (!original) {
    return named.some((id) => id !== undefined)
      ? "originalId: only a course in another language says something again. Leave it out."
      : null;
  }

  const isSaid =
    chapterIds.every((id) => id !== undefined && original.chapterIds.includes(id)) &&
    lessonIds.every((id) => id !== undefined && original.lessonIds.includes(id)) &&
    new Set(named).size === named.length;

  return isSaid
    ? null
    : "originalId: this course follows its original, so name the chapter or lesson there that isn't in this language yet.";
}

const MIN_LESSONS = 2;

/**
 * Why these lessons can't leave these chapters: people who open a published course by its address
 * find a course there, so it keeps two.
 */
export async function leaveProblem(
  db: TransactionClient,
  { chapterIds, lessonIds }: { chapterIds: readonly string[]; lessonIds: readonly string[] },
): Promise<string | null> {
  if (chapterIds.length === 0 || lessonIds.length === 0) {
    return null;
  }

  const places = await db.query.academyCourses.findMany({
    columns: {},
    where: {
      course: {
        archivedAt: { isNull: true },
        courseChapters: { chapterId: { in: [...chapterIds] } },
      },
      originalId: { isNull: true },
      position: { isNotNull: true },
    },
    with: { course: { columns: {}, with: { courseChapters: LESSONS } } },
  });

  const isThin = places.some(({ course: { courseChapters } }) => {
    // Nobody finds one that isn't written yet.
    const left = courseChapters.flatMap(({ chapter, chapterId }) =>
      chapter.lessons.filter(
        ({ lesson, lessonId }) =>
          lesson.contentStatus === "completed" &&
          !(chapterIds.includes(chapterId) && lessonIds.includes(lessonId)),
      ),
    );

    return left.length < MIN_LESSONS;
  });

  return isThin ? "A course on the page keeps two lessons. Hide the course instead." : null;
}

/** Why a chapter of the page can't have these lessons. Null for a team's, which has its own rules. */
export async function chapterLessonsProblem(
  db: TransactionClient,
  {
    after,
    before,
    chapterId,
    language,
    organizationId,
  }: {
    after: readonly string[];
    before: readonly string[];
    chapterId: string;
    language: string;
    organizationId: string;
  },
): Promise<string | null> {
  const page = await findPageCourse(db, { courseChapters: { chapterId } });

  if (!page) {
    return after.length === 0 ? "A chapter keeps at least one lesson. Archive it instead." : null;
  }

  if (page.original) {
    return "A translation follows its original's lessons. Change them there.";
  }

  const added = after.filter((id) => !before.includes(id));

  return (
    (added.length > 0 ? partProblem(page, { lessonIds: [] }) : null) ??
    (await pickProblem(db, {
      inCourse: page.lessonIds,
      language,
      lessonIds: added,
      organizationId,
    })) ??
    leaveProblem(db, {
      chapterIds: [chapterId],
      lessonIds: before.filter((id) => !after.includes(id)),
    })
  );
}
