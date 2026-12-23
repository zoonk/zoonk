"use server";

import { addLessonPicture } from "@zoonk/core/brands/courses/add-lesson-picture";

export async function addLessonPictureAction(input: unknown) {
  return addLessonPicture({ input });
}
