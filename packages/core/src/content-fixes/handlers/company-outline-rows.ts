import { type CourseLevel, type LibraryVisibility, type TransactionClient } from "@zoonk/db";
import { scopeCompanyKey } from "@zoonk/utils/identity-key";
import { normalizeString, pickAvailableSlug, toSlug } from "@zoonk/utils/string";
import { z } from "zod";
import { toLibraryAccess } from "../../library/_utils/library-rows";
import { COMPANY_WRITER } from "../../library/courses/whole-course";
import { placeChapterLessonsInTransaction } from "../../library/lessons/place-chapter-lessons";
import { type FixContext, idSchema } from "./fix-handler";
import { newRowIds } from "./new-row-ids";

const MAX_TITLE = 120;
const MAX_TEXT = 600;
const MAX_LESSONS = 10;
const LESSON_MINUTES = 5;

export const outlineTitle = z.string().trim().min(1).max(MAX_TITLE);
export const outlineText = z.string().trim().min(1).max(MAX_TEXT);

export const lessonFields = z.strictObject({
  canDo: outlineText.optional().meta({ description: "What someone can do after it" }),
  description: outlineText,
  title: outlineTitle,
});

export const chapterFields = z.strictObject({
  description: outlineText,
  lessons: z.array(lessonFields).min(1).max(MAX_LESSONS),
  title: outlineTitle,
});

export const lessonRow = lessonFields.extend({ id: idSchema, skillId: idSchema });
export const chapterRow = chapterFields.extend({
  id: idSchema,
  lessons: z.array(lessonRow).min(1),
});

type LessonFields = z.infer<typeof lessonFields>;
type LessonRow = z.infer<typeof lessonRow>;
type ChapterFields = z.infer<typeof chapterFields>;
type ChapterRow = z.infer<typeof chapterRow>;

export function toLessonFields({ id: _id, skillId: _skillId, ...lesson }: LessonRow): LessonFields {
  return lesson;
}

export function toChapterFields({ id: _id, lessons, ...chapter }: ChapterRow): ChapterFields {
  return { ...chapter, lessons: lessons.map((lesson) => toLessonFields(lesson)) };
}

/** Each lesson has a row and a skill of its own, both named here. */
export async function allocateLessons(
  db: TransactionClient,
  lessons: readonly LessonFields[],
): Promise<LessonRow[]> {
  const ids = await newRowIds(db, lessons.length * 2);

  return lessons.map((lesson, index) => ({
    ...lesson,
    id: idSchema.parse(ids[index * 2]),
    skillId: idSchema.parse(ids[index * 2 + 1]),
  }));
}

export async function allocateChapters(
  db: TransactionClient,
  chapters: readonly ChapterFields[],
): Promise<ChapterRow[]> {
  const [ids, lessons] = await Promise.all([
    newRowIds(db, chapters.length),
    allocateLessons(
      db,
      chapters.flatMap((chapter) => chapter.lessons),
    ),
  ]);

  const starts = chapters.map((_, index) =>
    chapters.slice(0, index).reduce((count, chapter) => count + chapter.lessons.length, 0),
  );

  return chapters.map((chapter, index) => ({
    ...chapter,
    id: idSchema.parse(ids[index]),
    lessons: lessons.slice(starts[index], (starts[index] ?? 0) + chapter.lessons.length),
  }));
}

type Home = {
  language: string;
  level: CourseLevel;
  organizationId: string;
  targetLanguage: string | null;
  visibility: LibraryVisibility;
};

function sharedRowData({ language, level, organizationId, targetLanguage, visibility }: Home) {
  return {
    ...toLibraryAccess({
      contentOwner: { organizationId, teamOnly: visibility === "private" },
      ownerId: null,
    }),
    language,
    level,
    targetLanguage,
  };
}

export function companyProvenance({ fixId, now }: FixContext) {
  return { generatedAt: now, model: COMPANY_WRITER, promptVersion: "create", runId: fixId };
}

function keyOf(home: Home, key: string): string {
  return scopeCompanyKey({
    key,
    organizationId: home.organizationId,
    teamOnly: home.visibility === "private",
  });
}

