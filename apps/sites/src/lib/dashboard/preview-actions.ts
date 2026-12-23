"use server";

import { type PreviewAnswer, checkPreviewAnswer } from "@zoonk/core/brands/courses/lesson-preview";
import { type Unchecked } from "@zoonk/utils/unchecked";

export async function checkPreviewAnswerAction(input: Unchecked<PreviewAnswer>) {
  return checkPreviewAnswer({ input });
}
