import "server-only";
import { asc, db } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { LISTED_COURSE } from "./listed-course";

async function readFirstChapter(courseId: string) {
  const first = await db.query.courseChapters.findFirst({
    columns: {},
    orderBy: (row) => [asc(row.level), asc(row.position)],
    where: { courseId },
    with: {
      chapter: {
        columns: { createdAt: true, outlineStatus: true },
        with: {
          lessons: {
            columns: {},
            limit: 1,
            orderBy: { position: "asc" },
            with: { lesson: { columns: { contentStatus: true, id: true } } },
          },
        },
      },
    },
  });

  return first && { ...first.chapter, lesson: first.chapter.lessons[0]?.lesson ?? null };
}

type FirstChapter = NonNullable<Awaited<ReturnType<typeof readFirstChapter>>>;

/** Its lessons get their names first. */
function toStatus({ lesson, outlineStatus }: FirstChapter) {
  return lesson?.contentStatus ?? outlineStatus;
}

function isUnfinished(chapter: FirstChapter): boolean {
  const status = toStatus(chapter);
  return status === "pending" || status === "running";
}

/**
 * Internal workflow bridge. The course that leads an academy just written for its team, whose first
 * lesson is written at our cost, once for each company: null once a course has its first lesson, and
 * for a page that's live. A run that was cut leaves its course to go on with.
 */
export async function findLeadCourse(organizationId: string): Promise<string | null> {
  const [site, [started, another], lead] = await Promise.all([
    db.query.brandSites.findFirst({
      where: {
        claimedAt: { isNotNull: true },
        organizationId,
        removedAt: { isNull: true },
        state: "draft",
      },
    }),
    db.query.academyCourses.findMany({
      limit: 2,
      orderBy: { courseId: "asc" },
      where: { course: { courseChapters: true, organizationId } },
    }),
    db.query.academyCourses.findFirst({
      // oxlint-disable-next-line zoonk/ordered-sort, sort-keys -- A related table's column can't be in a list.
      orderBy: { shelf: { position: "asc", id: "asc" }, position: "asc" },
      where: {
        AND: [LISTED_COURSE, { course: { organizationId } }],
        kind: "idea",
        originalId: { isNull: true },
      },
    }),
  ]);

  if (!site || another) {
    return null;
  }

  if (!started) {
    return lead?.courseId ?? null;
  }

  const chapter = await readFirstChapter(started.courseId);
  return chapter && isUnfinished(chapter) ? started.courseId : null;
}

/** Internal workflow bridge. Null until its lessons have names. */
export async function findFirstLesson(courseId: string): Promise<string | null> {
  const chapter = await readFirstChapter(courseId);
  return chapter?.lesson?.id ?? null;
}

export type TeamFirstLesson =
  | { lessonId: string; status: "ready" }
  | { startedAt: Date | null; status: "writing" };

/**
 * The lesson someone on the team can play from a course before the academy is live. Trying it makes
 * nobody a learner, so it never writes the next one; a course with none written yet has none to try.
 */
export async function getTeamFirstLesson({
  courseId,
  organizationId: company,
}: {
  courseId: string;
  organizationId?: string;
}): Promise<BrandRefusal | TeamFirstLesson | { status: "none" }> {
  const actor = await getBrandActor({ organizationId: company, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  const { organizationId } = actor;

  const [course, lead] = await Promise.all([
    isUuid(courseId)
      ? db.query.courses.findFirst({ where: { id: courseId, organizationId } })
      : null,
    findLeadCourse(organizationId),
  ]);

  if (!course) {
    return { status: "none" };
  }

  const chapter = await readFirstChapter(course.id);

  if (!chapter) {
    return lead === course.id ? { startedAt: null, status: "writing" } : { status: "none" };
  }

  if (isUnfinished(chapter)) {
    return { startedAt: chapter.createdAt, status: "writing" };
  }

  return chapter.lesson && toStatus(chapter) === "completed"
    ? { lessonId: chapter.lesson.id, status: "ready" }
    : { status: "none" };
}
