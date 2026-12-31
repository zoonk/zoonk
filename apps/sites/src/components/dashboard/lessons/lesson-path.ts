import { type EditedPageLesson } from "@zoonk/core/brands/lesson-drafts/get-lesson-draft";

/** Where visitors find a lesson on the company's page. Null until it's there. */
export function toLessonPath({ course, place }: Pick<EditedPageLesson, "course" | "place">) {
  return course && `/lessons/${course.slug}${place > 1 ? `/${String(place)}` : ""}`;
}
