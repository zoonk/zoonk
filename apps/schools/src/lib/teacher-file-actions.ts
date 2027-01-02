"use server";

import { runChange } from "@/lib/run-change";
import { askOwnLessonAgain } from "@zoonk/core/schools/library/own-lessons";
import { readTeacherFile } from "@zoonk/core/schools/library/teacher-file";
import {
  type OwnLessonsToWrite,
  writeOwnLessons,
} from "@zoonk/core/schools/library/write-file-lessons";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";

/** What a teacher's file could teach, for one of their classes. The file itself is never kept. */
export async function readTeacherFileAction(
  classSubjectId: Unchecked<string>,
  gradeKey: Unchecked<string>,
  file: Unchecked<File>,
) {
  if (!isUuid(classSubjectId) || typeof gradeKey !== "string" || !(file instanceof File)) {
    return { status: "notFound" as const };
  }

  return readTeacherFile({
    classSubjectId,
    file: { bytes: new Uint8Array(await file.arrayBuffer()), contentType: file.type },
    gradeKey,
  });
}

export async function writeOwnLessonsAction(sent: Unchecked<OwnLessonsToWrite>) {
  return writeOwnLessons(sent);
}

/** Once more for a lesson that failed. */
export async function askOwnLessonAgainAction(
  classSubjectId: Unchecked<string>,
  lessonId: Unchecked<string>,
) {
  return runChange(askOwnLessonAgain, { classSubjectId, lessonId });
}
