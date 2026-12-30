import {
  discardUnsavedReadingClips,
  failReadingLesson,
  saveReadingLesson,
} from "@zoonk/core/library/language/reading/write-reading-lesson";

export async function saveReadingLessonStep(
  input: Parameters<typeof saveReadingLesson>[0],
): Promise<number | null> {
  "use step";

  return saveReadingLesson(input);
}

export async function failReadingLessonStep(
  input: Parameters<typeof failReadingLesson>[0],
): Promise<void> {
  "use step";

  await failReadingLesson(input);
}

export async function discardUnsavedReadingClipsStep(
  input: Parameters<typeof discardUnsavedReadingClips>[0],
): Promise<void> {
  "use step";

  await discardUnsavedReadingClips(input);
}
