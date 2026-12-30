import { normalizeString } from "@zoonk/utils/string";
import { findPlaceholderText } from "@zoonk/utils/text-flaws";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { uniqueBy } from "@zoonk/utils/unique-by";
import { LESSON_SIZE, getMaxLessonMinutes } from "../../lesson-spec/lesson-spec-rules";
import { type CourseLevel } from "./course-levels";
import { type RawOutlineChapter } from "./course-outline-schema";
import { type OutlineAreaSkill, splitMixedAreaChapters } from "./outline-areas";

const MAX_CHAPTER_TOOLS = 4;

type RawLesson = RawOutlineChapter["lessons"][number];

type OutlineLesson = RawLesson & {
  /**
   * Where learners read signs of a script that's new to them, once the chapter's words are taught.
   */
  reading?: true;
  scene?: true;
};

type OutlineChapter = Omit<RawOutlineChapter, "lessons" | "reading" | "scene"> & {
  lessons: OutlineLesson[];
};

type OutlineTool = OutlineChapter["tools"][number];

export type RawCourseOutline = { chapters: RawOutlineChapter[] };

export type CourseOutline = { chapters: OutlineChapter[]; uncoveredSkillKeys: string[] };

/**
 * An unfinished text ("[Insert title]", "TODO") counts as none, so it drops its lesson or chapter.
 */
function cleanText(text: string): string {
  const plain = toPlainLine(text);
  return findPlaceholderText(plain).length > 0 ? "" : plain;
}

function cleanList(items: readonly string[]): string[] {
  const trimmed = items.map((item) => cleanText(item)).filter(Boolean);
  const keys = trimmed.map((item) => normalizeString(item));

  return trimmed.filter((_, index) => keys.indexOf(keys[index] ?? "") === index);
}

function cleanTools(tools: readonly OutlineTool[]): OutlineTool[] {
  const named = tools
    .map((tool) => ({ ...tool, key: normalizeString(tool.name), name: tool.name.trim() }))
    .filter((tool) => tool.name);

  return uniqueBy(named, (tool) => tool.key)
    .map((tool) => ({
      essential: named.some((other) => other.key === tool.key && other.essential),
      name: tool.name,
    }))
    .slice(0, MAX_CHAPTER_TOOLS);
}

function normalizeLesson({ lesson, level }: { lesson: RawLesson; level: CourseLevel }): RawLesson {
  const skills = cleanList(lesson.skills);
  const maxMinutes = getMaxLessonMinutes({ level, skillCount: skills.length });

  return {
    canDo: cleanText(lesson.canDo),
    description: cleanText(lesson.description),
    estimatedMinutes: Math.min(
      maxMinutes,
      Math.max(LESSON_SIZE.minMinutes, Math.round(lesson.estimatedMinutes)),
    ),
    skills,
    title: cleanText(lesson.title),
  };
}

/**
 * A model can list a chapter's scene among its lessons too, which would teach it twice. A lesson
 * that only shares the scene's title teaches something of its own.
 */
function isSameLesson(a: OutlineLesson, b: OutlineLesson): boolean {
  return (
    normalizeString(a.title) === normalizeString(b.title) &&
    normalizeString(a.canDo) === normalizeString(b.canDo)
  );
}

const SCENE_MINUTES = 4;

function toClosingLesson({
  estimatedMinutes,
  lesson: { canDo, description, title },
}: {
  estimatedMinutes: number;
  lesson: NonNullable<RawOutlineChapter["reading"]>;
}): OutlineLesson {
  return {
    canDo: cleanText(canDo),
    description: cleanText(description),
    estimatedMinutes,
    skills: [],
    title: cleanText(title),
  };
}

/**
 * What a language chapter ends with: a reading lesson while the script still has signs to teach,
 * then its whole scene. Which chapters teach reading is the script's to say, not the model's: one
 * it left without goes by the chapter's own words until its lesson is written.
 */
function listClosingLessons({
  chapters,
  index,
  readingChapters,
}: {
  chapters: readonly RawOutlineChapter[];
  index: number;
  readingChapters: number;
}): OutlineLesson[] {
  const chapter = chapters[index];

  const reading = chapter?.reading?.title
    ? chapter.reading
    : { canDo: "", description: chapter?.description ?? "", title: chapter?.title ?? "" };

  return [
    ...(index < readingChapters
      ? [
          {
            ...toClosingLesson({ estimatedMinutes: LESSON_SIZE.minMinutes, lesson: reading }),
            reading: true as const,
          },
        ]
      : []),
    ...(chapter?.scene
      ? [
          {
            ...toClosingLesson({ estimatedMinutes: SCENE_MINUTES, lesson: chapter.scene }),
            scene: true as const,
          },
        ]
      : []),
  ].filter((lesson) => lesson.title);
}

/**
 * Required skills no chapter teaches are reported instead of silently lost. The first
 * `readingChapters` chapters have a reading lesson.
 */
export function normalizeCourseOutline({
  level,
  raw,
  readingChapters = 0,
  requiredSkillKeys,
  skillAreas = [],
}: {
  level: CourseLevel;
  raw: RawCourseOutline;
  readingChapters?: number;
  requiredSkillKeys: readonly string[];
  skillAreas?: readonly OutlineAreaSkill[];
}): CourseOutline {
  const required = new Set(requiredSkillKeys);

  const cleaned = raw.chapters.flatMap((chapter, index) => {
    const closing = listClosingLessons({ chapters: raw.chapters, index, readingChapters });
    const scene = closing.find((lesson) => lesson.scene);

    const lessons: OutlineLesson[] = chapter.lessons
      .map((lesson) => normalizeLesson({ lesson, level }))
      .filter((lesson) => lesson.title && !(scene && isSameLesson(lesson, scene)));

    const title = cleanText(chapter.title);

    if (!title || lessons.length === 0) {
      return [];
    }

    return [
      {
        description: cleanText(chapter.description),
        lessons: [...lessons, ...closing],
        objectives: cleanList(chapter.objectives),
        skillKeys: [...new Set(chapter.skillKeys.map((key) => key.trim()))].filter((key) =>
          required.has(key),
        ),
        title,
        tools: cleanTools(chapter.tools),
      },
    ];
  });

  const chapters = splitMixedAreaChapters({ chapters: cleaned, skills: skillAreas });
  const covered = new Set(chapters.flatMap((chapter) => chapter.skillKeys));

  return { chapters, uncoveredSkillKeys: requiredSkillKeys.filter((key) => !covered.has(key)) };
}
