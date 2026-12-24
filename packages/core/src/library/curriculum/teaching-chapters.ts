import "server-only";
import { findMixedAreaChapters } from "@zoonk/ai/tasks/curriculum/_utils/outline-areas";
import { type CourseLevel, and, prisma, related } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getCourseCurriculumCacheTag } from "../../cache/tags";
import { libraryRowsFor } from "../_utils/library-visibility";
import { needsTool } from "../chapters/chapter-tools";
import { type PrivateTo } from "../private-to";
import { type CurriculumScope } from "./curriculum-scope";

type BandChapter = { chapterId: string; lessons: string[]; skillIds: string[]; title: string };

type ChapterSkills = { chapterId: string; skillIds: readonly string[] };

/** Internal: the calling workflow must hold the course's outline claim. */
export async function loadBandChapters({
  courseId,
  level,
  readers,
  withToolChapters,
}: {
  courseId: string;
  level: CourseLevel;
  readers: PrivateTo;
  withToolChapters: boolean;
}): Promise<BandChapter[]> {
  const visible = libraryRowsFor(readers);

  const placements = await prisma.orm.public.CourseChapter.where({ courseId, level })
    .where((placement) => placement.chapter.some(visible))
    .orderBy((placement) => placement.position.asc())
    .select("chapterId")
    .include("chapter", (chapter) =>
      chapter
        .select("title", "tools")
        .include("goalSkills", (tags) => tags.select("skillId"))
        .include("lessons", (placed) =>
          placed
            .where((row) =>
              row.lesson.some((lesson) => and(visible(lesson), lesson.setAsideAt.isNull())),
            )
            .orderBy((row) => row.position.asc())
            .select("lessonId")
            .include("lesson", (lesson) =>
              lesson.select("title").include("skills", (tags) => tags.select("skillId")),
            ),
        ),
    )
    .all();

  return placements.flatMap((placement) => {
    const { goalSkills, lessons: placed, title, tools } = related(placement.chapter);
    const lessons = placed.map(({ lesson }) => related(lesson));

    if (lessons.length === 0 || (!withToolChapters && needsTool(tools))) {
      return [];
    }

    const tags = [...goalSkills, ...lessons.flatMap((lesson) => lesson.skills)];

    return [
      {
        chapterId: placement.chapterId,
        lessons: lessons.map((lesson) => lesson.title),
        skillIds: [...new Set(tags.map((tag) => tag.skillId))],
        title,
      },
    ];
  });
}

type Teaching = { chapterId: string; skill: { area?: string | null; id: string } };

/**
 * A plan files each of a chapter's lessons under one of its skills, so a chapter an exam reuses
 * keeps to one of its subjects. What the chapter and its lessons teach already counts, by the area
 * `skillAreas` gives each of the exam goal's skills; other goals' skills have none.
 */
export function keepToOneSubject<T extends Teaching>({
  chapters,
  scope,
  skillAreas = {},
  teaching,
}: {
  chapters: readonly BandChapter[];
  scope: Pick<CurriculumScope, "exams">;
  skillAreas?: Readonly<Record<string, string>>;
  teaching: readonly T[];
}): T[] {
  if (!scope.exams?.length) {
    return [...teaching];
  }

  const skills = [
    ...Object.entries(skillAreas).map(([key, area]) => ({ area, key })),
    ...teaching.map((entry) => ({ area: entry.skill.area, key: entry.skill.id })),
  ];

  const mixedIds = new Set(
    chapters.flatMap((chapter) => {
      const added = teaching.flatMap((entry) =>
        entry.chapterId === chapter.chapterId ? entry.skill.id : [],
      );

      const skillKeys = [...chapter.skillIds, ...added];

      const mixed = findMixedAreaChapters({
        chapters: [{ skillKeys, title: chapter.title }],
        skills,
      });

      return mixed.length > 0 ? [chapter.chapterId] : [];
    }),
  );

  return teaching.filter((entry) => !mixedIds.has(entry.chapterId));
}

/** Internal: the calling workflow must hold the course's outline claim. */
export async function tagTeachingChapters({
  courseId,
  tags,
}: {
  courseId: string;
  tags: readonly ChapterSkills[];
}): Promise<void> {
  if (tags.length === 0) {
    return;
  }

  // One order for every writer: two courses tagging the same chapters would deadlock otherwise.
  await prisma.orm.public.ChapterSkill.createAndCount(
    tags
      .flatMap(({ chapterId, skillIds }) => skillIds.map((skillId) => ({ chapterId, skillId })))
      .toSorted((left, right) =>
        `${left.skillId}${left.chapterId}`.localeCompare(`${right.skillId}${right.chapterId}`),
      ),
    { onConflict: "skip" },
  );

  revalidateCourseContent([getCourseCurriculumCacheTag(courseId)]);
}
