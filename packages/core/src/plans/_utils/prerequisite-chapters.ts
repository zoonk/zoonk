import "server-only";
import { db } from "@zoonk/db";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { type NamedSkill, loadKnownSkillIds } from "./prerequisite-chain";

type ChapterGapSkills = { id: string; skills: NamedSkill[]; title: string };

const SKILLS = {
  columns: {},
  orderBy: { createdAt: "asc" },
  with: { skill: { columns: { id: true, mergedIntoId: true, name: true } } },
} as const;

type SkillRow = { id: string; mergedIntoId: string | null; name: string };

function uniqueSkills(skills: readonly SkillRow[]): SkillRow[] {
  return skills.filter(
    (skill, index) => skills.findIndex((other) => other.id === skill.id) === index,
  );
}

export async function loadChapterGapSkills({
  chapterIds,
  excludedIds,
  userId,
}: {
  chapterIds: readonly string[];
  excludedIds: readonly string[];
  userId: string;
}): Promise<Map<string, ChapterGapSkills>> {
  const visible = libraryRowsVisibleTo(userId);

  const chapters = await db.query.chapters.findMany({
    columns: { id: true, title: true },
    where: { id: { in: [...chapterIds] }, ...visible },
    with: {
      goalSkills: SKILLS,
      lessons: {
        columns: {},
        orderBy: { position: "asc" },
        where: { lesson: visible },
        with: { lesson: { columns: {}, with: { skills: SKILLS } } },
      },
    },
  });

  const excluded = new Set(excludedIds);

  const candidates = chapters.map((chapter) => ({
    id: chapter.id,
    skills: uniqueSkills([
      ...chapter.goalSkills.map((row) => row.skill),
      ...chapter.lessons.flatMap((row) =>
        row.lesson.skills.map((lessonSkill) => lessonSkill.skill),
      ),
    ]).filter((skill) => skill.mergedIntoId === null && !excluded.has(skill.id)),
    title: chapter.title,
  }));

  const known = await loadKnownSkillIds({
    skillIds: candidates.flatMap((chapter) => chapter.skills.map((skill) => skill.id)),
    userId,
  });

  return new Map(
    candidates.map((chapter) => [
      chapter.id,
      {
        id: chapter.id,
        skills: chapter.skills
          .filter((skill) => !known.has(skill.id))
          .map((skill) => ({ id: skill.id, name: skill.name })),
        title: chapter.title,
      },
    ]),
  );
}
