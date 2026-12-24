import "server-only";
import { prisma, related } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { type ReviewLine, readScreen } from "../changes/_utils/screen-lines";

export type ExportedLine = Pick<ReviewLine, "role"> & { isRight: boolean; text: string };

export type ExportedCourse = {
  chapters: {
    lessons: {
      /** Empty for a lesson nobody opened yet, since it's written then. */
      screens: { lines: ExportedLine[]; picture: { alt: string; url: string } | null }[];
      title: string;
    }[];
    title: string;
  }[];
  description: string | null;
  language: string;
  title: string;
};

function toLines(content: unknown): ExportedLine[] {
  return readScreen({ after: content, before: content }).lines.flatMap(({ after, correct, role }) =>
    after?.trim() ? [{ isRight: correct?.after ?? false, role, text: after }] : [],
  );
}

/**
 * One of the company's courses whole, for its team to keep. The lessons are the company's own, so
 * it needs no approval, and one that stopped paying still gets them.
 */
export async function exportCourse({
  courseId,
  organizationId,
}: {
  courseId: string;
  organizationId?: string;
}): Promise<BrandRefusal | { course: ExportedCourse; status: "ready" }> {
  const actor = await getBrandActor({ organizationId, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  const course = isUuid(courseId)
    ? await prisma.orm.public.Course.where({
        id: courseId,
        organizationId: actor.organizationId,
        userId: null,
      })
        .include("courseChapters", (courseChapters) =>
          courseChapters
            .orderBy([
              (courseChapter) => courseChapter.level.asc(),
              (courseChapter) => courseChapter.position.asc(),
            ])
            .include("chapter", (chapterRows) =>
              chapterRows.include("lessons", (lessons) =>
                lessons
                  .orderBy((lesson) => lesson.position.asc())
                  .include("lesson", (lessonRows) =>
                    lessonRows.include("steps", (steps) =>
                      steps
                        .where(CURRENT_STEPS)
                        .orderBy((step) => step.position.asc())
                        .include("mediaAsset", (mediaAssetRows) =>
                          mediaAssetRows.select("alt", "url"),
                        ),
                    ),
                  ),
              ),
            ),
        )
        .first()
    : null;

  if (!course) {
    return { status: "notFound" };
  }

  return {
    course: {
      chapters: course.courseChapters
        .map((place) => related(place.chapter))
        .map((chapter) => ({
          lessons: chapter.lessons
            .map((taught) => related(taught.lesson))
            .map((lesson) => ({
              screens: lesson.steps.map(({ content, mediaAsset }) => ({
                lines: toLines(content),
                picture: mediaAsset?.url
                  ? { alt: mediaAsset.alt ?? "", url: mediaAsset.url }
                  : null,
              })),
              title: lesson.title,
            })),
          title: chapter.title,
        })),
      description: course.description,
      language: course.language,
      title: course.title,
    },
    status: "ready",
  };
}
