import { type ScriptChoice } from "@zoonk/utils/reading-script";
import { type LessonPlayerLessonInput } from "../lesson-player-types";

const NO_SCRIPT_CHOICES: ScriptChoice[] = [];

/** What the screens around a lesson read of it. */
export function lessonDetails(lesson: LessonPlayerLessonInput) {
  return {
    id: lesson.id,
    language: lesson.language,
    readingScript: lesson.readingScript ?? null,
    scriptChoices: lesson.scriptChoices ?? NO_SCRIPT_CHOICES,
    summary: lesson.summary,
    targetLanguage: lesson.targetLanguage,
    title: lesson.title,
  };
}
