import "server-only";
import { type GoalKind, and, getOpenCourseWhere, prisma } from "@zoonk/db";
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
import { READY_LESSON_KINDS, type ReadyLesson } from "./ready-lesson-contract";

type SampleKind = ReadyLesson["kind"];

const MAX_POPULAR_OPENINGS = 3;

const FOLLOWED_DAYS = 90;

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
  const listed = getOpenCourseWhere((course) =>
    and(
      course.audience.isNull(),
      course.country.isNull(),
      course.language.eq(language),
      course.visibility.eq("public"),
    ),
  );

  const groups = await prisma.orm.public.Goal.where((goal) =>
    and(goal.createdAt.gte(since), goal.kind.eq(kind), goal.primaryCourse.some(listed)),
  )
    .groupBy("primaryCourseId")
    .orderBy((goal) => goal.primaryCourseId.asc())
    .aggregate((aggregate) => ({ goals: aggregate.count() }));

  return groups
    .flatMap(({ goals, primaryCourseId }) =>
      primaryCourseId ? [{ courseId: primaryCourseId, goals }] : [],
    )
    .toSorted((one, other) => other.goals - one.goals)
    .slice(0, CANDIDATE_COURSES);
}

export function findSampleStart({ courseId, kind }: { courseId: string; kind: SampleKind }) {
  // An exam's goals follow its subjects' courses, which start in whatever band the exam asks for.
  return kind === "exam"
    ? findChapterStart({ userId: null, where: (row) => row.courseId.eq(courseId) })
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

type SampleCourse = Awaited<ReturnType<typeof listKindCandidates>>[number];

type SampleOpening = Omit<ReadyLesson, "course"> & {
  course: Omit<ReadyLesson["course"], "languageFlag">;
  goals: number;
  /** False while the lesson isn't written yet, so a learner can't start it. */
  written: boolean;
};

/**
 * One opening per kind, then the next most followed, from different courses. A newcomer meets a
 * language at most once: past the language row, a course that teaches a language is skipped.
 */
function pickSamples(openings: readonly SampleOpening[]): SampleOpening[] {
  const unique = openings.filter(
    (item, index) => openings.findIndex((other) => other.course.id === item.course.id) === index,
  );

  const language = unique.find((item) => item.course.targetLanguage !== null);
  const varied = unique.filter((item) => item.course.targetLanguage === null || item === language);

  const first = READY_LESSON_KINDS.flatMap(
    (kind) => varied.find((item) => item.kind === kind) ?? [],
  );

  const rest = varied
    .filter((item) => !first.includes(item))
    .toSorted((one, other) => other.goals - one.goals);

  const picked = new Set([...first, ...rest].slice(0, MAX_POPULAR_OPENINGS));

  return READY_LESSON_KINDS.flatMap((kind) =>
    varied.filter((item) => item.kind === kind && picked.has(item)),
  );
}

async function findSampleCourses(language: string): Promise<SampleCourse[]> {
  const since = new Date(Date.now() - FOLLOWED_DAYS * MS_PER_DAY);

  const listed = await Promise.all(
    READY_LESSON_KINDS.map((kind) => listKindCandidates({ kind, language, since })),
  );

  return listed.flat();
}

async function toSampleOpenings(found: readonly SampleCourse[]): Promise<SampleOpening[]> {
  const [startable, courses] = await Promise.all([
    prisma.orm.public.Lesson.where((row, tools) =>
      and(
        startableLessonWhere(null)(row, tools),
        row.id.in(found.flatMap(({ start }) => start?.lesson.id ?? [])),
      ),
    )
      .select("id")
      .all(),
    prisma.orm.public.Course.where((row) => row.id.in(found.map(({ courseId }) => courseId)))
      .select("id", "targetLanguage", "title")
      .all(),
  ]);

  const startableIds = new Set(startable.map(({ id }) => id));
  const courseById = new Map(courses.map((course) => [course.id, course]));

  return found.flatMap(({ courseId, goals, kind, start }) => {
    const course = courseById.get(courseId);

    return course && start
      ? [
          {
            course,
            goals,
            kind,
            lesson: { id: start.lesson.id, title: start.lesson.title },
            written: startableIds.has(start.lesson.id),
          },
        ]
      : [];
  });
}

async function loadPopularOpenings(language: string): Promise<ReadyLesson[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(COURSE_LIST_CACHE_TAG);

  const found = await findSampleCourses(language);

  // A course with no written start is tagged too, so writing one can bring it here.
  cacheTag(
    ...new Set(
      found.flatMap(({ courseId, start }) => [
        getCourseCurriculumCacheTag(courseId),
        ...(start ? [getLibraryLessonCacheTag(start.lesson.id)] : []),
      ]),
    ),
  );

  const openings = await toSampleOpenings(found);

  return pickSamples(openings.filter(({ written }) => written)).map(({ course, kind, lesson }) => ({
    course: {
      ...course,
      languageFlag: course.targetLanguage && getLanguageFlagCode(course.targetLanguage),
    },
    kind,
    lesson,
  }));
}

/** Internal: the written first lessons of the courses most goals followed lately, one per kind first. */
export function listPopularOpenings(language: string): Promise<ReadyLesson[]> {
  return loadPopularOpenings(getContentLocale(language) ?? language);
}

/** The popular openings there would be if every outlined one were written, read fresh. */
export async function listSampleOpenings(language: string): Promise<SampleOpening[]> {
  return pickSamples(await toSampleOpenings(await findSampleCourses(language)));
}
