import { type ChapterLesson, formatChapterLessons } from "../_utils/chapter-lessons";
import { type HouseWords, formatHouseWords, hasHouseWords } from "../_utils/house-words";
import { type LessonExam, formatLessonExams } from "../_utils/lesson-exams";
import { fillPromptLanguages, getPromptLanguageName } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { type CourseLevel } from "../curriculum/_utils/course-levels";
import { toBulletList } from "./answer-blocks";
import { type DrawnLesson } from "./drawn-lesson-schema";
import { type LESSON_MAKINGS, type LessonPractice } from "./lesson-brief";

const MOST_FACTS = 12;

/** The lesson as everybody who works on it reads it. */
export type LessonBrief = {
  chapterLessons?: readonly ChapterLesson[];
  country: string | null;
  courseTitle: string;
  exams?: readonly LessonExam[];
  facts: readonly string[];
  goal: string;
  /** How the company the learner works at talks. */
  houseWords?: HouseWords;
  language: string;
  learner: string;
  level: CourseLevel;
  made: (typeof LESSON_MAKINGS)[number];
  /** What this lesson does that an ordinary one doesn't. */
  needs?: readonly string[];
  /** Whether it may ask for pictures the library lacks: they join the library everyone shares. */
  ownPictures: boolean;
  /** What it's practiced on when it isn't drawn. */
  practice: LessonPractice;
  title: string;
  /** Whether the exams it's for take short written answers. */
  writtenAnswers?: boolean;
};

/** The last screens: situations put on the drawing's endings, or an exam's own kind of question. */
export type LessonEnding = "choices" | "endings" | "written";

export function endingOf({
  exams = [],
  writtenAnswers,
}: Pick<LessonBrief, "exams" | "writtenAnswers">): LessonEnding {
  if (writtenAnswers) {
    return "written";
  }

  return exams.length > 0 ? "choices" : "endings";
}

/** How a lesson that's already written ends. */
export function endingOfLesson({
  questions,
  written,
}: Pick<DrawnLesson, "questions" | "written">): LessonEnding {
  if (written) {
    return "written";
  }

  return questions ? "choices" : "endings";
}

export function formatBrief({
  chapterLessons,
  country,
  courseTitle,
  exams = [],
  facts,
  goal,
  houseWords,
  language,
  learner,
  level,
  needs = [],
  title,
}: LessonBrief): string {
  return [
    `TITLE: ${title}`,
    `SUBJECT: ${courseTitle}`,
    `LANGUAGE: ${getPromptLanguageName({ language, region: country })}`,
    `LEVEL: ${level}`,
    `LEARNER: ${learner}`,
    `GOAL: ${goal}`,
    `FACTS:\n${toBulletList(facts, MOST_FACTS)}`,
    ...(needs.length > 0 ? [`NEEDS:\n${toBulletList(needs, needs.length)}`] : []),
    ...(hasHouseWords(houseWords) ? [formatHouseWords(houseWords).trimEnd()] : []),
    `CHAPTER_LESSONS: ${formatChapterLessons([...(chapterLessons ?? [])])}`,
    ...(exams.length > 0 ? [formatLessonExams(exams)] : []),
  ].join("\n");
}

/** Fills a prompt for one lesson. Everything in it but its variants and language is the same for all. */
export function fillLessonPrompt({
  brief,
  material = false,
  parts = {},
  template,
  variants = {},
}: {
  brief: LessonBrief;
  /** Whether the call reads the learner's own pages. */
  material?: boolean;
  parts?: Readonly<Record<string, string>>;
  template: string;
  /** The prompt's own blocks, beside the ones every lesson's prompt has. */
  variants?: Readonly<Record<string, boolean>>;
}): string {
  const whole = Object.entries(parts).reduce(
    (text, [name, part]) => text.replace(`{{${name}}}`, () => part.trim()),
    template,
  );

  const ending = endingOf(brief);

  return fillPromptLanguages({
    learnerLanguage: brief.language,
    learnerRegion: brief.country,
    template: selectPromptVariants({
      template: whole,
      variants: {
        exam: ending !== "endings",
        exams: (brief.exams?.length ?? 0) > 0,
        material,
        ownPictures: brief.ownPictures,
        written: ending === "written",
        ...variants,
      },
    }),
  });
}
