import { type CourseLevel } from "./course-levels";
import { toChapterSchema } from "./course-outline-schema";
import { type CourseOutline, normalizeCourseOutline } from "./normalize-course-outline";
import { type OutlineAreaSkill } from "./outline-areas";

type OutlineChapter = CourseOutline["chapters"][number];

type CleanInput = {
  level: CourseLevel;
  readingChapters?: number;
  scene?: boolean;
  requiredSkillKeys: readonly string[];
  skillAreas?: readonly OutlineAreaSkill[];
};

function cleanChapter({
  chapter,
  index,
  readingChapters = 0,
  scene = false,
  ...input
}: CleanInput & { chapter: unknown; index: number }): OutlineChapter[] {
  const parsed = toChapterSchema({ reads: readingChapters > 0, scene }).safeParse(chapter);

  if (!parsed.success) {
    return [];
  }

  return normalizeCourseOutline({
    ...input,
    raw: { chapters: [parsed.data] },
    readingChapters: readingChapters - index,
  }).chapters;
}

/** A chapter is complete once the model starts the next one. Null until then. */
export function readStreamedChapter({
  chapters = [],
  isWanted,
  ...input
}: CleanInput & {
  chapters?: readonly unknown[];
  isWanted: (chapter: OutlineChapter) => boolean;
}): { before: OutlineChapter[]; chapter: OutlineChapter } | null {
  const complete = chapters
    .slice(0, -1)
    .flatMap((chapter, position) => cleanChapter({ ...input, chapter, index: position }));

  const index = complete.findIndex((chapter) => isWanted(chapter));
  const chapter = complete[index];

  return chapter ? { before: complete.slice(0, index), chapter } : null;
}
