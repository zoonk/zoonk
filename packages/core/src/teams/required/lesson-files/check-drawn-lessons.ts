import "server-only";
import { endingOfLesson } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-prompt";
import { drawnLessonSchema } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { readWords } from "../../../library/drawings/make-drawn-lesson";
import { type DrawnFileLesson, type LessonFile } from "./lesson-file";

/** What code finds before anything is laid out: whether its program runs, and each word has a place on it. */
async function problemsOf({ drawn }: DrawnFileLesson, language: string): Promise<string[]> {
  const parsed = drawnLessonSchema.safeParse(drawn.words);

  if (!parsed.success) {
    return parsed.error.issues.map(({ message, path }) => `words.${path.join(".")}: ${message}`);
  }

  const { problems } = await readWords({
    answer: drawn.words,
    ending: endingOfLesson(parsed.data),
    language,
    program: drawn.program,
  });

  return [...problems.broken, ...problems.weak];
}

/** `try` lays them out as well, which takes a browser and the library's pictures. */
export async function checkDrawnLessons({ language, lessons }: LessonFile): Promise<string[]> {
  const found = await Promise.all(
    lessons.map(async (lesson) =>
      "drawn" in lesson
        ? (await problemsOf(lesson, language)).map(
            (problem) => `lesson ${String(lesson.lesson)}: ${problem}`,
          )
        : [],
    ),
  );

  return found.flat();
}
