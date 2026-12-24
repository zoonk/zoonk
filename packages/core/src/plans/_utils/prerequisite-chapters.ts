import "server-only";
import { and, prisma, related } from "@zoonk/db";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { type NamedSkill, loadKnownSkillIds } from "./prerequisite-chain";

type ChapterGapSkills = { id: string; skills: NamedSkill[]; title: string };

const SKILL_COLUMNS = ["id", "mergedIntoId", "name"] as const;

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

  const chapters = await prisma.orm.public.Chapter.where((chapter) =>
    and(chapter.id.in([...chapterIds]), visible(chapter)),
  )
    .select("id", "title")
    .include("goalSkills", (tags) =>
      tags
        .orderBy((tag) => tag.createdAt.asc())
        .select("skillId")
        .include("skill", (skills) => skills.select(...SKILL_COLUMNS)),
    )
    .include("lessons", (entries) =>
      entries
        .where((entry) => entry.lesson.some(visible))
        .orderBy((entry) => entry.position.asc())
        .select("lessonId")
        .include("lesson", (lessons) =>
          lessons.select("id").include("skills", (tags) =>
            tags
              .orderBy((tag) => tag.createdAt.asc())
              .select("skillId")
              .include("skill", (skills) => skills.select(...SKILL_COLUMNS)),
          ),
        ),
    )
    .all();

  const excluded = new Set(excludedIds);

  const candidates = chapters.map((chapter) => ({
    id: chapter.id,
    skills: uniqueSkills([
      ...chapter.goalSkills.map((tag) => related(tag.skill)),
      ...chapter.lessons.flatMap((row) =>
        related(row.lesson).skills.map((tag) => related(tag.skill)),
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
