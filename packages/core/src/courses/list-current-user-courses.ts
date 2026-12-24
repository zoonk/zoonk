import "server-only";
import { and, getPublishedCourseWhere, or, prisma, queryRows, sql } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { inReaderScript } from "../language/reading-script/_utils/in-reader-script";
import { getReaderScript } from "../language/reading-script/_utils/reader-script";
import { readReadingScripts } from "../learner/facts/reading-scripts";
import { getSession } from "../users/get-session";
import { getOwnPrivateCourseWhere } from "./_utils/own-private-course";

type CourseActivity = { courseId: string; lastActivityAt: Date };
type StartedChapter = { chapterId: string; lastActivityAt: Date };

async function listGoalCourses(userId: string): Promise<CourseActivity[]> {
  const goals = await prisma.orm.public.Goal.where((row) =>
    and(row.primaryCourseId.isNotNull(), row.userId.eq(userId)),
  )
    .select("primaryCourseId", "updatedAt")
    .all();

  return goals.flatMap(({ primaryCourseId, updatedAt }) =>
    primaryCourseId ? [{ courseId: primaryCourseId, lastActivityAt: updatedAt }] : [],
  );
}

function toCourseActivity({
  homeCourseIds,
  started,
}: {
  homeCourseIds: Map<string, string | null>;
  started: StartedChapter;
}): CourseActivity[] {
  const courseId = homeCourseIds.get(started.chapterId);
  return courseId ? [{ courseId, lastActivityAt: started.lastActivityAt }] : [];
}

async function listStartedCourses(userId: string): Promise<CourseActivity[]> {
  const rows = await queryRows(
    sql`
    SELECT content_ids->>'chapterId' AS "chapterId", max(started_at) AS "lastActivityAt"
    FROM learning_events
    WHERE user_id = ${userId}::uuid AND kind = 'lesson' AND content_ids->>'chapterId' IS NOT NULL
    GROUP BY 1`,
    { chapterId: "pg/text@1", lastActivityAt: "pg/timestamp-date@1" },
  );

  const started = rows.filter((row) => isUuid(row.chapterId));

  if (started.length === 0) {
    return [];
  }

  const chapters = await prisma.orm.public.Chapter.where((row) =>
    row.id.in(started.map((entry) => entry.chapterId)),
  )
    .select("homeCourseId", "id")
    .all();

  const homeCourseIds = new Map(chapters.map((chapter) => [chapter.id, chapter.homeCourseId]));
  return started.flatMap((row) => toCourseActivity({ homeCourseIds, started: row }));
}

function byLatestActivity(first: CourseActivity, second: CourseActivity) {
  return (
    second.lastActivityAt.getTime() - first.lastActivityAt.getTime() ||
    second.courseId.localeCompare(first.courseId)
  );
}

async function listRecentCourseIds(userId: string): Promise<string[]> {
  const [goalCourses, startedCourses] = await Promise.all([
    listGoalCourses(userId),
    listStartedCourses(userId),
  ]);

  const activities = [...goalCourses, ...startedCourses].toSorted(byLatestActivity);
  return [...new Set(activities.map((activity) => activity.courseId))];
}

async function findCurrentUserCourses(userId: string) {
  const courseIds = await listRecentCourseIds(userId);

  if (courseIds.length === 0) {
    return [];
  }

  const courses = await prisma.orm.public.Course.where((row, tools) =>
    and(
      or(
        getPublishedCourseWhere((course) => course.organization.some({ kind: "brand" }))(
          row,
          tools,
        ),
        getOwnPrivateCourseWhere(userId)(row, tools),
      ),
      row.id.in(courseIds),
    ),
  )
    .include("organization")
    .all();

  const coursesById = new Map(courses.map((course) => [course.id, course]));
  return courseIds.flatMap((courseId) => coursesById.get(courseId) ?? []);
}

/** Returns null without a session; courses are ordered by most recent activity. */
export async function listCurrentUserCourses() {
  const session = await getSession();

  if (!session) {
    return null;
  }

  const [courses, scripts] = await Promise.all([
    findCurrentUserCourses(session.user.id),
    readReadingScripts(session.user.id),
  ]);

  return courses.map((course) => {
    const language = course.targetLanguage;
    return inReaderScript(course, { language, script: getReaderScript({ language, scripts }) });
  });
}
