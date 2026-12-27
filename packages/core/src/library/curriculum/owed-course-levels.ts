import "server-only";
import { CourseLevel, type Filter, asc, db, matching, sql, tables } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import {
  MASTERY_LEVELS,
  MIN_LEVEL_CHAPTERS,
  PATH_FORMATS,
  isLevelUnfinished,
} from "../courses/course-levels";
import { COMPANY_WRITER } from "../courses/whole-course";
import { type CourseOutlineNeed } from "./curriculum-scope";

const MAX_LEVELS_ATTEMPTS = 8;
const OWED_COURSES_PER_SWEEP = 100;

/** Zoonk's own courses on the path to mastery: a company decides what its courses teach. */
const OWES_LEVELS = {
  AND: [
    { OR: [{ courseChapters: false }, { courseChapters: { level: { in: [...MASTERY_LEVELS] } } }] },
    { OR: [{ model: { isNull: true } }, { model: { ne: COMPANY_WRITER } }] },
    // The run writing it starts the next level when it ends.
    { OR: [{ outlineStatus: { isNull: true } }, { outlineStatus: { ne: "running" } }] },
  ],
  RAW: (row) => sql`(
    SELECT count(*) FROM (
      SELECT level FROM course_chapters
      WHERE course_id = ${row.id} AND level <> ${CourseLevel.overview}
      GROUP BY level
      HAVING count(*) >= ${MIN_LEVEL_CHAPTERS}
    ) finished
  ) < ${MASTERY_LEVELS.length}`,
  archivedAt: { isNull: true },
  format: { in: [...PATH_FORMATS] },
  instrument: { isNull: true },
  levelsAttempts: { lt: MAX_LEVELS_ATTEMPTS },
  organization: { slug: AI_ORG_SLUG },
  userId: { isNull: true },
  visibility: "public",
} satisfies Filter<"courses">;

/** Internal workflow bridge for the daily sweep: the courses people can open come first. */
export async function listCoursesOwingLevels(): Promise<string[]> {
  const courses = await db.query.courses.findMany({
    columns: { id: true },
    limit: OWED_COURSES_PER_SWEEP,
    orderBy: (row) => [
      asc(sql`${row.outlineStatus} IS NULL`),
      asc(row.levelsAttempts),
      asc(row.id),
    ],
    where: { ...OWES_LEVELS, isPublished: true },
  });

  return courses.map((course) => course.id);
}

/**
 * Internal workflow bridge: the course's lowest unfinished level, asked for whole, with one of its
 * tries claimed. Null when every level is finished, another run is writing the course or its tries ran out.
 */
export async function claimNextCourseLevel(courseId: string): Promise<CourseOutlineNeed | null> {
  const [course] = await db
    .update(tables.courses)
    .set({ levelsAttempts: sql`${tables.courses.levelsAttempts} + 1` })
    .where(matching.courses({ ...OWES_LEVELS, id: courseId }))
    .returning({
      audience: tables.courses.audience,
      country: tables.courses.country,
      language: tables.courses.language,
      targetLanguage: tables.courses.targetLanguage,
    });

  if (!course) {
    return null;
  }

  const chapters = await db.query.courseChapters.findMany({
    columns: { level: true },
    where: { courseId },
  });

  const level = MASTERY_LEVELS.find((item) =>
    isLevelUnfinished({
      chapters: chapters.filter((chapter) => chapter.level === item).length,
      level: item,
    }),
  );

  return level
    ? {
        bands: [{ level, skills: [] }],
        courseId,
        scope: { ...course, generalGoal: null, ownerId: null, teamId: null },
      }
    : null;
}

/**
 * Internal workflow bridge: the skills of a course's lessons and chapters with no CEFR level or
 * main mode yet, which a plan made from its outline reads.
 */
export async function listUntaggedCourseSkills(courseId: string): Promise<string[]> {
  const chapter = { courses: { courseId } } satisfies Filter<"chapters">;

  const skills = await db.query.skills.findMany({
    columns: { id: true },
    where: {
      AND: [
        { OR: [{ cefrLevel: { isNull: true } }, { mainMode: { isNull: true } }] },
        { OR: [{ chapters: { chapter } }, { lessons: { lesson: { chapters: { chapter } } } }] },
      ],
      mergedIntoId: { isNull: true },
    },
  });

  return skills.map((skill) => skill.id);
}
