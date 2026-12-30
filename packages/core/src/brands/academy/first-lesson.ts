import "server-only";
import { asc, db } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";

/**
 * The lesson someone on the team can play from a course before the page is live. Trying it makes
 * nobody a learner.
 */
export async function getTeamFirstLesson({
  courseId,
  organizationId: company,
}: {
  courseId: string;
  organizationId?: string;
}): Promise<BrandRefusal | { lessonId: string; status: "ready" } | { status: "none" }> {
  const actor = await getBrandActor({ organizationId: company, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  const first = isUuid(courseId)
    ? await db.query.courseChapters.findFirst({
        columns: {},
        orderBy: (row) => [asc(row.level), asc(row.position)],
        where: { course: { organizationId: actor.organizationId }, courseId },
        with: {
          chapter: {
            columns: {},
            with: {
              lessons: {
                columns: { lessonId: true },
                limit: 1,
                orderBy: { position: "asc" },
                where: { lesson: { contentStatus: "completed" } },
              },
            },
          },
        },
      })
    : undefined;

  const [lesson] = first?.chapter.lessons ?? [];
  return lesson ? { ...lesson, status: "ready" } : { status: "none" };
}
