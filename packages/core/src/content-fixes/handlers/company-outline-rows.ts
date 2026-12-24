import { type CourseLevel, type LibraryVisibility, type TransactionClient } from "@zoonk/db";
import { scopeCompanyKey } from "@zoonk/utils/identity-key";
import { normalizeString, pickAvailableSlug, toSlug } from "@zoonk/utils/string";
import { toLibraryAccess } from "../../library/_utils/library-rows";
import { COMPANY_WRITER } from "../../library/courses/whole-course";
import { placeChapterLessonsInTransaction } from "../../library/lessons/place-chapter-lessons";
import { type ChapterRow, type LessonRow } from "./company-outline-fields";
import { type FixContext } from "./fix-handler";
import { applyLessonScreens } from "./lesson-screens/apply";

const LESSON_MINUTES = 5;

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

/** One sent without screens waits to be written: the first person who reaches it starts that. */
export async function insertLessons(
  tx: TransactionClient,
  {
    chapterId,
    context,
    home,
    lessons,
  }: { chapterId: string; context: FixContext; home: Home; lessons: readonly LessonRow[] },
): Promise<void> {
  const taken = await tx.orm.public.Lesson.where({ homeChapterId: chapterId }).select("slug").all();

  const slugs = assignSlugs(
    lessons.map((lesson) => lesson.title),
    taken.map((lesson) => lesson.slug),
    "lesson",
  );

  const isPrivate = home.visibility === "private";

  await tx.orm.public.Skill.createAndCount(
    lessons.map((lesson) => ({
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
  );

  await tx.orm.public.Lesson.createAndCount(
    lessons.map((lesson, index) => ({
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
  );

  await tx.orm.public.LessonSkill.createAndCount(
    lessons.map((lesson) => ({ lessonId: lesson.id, skillId: lesson.skillId })),
  );

  for (const { written } of lessons) {
    if (written) {
      // oxlint-disable-next-line no-await-in-loop -- An interactive transaction runs one statement at a time.
      await applyLessonScreens(tx, written, context);
    }
  }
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
    await tx.orm.public.Chapter.where({ homeCourseId: courseId }).select("slug").all(),
    await tx.orm.public.CourseChapter.where({ courseId, level: home.level }).aggregate((rows) => ({
      position: rows.max("position"),
    })),
  ];

  const slugs = assignSlugs(
    chapters.map((chapter) => chapter.title),
    taken.map((chapter) => chapter.slug),
    "chapter",
  );

  const start = (last.position ?? -1) + 1;

  await tx.orm.public.Chapter.createAndCount(
    chapters.map((chapter, index) => ({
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
  );

  await tx.orm.public.CourseChapter.createAndCount(
    chapters.map((chapter, index) => ({
      chapterId: chapter.id,
      courseId,
      level: home.level,
      position: start + index,
    })),
  );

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
