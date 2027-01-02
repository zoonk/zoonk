import { type ChapterLesson, formatChapterLessons } from "../_utils/chapter-lessons";
import { type LessonCurriculum, formatLessonCurriculum } from "../_utils/lesson-curriculum";
import { formatLessonDocuments } from "../_utils/lesson-documents";
import { type HeardLesson, type HeardScreen } from "./heard-lesson-schema";

/** What a heard lesson is written from, and read against. */
export type HeardLessonContext = {
  canDo: string | null;
  chapterLessons?: readonly ChapterLesson[];
  country: string | null;
  /** What a school's official curriculum expects of it. */
  curriculum?: LessonCurriculum;
  description: string;
  /** A teacher's own page, when the lesson comes from one. */
  material?: string;
  skills: readonly string[];
  title: string;
};

export function formatHeardContext({
  canDo,
  chapterLessons,
  curriculum,
  description,
  material,
  skills,
  title,
}: HeardLessonContext): string[] {
  return [
    `LESSON_TITLE: ${title}\nLESSON_DESCRIPTION: ${description}\nLESSON_CAN_DO: ${canDo ?? "none"}`,
    `SKILLS:\n${skills.map((skill, index) => `${index + 1}. ${skill}`).join("\n")}`,
    formatLessonCurriculum(curriculum).trim(),
    `CHAPTER_LESSONS: ${formatChapterLessons(chapterLessons)}`,
    formatLessonDocuments({ material }).trim(),
  ].filter(Boolean);
}

function formatScreen(screen: HeardScreen, index: number): string {
  const { picture, says, words } = screen;

  const options =
    screen.kind === "pick"
      ? screen.options.map(
          (option) =>
            `- [picture: ${option.picture.prompt}] says "${option.says}"${option.isRight ? " (the right one)" : ""}, and after the check: "${option.feedback}"`,
        )
      : [];

  return [
    `SCREEN ${index + 1}`,
    `HEARD: ${says}`,
    `SHOWN: ${words ?? "nothing written"}`,
    ...(picture ? [`[picture: ${picture.prompt}]`] : []),
    ...options,
  ].join("\n");
}

/** As a child meets it, screen by screen, with its answers marked for whoever judges it. */
export function formatHeardLesson({ screens }: HeardLesson): string {
  return screens.map((screen, index) => formatScreen(screen, index)).join("\n\n");
}
