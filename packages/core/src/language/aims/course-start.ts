import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { type CefrLevel } from "@zoonk/utils/cefr";
import { isLevelUnfinished } from "../../library/courses/course-levels";
import { AIM_BANDS, countPassedChapters } from "./language-bands";

const BAND = AIM_BANDS.A2;

const SKILL_LEVELS = {
  columns: { skillId: true },
  with: { skill: { columns: { cefrLevel: true } } },
} as const;

function readLevels(tags: readonly { skill: { cefrLevel: CefrLevel | null } }[]): CefrLevel[] {
  return tags.flatMap(({ skill }) => skill.cefrLevel ?? []);
}

type Search = { client?: TransactionClient; courseId: string };

type LeveledChapter = { chapterId: string; levels: CefrLevel[]; skillIds: string[] };

/**
 * The course's beginner chapters in order, each with the levels of its own situations. One outlined
 * for nobody's goal has none, so its lessons' say it.
 */
export async function loadBeginnerChapters({
  client = db,
  courseId,
}: Search): Promise<LeveledChapter[]> {
  const placements = await client.query.courseChapters.findMany({
    columns: { chapterId: true },
    orderBy: { position: "asc" },
    where: { courseId, level: BAND },
    with: {
      chapter: {
        columns: {},
        with: {
          goalSkills: SKILL_LEVELS,
          lessons: {
            columns: {},
            with: { lesson: { columns: {}, with: { skills: SKILL_LEVELS } } },
          },
        },
      },
    },
  });

  return placements.map(({ chapter, chapterId }) => {
    const taught = chapter.lessons.flatMap(({ lesson }) => lesson.skills);
    const levels = readLevels(chapter.goalSkills);

    return {
      chapterId,
      levels: levels.length > 0 ? levels : readLevels(taught),
      skillIds: [...new Set([...chapter.goalSkills, ...taught].map((tag) => tag.skillId))],
    };
  });
}

/**
 * How many of a course's beginner chapters a learner past A1 passes over. Null while it has too few
 * of them to say, such as only the one an earlier learner's first lesson needed.
 */
export function countCourseStart(
  chapters: readonly Pick<LeveledChapter, "levels">[],
): number | null {
  return isLevelUnfinished({ chapters: chapters.length, level: BAND })
    ? null
    : countPassedChapters(chapters.map(({ levels }) => levels));
}

/**
 * The course's beginner chapters, and which of them a learner past A1 passes over: the one answer
 * their first lesson and their plan both start from. Empty while the course has too few to say.
 */
export async function loadStartChapters(
  search: Search,
): Promise<(LeveledChapter & { passed: boolean })[]> {
  const chapters = await loadBeginnerChapters(search);
  const start = countCourseStart(chapters);

  return start === null
    ? []
    : chapters.map((chapter, index) => ({ ...chapter, passed: index < start }));
}
