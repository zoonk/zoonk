import { prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { readToday } from "../people/_utils/read-today";
import { loadLibraryChapters } from "../trainings/find-library-chapters";
import { findTeachableCourse } from "../trainings/find-teachable-course";
import { findNextChapterId } from "./next-chapter";

const chapterSchema = z.object({
  id: uuidSchema(),
  lessons: z.array(
    z.object({ id: uuidSchema(), isWritten: z.boolean(), minutes: z.int(), title: z.string() }),
  ),
  title: z.string(),
});

/** One chapter of zoonk.com's with every lesson in it, and the next one, for whoever may want both. */
export const seeLibraryChapter = defineTeamsRead({
  input: z.strictObject({ chapterId: uuidSchema() }),
  name: "seeLibraryChapter",
  needs: "writes",
  output: z.object({
    chapter: chapterSchema,
    course: z.object({ id: uuidSchema(), title: z.string() }),
    next: chapterSchema.nullable(),
    /** The company's date, which the sheet that gives it counts from. */
    today: z.date(),
  }),
  reach: "company",
  run: async ({ actor: { organizationId }, db, now }, { chapterId }) => {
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

    const { today } = await readToday(db, now);
    const nextId = await findNextChapterId(prisma, { chapterId, courseId: course.id });

    const [next] = nextId ? await loadLibraryChapters({ chapterIds: [nextId], courseIds: [] }) : [];

    return {
      chapter,
      course: { id: course.id, title: course.title },
      next: next?.course.id === course.id ? next : null,
      today,
    };
  },
  tool: true,
});
