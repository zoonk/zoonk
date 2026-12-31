import "server-only";
import { db } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { readLessonStates } from "../courses/_utils/read-lesson-states";
import { type LessonState } from "../courses/lesson-state";
import { readLessonAsks } from "./_utils/lesson-asks";
import { findQuoted } from "./note-gone-lines";

export type CourseWriting = {
  /** Lines it still quotes that the company's page no longer has. */
  gone: string[];
  id: string;
  state: LessonState;
  title: string;
}[];

/** Where our AI is on each lesson of a page's course that has pages to be written from. */
export async function getCourseWriting({
  courseId,
  organizationId: asked,
}: {
  courseId: string;
  organizationId?: string;
}): Promise<BrandRefusal | { lessons: CourseWriting; status: "ready" }> {
  const reader = await getBrandReader(asked);

  if (reader.status !== "ready") {
    return reader;
  }

  const { organizationId } = reader;

  const chapters = isUuid(courseId)
    ? await db.query.courseChapters.findMany({
        columns: {},
        orderBy: { position: "asc" },
        where: { course: { academyCourse: true, id: courseId, organizationId } },
        with: {
          chapter: {
            columns: {},
            with: {
              lessons: {
                columns: {},
                orderBy: { position: "asc" },
                where: { lesson: { sources: true } },
                with: {
                  lesson: {
                    columns: { id: true, title: true },
                    with: { steps: { columns: { content: true }, where: CURRENT_STEPS } },
                  },
                },
              },
            },
          },
        },
      })
    : [];

  const lessons = chapters.flatMap(({ chapter }) => chapter.lessons.map(({ lesson }) => lesson));

  const lessonIds = lessons.map(({ id }) => id);

  const [states, { asks }] = await Promise.all([
    readLessonStates({ lessonIds, organizationId }),
    readLessonAsks(db, { lessonIds, organizationId }),
  ]);

  return {
    lessons: lessons.flatMap(({ id, steps, title }) => {
      const state = states.get(id);

      // Someone may have changed the lesson since.
      const gone = findQuoted(
        steps.map(({ content }) => content),
        asks.get(id)?.report?.gone ?? [],
      );

      return state ? [{ gone, id, state, title }] : [];
    }),
    status: "ready",
  };
}
