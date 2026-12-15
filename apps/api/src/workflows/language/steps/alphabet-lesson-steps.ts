import {
  type WriteAlphabetLessonResult,
  discardUnsavedAlphabetClips,
  failAlphabetLesson,
  publishAlphabetLesson,
  writeAlphabetLesson,
} from "@zoonk/core/library/language/alphabet/write-alphabet-lesson";

export async function writeAlphabetLessonStep(
  input: Parameters<typeof writeAlphabetLesson>[0],
): Promise<WriteAlphabetLessonResult> {
  "use step";

  return writeAlphabetLesson(input);
}

export async function publishAlphabetLessonStep(
  input: Parameters<typeof publishAlphabetLesson>[0],
): Promise<boolean> {
  "use step";

  return publishAlphabetLesson(input);
}

export async function failAlphabetLessonStep(
  input: Parameters<typeof failAlphabetLesson>[0],
): Promise<void> {
  "use step";

  await failAlphabetLesson(input);
}

export async function discardUnsavedAlphabetClipsStep(
  input: Parameters<typeof discardUnsavedAlphabetClips>[0],
): Promise<void> {
  "use step";

  await discardUnsavedAlphabetClips(input);
}
