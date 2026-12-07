import { type Lesson } from "@zoonk/db";

type LessonPromptContext = Pick<
  Lesson,
  "canDo" | "description" | "language" | "title" | "visibility"
> & {
  homeChapter: { homeCourse: { title: string } | null; title: string } | null;
  skills: readonly { skill: { name: string } }[];
};

export function toLessonPromptContext(lesson: LessonPromptContext) {
  const chapter = lesson.homeChapter;

  return {
    chapterTitle: chapter?.title,
    courseTitle: chapter?.homeCourse?.title ?? chapter?.title ?? lesson.title,
    isPrivate: lesson.visibility === "private",
    language: lesson.language,
    lessonCanDo: lesson.canDo ?? undefined,
    lessonDescription: lesson.description,
    lessonTitle: lesson.title,
    skills: lesson.skills.map(({ skill }) => skill.name),
  };
}
