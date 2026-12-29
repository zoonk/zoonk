import {
  discardUnsavedAlphabetClips,
  failAlphabetLesson,
  publishAlphabetLesson,
} from "@zoonk/core/library/language/alphabet/write-alphabet-lesson";

export async function publishAlphabetLessonStep(
  input: Parameters<typeof publishAlphabetLesson>[0],
): Promise<number | null> {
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
