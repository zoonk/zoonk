import {
  type CourseLevel,
  type LibraryVisibility,
  type TransactionClient,
  matching,
  max,
  tables,
} from "@zoonk/db";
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
  if (lessons.length === 0) {
    return;
  }

  const taken = await tx.query.lessons.findMany({
    columns: { slug: true },
    where: { homeChapterId: chapterId },
  });

  const slugs = assignSlugs(
    lessons.map((lesson) => lesson.title),
    taken.map((lesson) => lesson.slug),
    "lesson",
  );

  const isPrivate = home.visibility === "private";

  await tx
    .insert(tables.skills)
    .values(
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

  await tx
    .insert(tables.lessons)
    .values(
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
        originalId: lesson.originalId,
        slug: slugs[index] ?? lesson.id,
        title: lesson.title,
      })),
    );

  await tx
    .insert(tables.lessonSkills)
    .values(lessons.map((lesson) => ({ lessonId: lesson.id, skillId: lesson.skillId })));

  for (const { written } of lessons) {
    if (written) {
      // oxlint-disable-next-line no-await-in-loop -- An interactive transaction runs one statement at a time.
      await applyLessonScreens(tx, written, context);
    }
  }
}

/** Its new lessons and the ones it takes in, in the order whoever added it gave them. */
function listChapterIds({ lessons, picked = [] }: ChapterRow): string[] {
  return picked
    .toSorted((one, other) => one.position - other.position)
    .reduce(
      (ids, { id, position }) => ids.toSpliced(position, 0, id),
      lessons.map((lesson) => lesson.id),
    );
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
  if (chapters.length === 0) {
    return;
  }

  const [taken, [last]] = [
    await tx.query.chapters.findMany({
      columns: { slug: true },
      where: { homeCourseId: courseId },
    }),
    await tx
      .select({ position: max(tables.courseChapters.position) })
      .from(tables.courseChapters)
      .where(matching.courseChapters({ courseId, level: home.level })),
  ];

  const slugs = assignSlugs(
    chapters.map((chapter) => chapter.title),
    taken.map((chapter) => chapter.slug),
    "chapter",
  );

  const start = (last?.position ?? -1) + 1;

  await tx
    .insert(tables.chapters)
    .values(
      chapters.map((chapter, index) => ({
        ...companyProvenance(context),
        ...sharedRowData(home),
        description: chapter.description,
        homeCourseId: courseId,
        id: chapter.id,
        identityKey: keyOf(home, `chapter:${chapter.id}`),
        normalizedTitle: normalizeString(chapter.title),
        originalId: chapter.originalId,
        outlineStatus: "completed" as const,
        slug: slugs[index] ?? chapter.id,
        title: chapter.title,
      })),
    );

  await tx
    .insert(tables.courseChapters)
    .values(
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
      lessonIds: listChapterIds(chapter),
    });
  }
}
