import { type ChapterLesson, formatChapterLessons } from "../_utils/chapter-lessons";
import { type LessonExam, formatLessonExams } from "../_utils/lesson-exams";
import { fillPromptLanguages, getPromptLanguageName } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { type CourseLevel } from "../curriculum/_utils/course-levels";
import { toBulletList } from "./answer-blocks";

const MOST_FACTS = 12;

/** The lesson as everybody who works on it reads it. */
export type DrawnLessonBrief = {
  chapterLessons?: readonly ChapterLesson[];
  country: string | null;
  courseTitle: string;
  exams?: readonly LessonExam[];
  facts: readonly string[];
  goal: string;
  language: string;
  learner: string;
  level: CourseLevel;
  /** Whether it may ask for pictures the library lacks: they join the library everyone shares. */
  ownPictures: boolean;
  title: string;
};

export function formatBrief({
  chapterLessons,
  country,
  courseTitle,
  exams = [],
  facts,
  goal,
  language,
  learner,
  level,
  title,
}: DrawnLessonBrief): string {
  return [
    `TITLE: ${title}`,
    `SUBJECT: ${courseTitle}`,
    `LANGUAGE: ${getPromptLanguageName({ language, region: country })}`,
    `LEVEL: ${level}`,
    `LEARNER: ${learner}`,
    `GOAL: ${goal}`,
    `FACTS:\n${toBulletList(facts, MOST_FACTS)}`,
    `CHAPTER_LESSONS: ${formatChapterLessons([...(chapterLessons ?? [])])}`,
    ...(exams.length > 0 ? [formatLessonExams(exams)] : []),
  ].join("\n");
}

/** Fills a prompt for one lesson. Everything in it but its variants and language is the same for all. */
export function fillDrawnPrompt({
  brief,
  parts = {},
  template,
}: {
  brief: DrawnLessonBrief;
  parts?: Readonly<Record<string, string>>;
  template: string;
}): string {
  const whole = Object.entries(parts).reduce(
    (text, [name, part]) => text.replace(`{{${name}}}`, () => part.trim()),
    template,
  );

  return fillPromptLanguages({
    learnerLanguage: brief.language,
    learnerRegion: brief.country,
    template: selectPromptVariants({
      template: whole,
      variants: { exam: (brief.exams?.length ?? 0) > 0, ownPictures: brief.ownPictures },
    }),
  });
}
