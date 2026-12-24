import "server-only";
import { prisma } from "@zoonk/db";

/** Use for shared-row cache arguments so equivalent id sets share a cache entry. */
export function toIdKey(ids: Iterable<string | null | undefined>): string[] {
  return [...new Set([...ids].filter((id): id is string => Boolean(id)))].toSorted();
}

export async function getLessonSkillRows(lessonIds: string[]) {
  "use cache";

  if (lessonIds.length === 0) {
    return [];
  }

  return prisma.lessonSkill.findMany({
    orderBy: [{ createdAt: "asc" }, { skillId: "asc" }],
    select: { lessonId: true, skillId: true },
    where: { lessonId: { in: lessonIds } },
  });
}

export async function getLessonHomeChapterRows(lessonIds: string[]) {
  "use cache";

  if (lessonIds.length === 0) {
    return [];
  }

  return prisma.lesson.findMany({
    select: { homeChapterId: true, id: true },
    where: { id: { in: lessonIds } },
  });
}

export async function getChapterSkillRows(chapterIds: string[]) {
  "use cache";

  if (chapterIds.length === 0) {
    return [];
  }

  return prisma.chapterSkill.findMany({
    orderBy: [{ createdAt: "asc" }, { skillId: "asc" }],
    select: { chapterId: true, skillId: true },
    where: { chapterId: { in: chapterIds } },
  });
}

export type LessonSkillRow = Awaited<ReturnType<typeof getLessonSkillRows>>[number];

export async function getSkillPrerequisiteRows(skillIds: string[]) {
  "use cache";

  if (skillIds.length === 0) {
    return [];
  }

  return prisma.skillPrerequisite.findMany({
    select: { prerequisiteId: true, skillId: true },
    where: { prerequisiteId: { in: skillIds }, skillId: { in: skillIds } },
  });
}

/** What these skills lean on that isn't one of them: what somebody should bring from before. */
export async function getSkillsBefore(skillIds: string[]) {
  "use cache";

  if (skillIds.length === 0) {
    return [];
  }

  return prisma.skillPrerequisite.findMany({
    orderBy: [{ createdAt: "asc" }, { prerequisiteId: "asc" }],
    select: { prerequisiteId: true, skillId: true },
    where: {
      prerequisite: { visibility: "public" },
      prerequisiteId: { notIn: skillIds },
      skillId: { in: skillIds },
    },
  });
}

/** What a lesson is called and how long it takes, for a list of them. */
export async function getLessonNameRows(lessonIds: string[]) {
  "use cache";

  if (lessonIds.length === 0) {
    return [];
  }

  return prisma.lesson.findMany({
    select: { estimatedMinutes: true, id: true, title: true },
    where: { id: { in: lessonIds } },
  });
}

export async function getSkillNameRows(skillIds: string[]) {
  "use cache";

  if (skillIds.length === 0) {
    return [];
  }

  return prisma.skill.findMany({
    select: { id: true, name: true },
    where: { id: { in: skillIds } },
  });
}

export async function getSkillLevelRows(skillIds: string[]) {
  "use cache";

  if (skillIds.length === 0) {
    return [];
  }

  return prisma.skill.findMany({
    select: { cefrLevel: true, id: true, level: true },
    where: { id: { in: skillIds } },
  });
}

export async function getChapterTitleRows(chapterIds: string[]) {
  "use cache";

  if (chapterIds.length === 0) {
    return [];
  }

  return prisma.chapter.findMany({
    select: { id: true, title: true },
    where: { id: { in: chapterIds } },
  });
}

export async function getCourseCardRows(courseIds: string[]) {
  "use cache";

  if (courseIds.length === 0) {
    return [];
  }

  return prisma.course.findMany({
    select: { id: true, imageUrl: true, title: true },
    where: { id: { in: courseIds } },
  });
}
