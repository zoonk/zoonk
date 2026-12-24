import "server-only";
import { prisma } from "@zoonk/db";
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
      orderBy: [{ shelf: { position: "asc" } }, { position: "asc" }],
      where: {
        AND: [LISTED_COURSE, { course: { organizationId } }],
        kind: "idea",
        originalId: null,
      },
    }),
  ]);

  return site && started === 0 ? (lead?.courseId ?? null) : null;
}

/** Internal workflow bridge. Null until its lessons have names. */
export async function findFirstLesson(courseId: string): Promise<string | null> {
  const first = await prisma.courseChapter.findFirst({
    orderBy: [{ level: "asc" }, { position: "asc" }],
    select: {
      chapter: {
        select: { lessons: { orderBy: { position: "asc" }, select: { lessonId: true }, take: 1 } },
      },
    },
    where: { courseId },
  });

  return first?.chapter.lessons[0]?.lessonId ?? null;
}
