import { type EditedPageLesson } from "@zoonk/core/brands/lesson-drafts/get-lesson-draft";

/** Where visitors open it. Null until they can. */
export function toLessonPath({ course, slug }: Pick<EditedPageLesson, "course" | "slug">) {
  if (!course?.isLive || (course.isSeries && slug === null)) {
    return null;
  }

  return slug === null ? `/lessons/${course.slug}` : `/lessons/${course.slug}/${slug}`;
}
