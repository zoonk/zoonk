import { CourseLevel } from "@zoonk/db/enums";
import { instrumentIdSchema } from "../../library/instruments/play-contract";
import { type PlanGraph, type PlanGraphSkill } from "../../plans/path/plan-state";

const LEVEL_ORDER = Object.values(CourseLevel);

type OutlineSkill = { id: string; name: string };

export type CourseOutlineChapter = {
  area?: string | null;
  chapterId: string;
  level: CourseLevel;
  lessons: OutlineSkill[][];
  lessonIds: string[];
  position: number;
  tags: OutlineSkill[];
};

function compareChapters(a: CourseOutlineChapter, b: CourseOutlineChapter): number {
  return LEVEL_ORDER.indexOf(a.level) - LEVEL_ORDER.indexOf(b.level) || a.position - b.position;
}

/** The course's part a plan covers: from its first chapter to its last, or to the course's end. */
export type CoursePlanRange = { endChapterId?: string | null; startChapterId: string | null };

function sliceChapters({
  chapters,
  endChapterId = null,
  startChapterId,
}: CoursePlanRange & { chapters: CourseOutlineChapter[] }): CourseOutlineChapter[] {
  const start = startChapterId
    ? chapters.findIndex((chapter) => chapter.chapterId === startChapterId)
    : 0;

  const last = endChapterId
    ? chapters.findIndex((chapter) => chapter.chapterId === endChapterId)
    : chapters.length - 1;

  return start === -1 ? [] : chapters.slice(start, last + 1);
}

function findOwnTags(chapters: readonly CourseOutlineChapter[]): Set<string> {
  const counts = Map.groupBy(
    chapters.flatMap((chapter) => [...new Set(chapter.tags.map((tag) => tag.id))]),
    (id) => id,
  );

  return new Set([...counts].flatMap(([id, found]) => (found.length === 1 ? [id] : [])));
}

function countSkillLessons(chapters: readonly CourseOutlineChapter[]): Map<string, number> {
  const taught = chapters.flatMap((chapter) =>
    chapter.lessons.flatMap((skills) => [...new Set(skills.map((skill) => skill.id))]),
  );

  return new Map([...Map.groupBy(taught, (id) => id)].map(([id, found]) => [id, found.length]));
}

function toChapterSkills({
  chapter,
  lessonCounts,
  ownTags,
}: {
  chapter: CourseOutlineChapter;
  lessonCounts: ReadonlyMap<string, number>;
  ownTags: ReadonlySet<string>;
}): { lessons: number; skill: OutlineSkill }[] {
  const lessonSkills = chapter.lessons
    .flat()
    .map((skill) => ({ lessons: lessonCounts.get(skill.id) ?? 1, skill }));

  const tags = chapter.tags
    .filter((tag) => ownTags.has(tag.id))
    .map((skill) => ({ lessons: chapter.lessons.length, skill }));

  return [...lessonSkills, ...tags];
}

export function getCoursePlanOutline({
  chapters,
  ...range
}: CoursePlanRange & { chapters: readonly CourseOutlineChapter[] }) {
  const ordered = chapters.toSorted(compareChapters);
  const planned = sliceChapters({ chapters: ordered, ...range });
  const ownTags = findOwnTags(ordered);
  const lessonCounts = countSkillLessons(planned);

  const levels = [
    ...new Set(
      planned
        .filter((chapter) => toChapterSkills({ chapter, lessonCounts, ownTags }).length > 0)
        .map((chapter) => chapter.level),
    ),
  ];

  return { chapters: planned, lessonCounts, levels, ownTags };
}

export function toCoursePlanGraph({
  chapters,
  course,
  endChapterId = null,
  startChapterId,
}: CoursePlanRange & {
  chapters: readonly CourseOutlineChapter[];
  course: {
    audience?: string | null;
    id: string;
    instrument?: string | null;
    language: string;
    title: string;
  };
}): PlanGraph {
  const {
    chapters: planned,
    lessonCounts,
    levels,
    ownTags,
  } = getCoursePlanOutline({ chapters, endChapterId, startChapterId });

  const skills = planned.flatMap((chapter) =>
    toChapterSkills({ chapter, lessonCounts, ownTags }).map(
      ({ lessons, skill }): PlanGraphSkill => ({
        area: chapter.area ?? course.title,
        courseIds: [course.id],
        lessons: Math.max(1, lessons),
        name: skill.name,
        outlined: true,
        round: levels.indexOf(chapter.level),
        skillId: skill.id,
        weight: null,
      }),
    ),
  );

  const instrument = instrumentIdSchema.safeParse(course.instrument).data;

  return {
    courseOutline: {
      courseId: course.id,
      ...(endChapterId && { endChapterId }),
      ...(instrument && { instrument }),
      levels,
      startChapterId,
    },
    skills: skills.filter(
      (skill, index) => skills.findIndex((other) => other.skillId === skill.skillId) === index,
    ),
  };
}
