import {
  planTranslation,
  saveTranslation,
  translateLesson,
} from "@zoonk/core/teams/languages/lesson-translation";
import { publishBriefedLesson } from "./publish-briefed-lesson";
import { type LessonWriteOutcome, type WriteInput } from "./write-lesson-content-step";

type Translated = NonNullable<Awaited<ReturnType<typeof translateLesson>>>;

export async function isTranslationStep(lessonId: string): Promise<boolean> {
  "use step";
  return (await planTranslation(lessonId)) !== null;
}

export async function translateLessonStep(
  input: Parameters<typeof translateLesson>[0],
): Promise<Translated | null> {
  "use step";
  return translateLesson(input);
}

export async function saveTranslationStep({
  input,
  translated,
}: {
  input: WriteInput;
  translated: Translated;
}): Promise<LessonWriteOutcome> {
  "use step";

  return publishBriefedLesson({
    input,
    published: { imageScope: null },
    save: (saved) => saveTranslation({ ...saved, translated }),
  });
}
