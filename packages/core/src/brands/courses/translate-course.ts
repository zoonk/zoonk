import "server-only";
import { db } from "@zoonk/db";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { contentFixChangesSchema } from "../../content-fixes/contract";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { type PublishAnswer, toPublishAnswer } from "../changes/publish-answer";
import { publishBrandChanges } from "../changes/publish-brand-changes";
import { toCourseLine } from "../lessons/_utils/course-line";
import { readOutline } from "./_utils/course-gap";

const inputSchema = z.strictObject({
  courseId: uuidSchema(),
  language: z.enum(SUPPORTED_LOCALES),
  requestKey: z.string().min(1).max(60),
});

/**
 * Starts a course of the page in one more language of it: the same chapters and lessons, each naming
 * the one it says again, for the team to write. Those in that language already are in it as they are.
 */
export async function translateCourse({
  input,
  organizationId: asked,
}: {
  input: unknown;
  organizationId?: string;
}): Promise<BrandRefusal | (PublishAnswer & { courseId?: string })> {
  const actor = await getBrandActor({ organizationId: asked, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  const parsed = inputSchema.safeParse(input);

  if (!parsed.success) {
    return { status: "invalid" };
  }

  const { organizationId } = actor;
  const { courseId, language, requestKey } = parsed.data;

  const [original, outline] = await Promise.all([
    db.query.academyCourses.findFirst({
      where: {
        course: { archivedAt: { isNull: true }, organizationId },
        courseId,
        originalId: { isNull: true },
      },
      with: { course: true },
    }),
    readOutline(db, courseId),
  ]);

  if (!original) {
    return { status: "notFound" };
  }

  const { title } = original.course;
  const line = toCourseLine(original.course);

  const chapters = outline.map(({ chapter }) => ({
    lessons: chapter.lessons.flatMap(({ lesson }): object[] => {
      const said = lesson.translations.find((row) => row.language === language);

      if (said) {
        return [{ id: said.id }];
      }

      return lesson.contentStatus === "completed"
        ? [{ originalId: lesson.id, title: lesson.title }]
        : [];
    }),
    originalId: chapter.id,
    title: chapter.title,
  }));

  const answer = toPublishAnswer(
    await publishBrandChanges({
      input: {
        fixes: [
          {
            changes: [
              {
                create: {
                  chapters,
                  kind: original.kind,
                  language,
                  ...(line && { line }),
                  originalId: courseId,
                  title,
                },
                model: "Course",
              },
            ],
          },
        ],
        requestKey,
      },
      organizationId,
    }),
  );

  if (!("batchId" in answer)) {
    return answer;
  }

  const fix = await db.query.contentFixes.findFirst({ where: { batchId: answer.batchId } });
  const [change] = fix ? contentFixChangesSchema.parse(fix.changes) : [];
  return { ...answer, ...(change && { courseId: change.id }) };
}
