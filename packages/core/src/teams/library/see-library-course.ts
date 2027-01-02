import { db } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { defineTeamsRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { readToday } from "../people/_utils/read-today";
import { readLessonPictures } from "../pictures/lesson-pictures";
import { listGivableChapterIds, loadLibraryChapters } from "../trainings/find-library-chapters";
import { findTeachableCourse } from "../trainings/find-teachable-course";

const lessonSchema = z.object({
  id: uuidSchema(),
  isWritten: z.boolean(),
  minutes: z.int(),
  picture: lessonIconSchema.nullable(),
  title: z.string(),
});

const chapterSchema = z.object({
  id: uuidSchema(),
  lessons: z.array(lessonSchema),
  title: z.string(),
});

/** By one of its chapters, which is what somebody finds. */
export const seeLibraryCourse = defineTeamsRead({
  input: z.strictObject({ chapterId: uuidSchema() }),
  name: "seeLibraryCourse",
  needs: "writes",
  output: z.object({
    /** Every one that can be given, in their order. */
    chapters: z.array(chapterSchema),
    course: z.object({ id: uuidSchema(), title: z.string() }),
    today: z.date(),
  }),
  reach: "company",
  run: async ({ actor: { organizationId }, db: client, now }, { chapterId }) => {
    const [found] = await loadLibraryChapters({ chapterIds: [chapterId], courseIds: [] });

    if (!found) {
      return notThere();
    }

    const courseId = found.course.id;

    const [{ today }, chapterIds] = await Promise.all([
      readToday(client, now),
      listGivableChapterIds(db, courseId),
    ]);

    const course = await findTeachableCourse(db, { chapterIds, courseId, organizationId });

    if (!course?.isCatalog) {
      return notThere();
    }

    const pictureOf = await readLessonPictures(course.lessons.map(({ id }) => id));

    return {
      chapters: course.chapters.map((chapter) => ({
        ...chapter,
        lessons: course.lessons
          .filter((lesson) => lesson.chapterId === chapter.id)
          .map((lesson) => ({ ...lesson, picture: pictureOf(lesson.id) })),
      })),
      course: { id: course.id, title: course.title },
      today,
    };
  },
  tool: true,
});
