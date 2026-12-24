import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { LISTED_COURSE } from "./listed-course";

/**
 * Internal workflow bridge. The course that leads an academy just written for its team, whose first
 * lesson is written at our cost, once for each company: null when any of its courses has its lessons
 * already, and for a page that's live.
 */
export async function findLeadCourse(organizationId: string): Promise<string | null> {
  const [site, started, lead] = await Promise.all([
    prisma.brandSite.findUnique({
      where: { claimedAt: { not: null }, organizationId, removedAt: null, state: "draft" },
    }),
    prisma.academyCourse.count({
      where: { course: { courseChapters: { some: {} }, organizationId } },
    }),
    prisma.academyCourse.findFirst({
      orderBy: [{ shelf: { position: "asc" } }, { shelf: { id: "asc" } }, { position: "asc" }],
      where: {
        AND: [LISTED_COURSE, { course: { organizationId } }],
        kind: "idea",
        originalId: null,
      },
    }),
  ]);

  return site && started === 0 ? (lead?.courseId ?? null) : null;
}

async function readFirstChapter(courseId: string) {
  const first = await prisma.courseChapter.findFirst({
    orderBy: [{ level: "asc" }, { position: "asc" }],
    select: {
      chapter: {
        select: {
          createdAt: true,
          lessons: {
            orderBy: { position: "asc" },
            select: { lesson: { select: { contentStatus: true, id: true } } },
            take: 1,
          },
          outlineStatus: true,
        },
      },
    },
    where: { courseId },
  });

  return first && { ...first.chapter, lesson: first.chapter.lessons[0]?.lesson ?? null };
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
    isUuid(courseId) ? prisma.course.findUnique({ where: { id: courseId, organizationId } }) : null,
    findLeadCourse(organizationId),
  ]);

  if (!course) {
    return { status: "none" };
  }

  const chapter = await readFirstChapter(course.id);

  if (!chapter) {
    return lead === course.id ? { startedAt: null, status: "writing" } : { status: "none" };
  }

  const { createdAt, lesson, outlineStatus } = chapter;

  // Its lessons get their names first.
  const status = lesson?.contentStatus ?? outlineStatus;

  switch (status) {
    case "completed":
      return lesson ? { lessonId: lesson.id, status: "ready" } : { status: "none" };
    case "failed":
      return { status: "none" };
    case "pending":
    case "running":
      return { startedAt: createdAt, status: "writing" };
    default:
      return status satisfies never;
  }
}
