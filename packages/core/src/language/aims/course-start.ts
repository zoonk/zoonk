import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { type CefrLevel } from "@zoonk/utils/cefr";
import { getBandRank } from "../../learner/placement/placement-graph";
import { isLevelUnfinished } from "../../library/courses/course-levels";
import { type LanguageStart } from "./language-aims";
import { AIM_BANDS, countPassedChapters } from "./language-bands";

const BAND = AIM_BANDS.A2;

const SKILL_LEVELS = { columns: {}, with: { skill: { columns: { cefrLevel: true } } } } as const;

function readLevels(tags: readonly { skill: { cefrLevel: CefrLevel | null } }[]): CefrLevel[] {
  return tags.flatMap(({ skill }) => skill.cefrLevel ?? []);
}

type Search = { client?: TransactionClient; courseId: string };

type LeveledChapter = { chapterId: string; lessonIds: string[]; levels: CefrLevel[] };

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
            columns: { lessonId: true },
            with: { lesson: { columns: {}, with: { skills: SKILL_LEVELS } } },
          },
        },
      },
    },
  });

  return placements.map(({ chapter, chapterId }) => {
    const levels = readLevels(chapter.goalSkills);

    return {
      chapterId,
      lessonIds: chapter.lessons.map(({ lessonId }) => lessonId),
      levels:
        levels.length > 0
          ? levels
          : readLevels(chapter.lessons.flatMap(({ lesson }) => lesson.skills)),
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
 * The course's beginner chapters, and which of them a learner past A1 passes over: what their first
 * lesson and their plan's own place both start from. Empty while the course has too few to say.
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

/** A learner's place in their course: the chapter they start on, and every one before it. */
export type CourseStart = {
  passedChapterIds: ReadonlySet<string>;
  /** Null until the course has that chapter, or while a chapter still to be tagged could move it. */
  startChapterId: string | null;
};

/**
 * A learner past A1 keeps the A2 chapter their plan first started on (`keptChapterId`), since every
 * goal of the course adds situations to its chapters and would move it. Their first lesson was told
 * to be ready before the plan was laid out, so its chapter is never passed over.
 */
async function loadStartInsideBand({
  courseId,
  keptChapterId,
  openingLessonId,
}: Pick<PlanStartSearch, "keptChapterId" | "openingLessonId"> & {
  courseId: string;
}): Promise<CourseStart | null> {
  const chapters = await loadBeginnerChapters({ courseId });
  const counted = countCourseStart(chapters);

  if (counted === null) {
    return null;
  }

  const kept = chapters.findIndex(({ chapterId }) => chapterId === keptChapterId);

  const opening = chapters.findIndex(
    ({ lessonIds, levels }, index) =>
      index > 0 &&
      lessonIds.includes(openingLessonId ?? "") &&
      (levels.length === 0 || levels.includes("A2")),
  );

  const first = opening === -1 ? counted : Math.min(opening, counted);
  const start = kept === -1 ? first : kept;
  const isSettled = kept !== -1 || chapters.every(({ levels }) => levels.length > 0);

  return {
    passedChapterIds: new Set(chapters.slice(0, start).map(({ chapterId }) => chapterId)),
    startChapterId: (isSettled && chapters[start]?.chapterId) || null,
  };
}

type PlanStartSearch = {
  courseId: string | null;
  keptChapterId: string | undefined;
  openingLessonId: string | null;
  /** Null for a goal that isn't a language. */
  start: LanguageStart | null;
};

/** Where a plan starts in its course. Null from zero, and while the course has too little to say. */
export async function loadPlanStart({
  courseId,
  start,
  ...search
}: PlanStartSearch): Promise<CourseStart | null> {
  if (!courseId || !start || start === "A1") {
    return null;
  }

  if (start === "A2") {
    return loadStartInsideBand({ ...search, courseId });
  }

  const chapters = await db.query.courseChapters.findMany({
    columns: { chapterId: true, level: true },
    orderBy: { position: "asc" },
    where: { courseId, level: { ne: "overview" } },
  });

  const band = AIM_BANDS[start];

  return {
    passedChapterIds: new Set(
      chapters.flatMap(({ chapterId, level }) =>
        getBandRank(level) < getBandRank(band) ? [chapterId] : [],
      ),
    ),
    startChapterId: chapters.find(({ level }) => level === band)?.chapterId ?? null,
  };
}
