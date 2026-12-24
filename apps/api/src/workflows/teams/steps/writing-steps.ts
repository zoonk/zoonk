import { collectCourseContentTags } from "@zoonk/core/cache/revalidate-course-content";
import { closeWork, findOwedLook } from "@zoonk/core/teams/writing/course-work";
import { holdNamedLessons } from "@zoonk/core/teams/writing/hold-named-lessons";
import { holdReading } from "@zoonk/core/teams/writing/hold-reading";
import { openDraftLesson } from "@zoonk/core/teams/writing/open-draft-lesson";
import { settleLibraryEditions } from "@zoonk/core/teams/writing/settle-editions";

export async function holdNamedLessonsStep(input: Parameters<typeof holdNamedLessons>[0]) {
  "use step";
  return holdNamedLessons(input);
}

export async function holdReadingStep(input: Parameters<typeof holdReading>[0]) {
  "use step";
  return holdReading(input);
}

export async function findOwedLookStep(input: Parameters<typeof findOwedLook>[0]) {
  "use step";
  return findOwedLook(input);
}

export async function closeWorkStep(input: Parameters<typeof closeWork>[0]) {
  "use step";
  return closeWork(input);
}

export async function settleLibraryEditionsStep(lessonIds: readonly string[]) {
  "use step";
  return settleLibraryEditions(lessonIds);
}

export async function openDraftLessonStep(input: Parameters<typeof openDraftLesson>[0]) {
  "use step";
  return collectCourseContentTags(() => openDraftLesson(input));
}