function assignSlugs(titles: readonly string[], taken: readonly string[], fallback: string) {
  const used = [...taken];

  return titles.map((name) => {
    const slug = pickAvailableSlug({ base: toSlug(name) || fallback, taken: used });
    used.push(slug);
    return slug;
  });
}

/** The lessons wait to be written, as an outline's do: the first person who reaches one starts it. */
export async function insertLessons(
  tx: TransactionClient,
  {
    chapterId,
    context,
    home,
    lessons,
  }: { chapterId: string; context: FixContext; home: Home; lessons: readonly LessonRow[] },
): Promise<void> {
  const taken = await tx.lesson.findMany({
    select: { slug: true },
    where: { homeChapterId: chapterId },
  });

  const slugs = assignSlugs(
    lessons.map((lesson) => lesson.title),
    taken.map((lesson) => lesson.slug),
    "lesson",
  );

  const isPrivate = home.visibility === "private";

  await tx.skill.createMany({
    data: lessons.map((lesson) => ({
      ...companyProvenance(context),
      description: lesson.canDo ?? lesson.description,
      id: lesson.skillId,
      identityKey: keyOf(home, `skill:${lesson.skillId}`),
      language: home.language,
      level: home.level,
      name: lesson.title,
      normalizedName: normalizeString(lesson.title),
      organizationId: isPrivate ? home.organizationId : null,
      targetLanguage: home.targetLanguage,
      visibility: home.visibility,
    })),
  });

  await tx.lesson.createMany({
    data: lessons.map((lesson, index) => ({
      ...companyProvenance(context),
      ...sharedRowData(home),
      canDo: lesson.canDo,
      description: lesson.description,
      estimatedMinutes: LESSON_MINUTES,
      homeChapterId: chapterId,
      id: lesson.id,
      identityKey: keyOf(home, `lesson:${lesson.id}`),
      normalizedTitle: normalizeString(lesson.title),
      slug: slugs[index] ?? lesson.id,
      title: lesson.title,
    })),
  });

  await tx.lessonSkill.createMany({
    data: lessons.map((lesson) => ({ lessonId: lesson.id, skillId: lesson.skillId })),
  });
}

export async function insertChapters(
  tx: TransactionClient,
  {
    chapters,
    context,
    courseId,
    home,
  }: { chapters: readonly ChapterRow[]; context: FixContext; courseId: string; home: Home },
): Promise<void> {
  const [taken, last] = [
    await tx.chapter.findMany({ select: { slug: true }, where: { homeCourseId: courseId } }),
    await tx.courseChapter.aggregate({
      _max: { position: true },
      where: { courseId, level: home.level },
    }),
  ];

  const slugs = assignSlugs(
    chapters.map((chapter) => chapter.title),
    taken.map((chapter) => chapter.slug),
    "chapter",
  );

  const start = (last._max.position ?? -1) + 1;

  await tx.chapter.createMany({
    data: chapters.map((chapter, index) => ({
      ...companyProvenance(context),
      ...sharedRowData(home),
      description: chapter.description,
      homeCourseId: courseId,
      id: chapter.id,
      identityKey: keyOf(home, `chapter:${chapter.id}`),
      normalizedTitle: normalizeString(chapter.title),
      outlineStatus: "completed" as const,
      slug: slugs[index] ?? chapter.id,
      title: chapter.title,
    })),
  });

  await tx.courseChapter.createMany({
    data: chapters.map((chapter, index) => ({
      chapterId: chapter.id,
      courseId,
      level: home.level,
      position: start + index,
    })),
  });

  for (const chapter of chapters) {
    // oxlint-disable-next-line no-await-in-loop -- An interactive transaction runs one statement at a time.
    await insertLessons(tx, { chapterId: chapter.id, context, home, lessons: chapter.lessons });

    // oxlint-disable-next-line no-await-in-loop -- As above.
    await placeChapterLessonsInTransaction(tx, {
      chapterId: chapter.id,
      lessonIds: chapter.lessons.map((lesson) => lesson.id),
    });
  }
}
