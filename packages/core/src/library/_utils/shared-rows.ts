import "server-only";
import { asc, db } from "@zoonk/db";

/** Use for shared-row cache arguments so equivalent id sets share a cache entry. */
export function toIdKey(ids: Iterable<string | null | undefined>): string[] {
  return [...new Set([...ids].filter((id): id is string => Boolean(id)))].toSorted();
}

export async function getLessonSkillRows(lessonIds: string[]) {
  "use cache";

  if (lessonIds.length === 0) {
    return [];
  }

  return db.query.lessonSkills.findMany({
    columns: { lessonId: true, skillId: true },
    orderBy: (row) => [asc(row.createdAt), asc(row.skillId)],
    where: { lessonId: { in: [...lessonIds] } },
  });
}

export async function getLessonHomeChapterRows(lessonIds: string[]) {
  "use cache";

  if (lessonIds.length === 0) {
    return [];
  }

  return db.query.lessons.findMany({
    columns: { homeChapterId: true, id: true },
    where: { id: { in: [...lessonIds] } },
  });
}

export async function getChapterSkillRows(chapterIds: string[]) {
  "use cache";

  if (chapterIds.length === 0) {
    return [];
  }

  return db.query.chapterSkills.findMany({
    columns: { chapterId: true, skillId: true },
    orderBy: (row) => [asc(row.createdAt), asc(row.skillId)],
    where: { chapterId: { in: [...chapterIds] } },
  });
}

export type LessonSkillRow = Awaited<ReturnType<typeof getLessonSkillRows>>[number];

export async function getSkillPrerequisiteRows(skillIds: string[]) {
  "use cache";

  if (skillIds.length === 0) {
    return [];
  }

  return db.query.skillPrerequisites.findMany({
    columns: { prerequisiteId: true, skillId: true },
    orderBy: { prerequisiteId: "asc" },
    where: { prerequisiteId: { in: [...skillIds] }, skillId: { in: [...skillIds] } },
  });
}

/** What these skills lean on that isn't one of them: what somebody should bring from before. */
// copied-on-purpose: a cached read is a whole query of its own, and these two ask opposite things: the links inside the set, and the ones that come into it.
export async function getSkillsBefore(skillIds: string[]) {
  "use cache";

  if (skillIds.length === 0) {
    return [];
  }

  return db.query.skillPrerequisites.findMany({
    columns: { prerequisiteId: true, skillId: true },
    orderBy: (row) => [asc(row.createdAt), asc(row.prerequisiteId)],
    where: {
      prerequisite: { visibility: "public" },
      prerequisiteId: { notIn: [...skillIds] },
      skillId: { in: [...skillIds] },
    },
  });
}

/** What a lesson is called and how long it takes, for a list of them. */
export async function getLessonNameRows(lessonIds: string[]) {
  "use cache";

  if (lessonIds.length === 0) {
    return [];
  }

  return db.query.lessons.findMany({
    columns: { estimatedMinutes: true, id: true, title: true },
    where: { id: { in: [...lessonIds] } },
  });
}

export async function getSkillNameRows(skillIds: string[]) {
  "use cache";

  if (skillIds.length === 0) {
    return [];
  }

  return db.query.skills.findMany({
    columns: { id: true, name: true },
    where: { id: { in: [...skillIds] } },
  });
}

export async function getSkillLevelRows(skillIds: string[]) {
  "use cache";

  if (skillIds.length === 0) {
    return [];
  }

  return db.query.skills.findMany({
    columns: { cefrLevel: true, id: true, level: true },
    where: { id: { in: [...skillIds] } },
  });
}

export async function getChapterTitleRows(chapterIds: string[]) {
  "use cache";

  if (chapterIds.length === 0) {
    return [];
  }

  return db.query.chapters.findMany({
    columns: { id: true, title: true },
    where: { id: { in: [...chapterIds] } },
  });
}

export async function getCourseCardRows(courseIds: string[]) {
  "use cache";

  if (courseIds.length === 0) {
    return [];
  }

  return db.query.courses.findMany({
    columns: { id: true, imageUrl: true, title: true },
    where: { id: { in: [...courseIds] } },
  });
}
