import "server-only";
import { db } from "@zoonk/db";
import { uniqueBy } from "@zoonk/utils/unique-by";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { type NamedSkill, loadKnownSkillIds } from "./prerequisite-chain";

type ChapterGapSkills = { id: string; skills: NamedSkill[]; title: string };

const SKILLS = {
  columns: {},
  orderBy: { createdAt: "asc" },
  with: { skill: { columns: { id: true, mergedIntoId: true, name: true } } },
} as const;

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
    skills: uniqueBy(
      [
        ...chapter.goalSkills.map((row) => row.skill),
        ...chapter.lessons.flatMap((row) =>
          row.lesson.skills.map((lessonSkill) => lessonSkill.skill),
        ),
      ],
      (skill) => skill.id,
    ).filter((skill) => skill.mergedIntoId === null && !excluded.has(skill.id)),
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
