import {
  type PublishedAlphabetLesson,
  type ReadingWord,
  listAlphabetScreens,
} from "@zoonk/ai/tasks/language/alphabet-lesson";
import { type CheckLessonQualityParams } from "@zoonk/ai/tasks/quality/lesson-quality-check";
import { getLanguageName } from "@zoonk/utils/languages";

const READING_LESSON_MINUTES = 5;

type ReadingLessonCheck = Pick<
  CheckLessonQualityParams,
  | "activityTemplates"
  | "alphabet"
  | "chapterTitle"
  | "country"
  | "courseTitle"
  | "language"
  | "lesson"
  | "level"
  | "spec"
>;

/**
 * A reading lesson is written without a lesson plan, so the reviewer reads it as the first
 * beginner lesson of the language's course, with its letters as the screens.
 */
export function toReadingLessonCheck({
  learnerLanguage,
  lesson,
  targetLanguage,
  words,
}: {
  learnerLanguage: string;
  lesson: PublishedAlphabetLesson;
  targetLanguage: string;
  words: readonly ReadingWord[];
}): ReadingLessonCheck {
  return {
    activityTemplates: [],
    alphabet: { words },
    chapterTitle: lesson.title,
    country: null,
    courseTitle: getLanguageName({ targetLanguage, userLanguage: "en" }),
    language: learnerLanguage,
    lesson: {
      screens: listAlphabetScreens(lesson),
      summary: { ideas: lesson.summary.map((text) => ({ text })), shape: "hub" },
    },
    level: "beginner",
    spec: {
      canDo: lesson.canDo,
      description: lesson.description,
      estimatedMinutes: READING_LESSON_MINUTES,
      screens: [],
      skills: [],
      title: lesson.title,
    },
  };
}
