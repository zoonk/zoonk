import { type EditedPageLesson } from "@zoonk/core/brands/lesson-drafts/get-lesson-draft";

export function toLessonPath({ course, place }: Pick<EditedPageLesson, "course" | "place">) {
  return course && `/lessons/${course.slug}${place > 1 ? `/${String(place)}` : ""}`;
}
