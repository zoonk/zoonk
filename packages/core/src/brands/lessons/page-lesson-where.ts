import { type Filter } from "@zoonk/db";
import { LISTED_COURSE } from "../academy/listed-course";

/** A lesson on the company's page now, which anyone can open. */
export const pageLessonWhere = ({
  lessonId,
  organizationId,
}: {
  lessonId: string;
  organizationId: string;
}) =>
  ({
    chapters: {
      chapter: { courses: { course: { academyCourse: LISTED_COURSE, organizationId } } },
    },
    contentStatus: "completed",
    id: lessonId,
  }) satisfies Filter<"lessons">;
