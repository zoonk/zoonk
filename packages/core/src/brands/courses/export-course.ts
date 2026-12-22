import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { type ScreenText, readScreenTexts } from "../changes/_utils/screen-lines";

export type ExportedLine = Pick<ScreenText, "role" | "text"> & { isRight: boolean };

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

const RIGHT_ANSWERS: ReadonlySet<string> = new Set(["acceptedAnswers", "answers"]);

/** A question lists what counts as right in answers of its own, which carry no mark. */
function toLine({ correct, path, role, text }: ScreenText): ExportedLine {
  return { isRight: correct ?? path.some((key) => RIGHT_ANSWERS.has(key)), role, text };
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
    ? await prisma.course.findFirst({
        include: {
          courseChapters: {
            include: {
              chapter: {
                include: {
                  lessons: {
                    include: {
                      lesson: {
                        include: {
                          steps: {
                            include: { mediaAsset: { select: { alt: true, url: true } } },
                            orderBy: { position: "asc" },
                            where: CURRENT_STEPS,
                          },
                        },
                      },
                    },
                    orderBy: { position: "asc" },
                  },
                },
              },
            },
            orderBy: [{ level: "asc" }, { position: "asc" }],
          },
        },
        where: { id: courseId, organizationId: actor.organizationId, userId: null },
      })
    : null;

  if (!course) {
    return { status: "notFound" };
  }

  return {
    course: {
      chapters: course.courseChapters.map(({ chapter }) => ({
        lessons: chapter.lessons.map(({ lesson }) => ({
          screens: lesson.steps.map(({ content, mediaAsset }) => ({
            lines: readScreenTexts(content).map((line) => toLine(line)),
            picture: mediaAsset?.url ? { alt: mediaAsset.alt ?? "", url: mediaAsset.url } : null,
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
