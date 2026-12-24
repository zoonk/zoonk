import "server-only";
import { and, prisma } from "@zoonk/db";

/** Use for shared-row cache arguments so equivalent id sets share a cache entry. */
export function toIdKey(ids: Iterable<string | null | undefined>): string[] {
  return [...new Set([...ids].filter((id): id is string => Boolean(id)))].toSorted();
}

export async function getLessonSkillRows(lessonIds: string[]) {
  "use cache";

  if (lessonIds.length === 0) {
    return [];
  }

  return prisma.orm.public.LessonSkill.where((row) => row.lessonId.in(lessonIds))
    .orderBy([(row) => row.createdAt.asc(), (row) => row.skillId.asc()])
    .select("lessonId", "skillId")
    .all();
}

export async function getLessonHomeChapterRows(lessonIds: string[]) {
  "use cache";

  if (lessonIds.length === 0) {
    return [];
  }

  return prisma.orm.public.Lesson.where((row) => row.id.in(lessonIds))
    .select("homeChapterId", "id")
    .all();
}

export async function getChapterSkillRows(chapterIds: string[]) {
  "use cache";

  if (chapterIds.length === 0) {
    return [];
  }

  return prisma.orm.public.ChapterSkill.where((row) => row.chapterId.in(chapterIds))
    .orderBy([(row) => row.createdAt.asc(), (row) => row.skillId.asc()])
    .select("chapterId", "skillId")
    .all();
}

export type LessonSkillRow = Awaited<ReturnType<typeof getLessonSkillRows>>[number];

export async function getSkillPrerequisiteRows(skillIds: string[]) {
  "use cache";

  if (skillIds.length === 0) {
    return [];
  }

  return prisma.orm.public.SkillPrerequisite.where((row) =>
    and(row.prerequisiteId.in(skillIds), row.skillId.in(skillIds)),
  )
    .select("prerequisiteId", "skillId")
    .all();
}

export async function getSkillLevelRows(skillIds: string[]) {
  "use cache";

  if (skillIds.length === 0) {
    return [];
  }

  return prisma.orm.public.Skill.where((row) => row.id.in(skillIds))
    .select("cefrLevel", "id", "level")
    .all();
}

export async function getChapterTitleRows(chapterIds: string[]) {
  "use cache";

  if (chapterIds.length === 0) {
    return [];
  }

  return prisma.orm.public.Chapter.where((row) => row.id.in(chapterIds))
    .select("id", "title")
    .all();
}

export async function getCourseCardRows(courseIds: string[]) {
  "use cache";

  if (courseIds.length === 0) {
    return [];
  }

  return prisma.orm.public.Course.where((row) => row.id.in(courseIds))
    .select("id", "imageUrl", "title")
    .all();
}
