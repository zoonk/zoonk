import "server-only";
import { type GoalKind, getPublishedCourseWhere, prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getLanguageFlagCode } from "@zoonk/utils/language-flags";
import { getContentLocale } from "@zoonk/utils/locale";
import { cacheLife, cacheTag } from "next/cache";
import {
  COURSE_LIST_CACHE_TAG,
  getCourseCurriculumCacheTag,
  getLibraryLessonCacheTag,
} from "../cache/tags";
import { findBandOpening, findChapterStart } from "../goals/_utils/chapter-start";
import { startableLessonWhere } from "../lesson-player/_utils/lesson-rows";
import {
  MAX_SAMPLE_LESSONS,
  SAMPLE_LESSON_KINDS,
  type SampleLesson,
} from "./sample-lesson-contract";

type SampleKind = SampleLesson["kind"];

const FOLLOWED_DAYS = 90;

/** How many of a kind's most followed courses are looked at for one whose first lesson is written. */
const CANDIDATE_COURSES = 8;

async function listFollowedCourses({
  kind,
  language,
  since,
}: {
  kind: GoalKind;
  language: string;
  since: Date;
}) {
  const groups = await prisma.goal.groupBy({
    _count: { primaryCourseId: true },
    by: ["primaryCourseId"],
    orderBy: [{ _count: { primaryCourseId: "desc" } }, { primaryCourseId: "asc" }],
    take: CANDIDATE_COURSES,
    where: {
      createdAt: { gte: since },
      kind,
      primaryCourse: getPublishedCourseWhere({
        audience: null,
        country: null,
        language,
        visibility: "public",
      }),
    },
  });

  return groups.flatMap(({ _count, primaryCourseId }) =>
    primaryCourseId ? [{ courseId: primaryCourseId, goals: _count.primaryCourseId }] : [],
  );
}

function findSampleStart({ courseId, kind }: { courseId: string; kind: SampleKind }) {
  // An exam's goals follow its subjects' courses, which start in whatever band the exam asks for.
  return kind === "exam"
    ? findChapterStart({ userId: null, where: { courseId } })
    : findBandOpening({
        courseId,
        isLanguage: kind === "language",
        level: "beginner",
        userId: null,
      });
}

async function listKindCandidates({
  kind,
  language,
  since,
}: {
  kind: SampleKind;
  language: string;
  since: Date;
}) {
  const courses = await listFollowedCourses({ kind, language, since });

  return Promise.all(
    courses.map(async (course) => ({
      ...course,
      kind,
      start: await findSampleStart({ courseId: course.courseId, kind }),
    })),
  );
}

type Candidate = { courseId: string; goals: number; kind: SampleKind; lessonId: string };

/** One per kind, and a kind with none gives its row to the next most followed course of another. */
function pickSamples(candidates: readonly Candidate[]): Candidate[] {
  const unique = candidates.filter(
    (item, index) => candidates.findIndex((other) => other.courseId === item.courseId) === index,
  );

  const first = SAMPLE_LESSON_KINDS.flatMap(
    (kind) => unique.find((item) => item.kind === kind) ?? [],
  );

  const rest = unique
    .filter((item) => !first.includes(item))
    .toSorted((one, other) => other.goals - one.goals);

  const picked = new Set([...first, ...rest].slice(0, MAX_SAMPLE_LESSONS));

  return SAMPLE_LESSON_KINDS.flatMap((kind) =>
    unique.filter((item) => item.kind === kind && picked.has(item)),
  );
}

async function loadSampleLessons(language: string): Promise<SampleLesson[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(COURSE_LIST_CACHE_TAG);

  const since = new Date(Date.now() - FOLLOWED_DAYS * MS_PER_DAY);

  const listed = await Promise.all(
    SAMPLE_LESSON_KINDS.map((kind) => listKindCandidates({ kind, language, since })),
  );

  const found = listed.flat();

  // Courses with no written start yet are tagged too, so writing one can bring it here.
  cacheTag(
    ...new Set(
      found.flatMap(({ courseId, start }) => [
        getCourseCurriculumCacheTag(courseId),
        ...(start ? [getLibraryLessonCacheTag(start.lesson.id)] : []),
      ]),
    ),
  );

  const [startable, courses] = await Promise.all([
    prisma.lesson.findMany({
      select: { id: true },
      where: {
        AND: [
          startableLessonWhere(null),
          { id: { in: found.flatMap(({ start }) => start?.lesson.id ?? []) } },
        ],
      },
    }),
    prisma.course.findMany({
      select: { id: true, targetLanguage: true, title: true },
      where: { id: { in: found.map(({ courseId }) => courseId) } },
    }),
  ]);

  const startableIds = new Set(startable.map(({ id }) => id));
  const courseById = new Map(courses.map((course) => [course.id, course]));

  const lessonById = new Map(
    found.flatMap(({ start }) => (start ? [[start.lesson.id, start.lesson]] : [])),
  );

  const candidates = found.flatMap(({ start, ...candidate }) =>
    start && startableIds.has(start.lesson.id) ? [{ ...candidate, lessonId: start.lesson.id }] : [],
  );

  return pickSamples(candidates).flatMap(({ courseId, kind, lessonId }) => {
    const course = courseById.get(courseId);
    const lesson = lessonById.get(lessonId);

    return course && lesson
      ? [
          {
            course: {
              ...course,
              languageFlag: course.targetLanguage && getLanguageFlagCode(course.targetLanguage),
            },
            kind,
            lesson,
          },
        ]
      : [];
  });
}

/**
 * Up to three written lessons anyone can play without a goal, in the app language: the first lesson
 * of the courses most goals followed lately, one per kind of goal. The same for everyone.
 */
export function listSampleLessons({ language }: { language: string }): Promise<SampleLesson[]> {
  return loadSampleLessons(getContentLocale(language) ?? language);
}
