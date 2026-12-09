import {
  findOwedLessonClips,
  listLessonsOwingClips,
  settleLessonClips,
} from "@zoonk/core/library/lessons/screen-clips";

export async function findOwedLessonClipsStep(lessonId: string) {
  "use step";

  return findOwedLessonClips(lessonId);
}

export async function settleLessonClipsStep(
  input: Parameters<typeof settleLessonClips>[0],
): Promise<void> {
  "use step";

  await settleLessonClips(input);
}

export async function listLessonsOwingClipsStep(): Promise<string[]> {
  "use step";

  return listLessonsOwingClips();
}
