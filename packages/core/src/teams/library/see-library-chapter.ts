import { prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { loadLibraryChapters } from "../trainings/find-library-chapters";
import { findTeachableCourse } from "../trainings/find-teachable-course";

const chapterSchema = z.object({
  id: uuidSchema(),
  lessons: z.array(
    z.object({ id: uuidSchema(), isWritten: z.boolean(), minutes: z.int(), title: z.string() }),
  ),
  title: z.string(),
});

/** The chapter after this one in its course, when its lessons are named too. */
async function findNextId({
  chapterId,
  courseId,
}: {
  chapterId: string;
  courseId: string;
}): Promise<string | null> {
  const placed = await prisma.courseChapter.findMany({
    orderBy: [{ level: "asc" }, { position: "asc" }],
    select: { chapterId: true },
    where: { courseId },
  });

  const index = placed.findIndex((chapter) => chapter.chapterId === chapterId);
  return index === -1 ? null : (placed[index + 1]?.chapterId ?? null);
}

/** One chapter of zoonk.com's with every lesson in it, and the next one, for whoever may want both. */
export const seeLibraryChapter = defineTeamsRead({
  input: z.strictObject({ chapterId: uuidSchema() }),
  name: "seeLibraryChapter",
  needs: "writes",
  output: z.object({
    chapter: chapterSchema,
    course: z.object({ id: uuidSchema(), title: z.string() }),
    next: chapterSchema.nullable(),
  }),
  reach: "company",
  run: async ({ actor: { organizationId } }, { chapterId }) => {
    const [chapter] = await loadLibraryChapters({ chapterIds: [chapterId], courseIds: [] });

    const course =
      chapter &&
      (await findTeachableCourse(prisma, {
        chapterIds: [chapterId],
        courseId: chapter.course.id,
        organizationId,
      }));

    if (!course || course.isOwn) {
      return notThere();
    }

    const nextId = await findNextId({ chapterId, courseId: course.id });

    const [next] = nextId ? await loadLibraryChapters({ chapterIds: [nextId], courseIds: [] }) : [];

    return {
      chapter,
      course: { id: course.id, title: course.title },
      next: next?.course.id === course.id ? next : null,
    };
  },
  tool: true,
});
