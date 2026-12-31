import "server-only";
import {
  type Filter,
  type GoalKind,
  asc,
  count,
  db,
  desc,
  getOpenCourseWhere,
  matching,
  tables,
} from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getLanguageFlagCode } from "@zoonk/utils/language-flags";
import { getContentLocale } from "@zoonk/utils/locale";
import { uniqueBy } from "@zoonk/utils/unique-by";
import { cacheLife, cacheTag } from "next/cache";
import {
  COURSE_LIST_CACHE_TAG,
  getCourseCurriculumCacheTag,
  getLibraryLessonCacheTag,
} from "../cache/tags";
import { openingChapters } from "../goals/_utils/chapter-start";
import { inDefaultScript } from "../language/reading-script/in-default-script";
import { startableLessonWhere } from "../lesson-player/_utils/lesson-rows";
import { libraryRowsVisibleTo } from "../library/_utils/library-visibility";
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
  const courseId = tables.goals.primaryCourseId;

  const groups = await db
    .select({ courseId, goals: count(courseId) })
    .from(tables.goals)
    .where(
      matching.goals({
        createdAt: { gte: since },
        kind,
        primaryCourse: getOpenCourseWhere({
          audience: { isNull: true },
          country: { isNull: true },
          language,
          visibility: "public",
        }),
      }),
    )
    .groupBy(courseId)
    .orderBy(desc(count(courseId)), asc(courseId))
    .limit(CANDIDATE_COURSES);

  return groups.flatMap((group) =>
    group.courseId ? [{ courseId: group.courseId, goals: group.goals }] : [],
  );
}

type Openings = ReadonlyMap<string, ReadyLesson["lesson"]>;

async function findOpenings({
  courseIds,
  where,
}: {
  courseIds: readonly string[];
  where: Filter<"courseChapters">;
}): Promise<Openings> {
  const visible = libraryRowsVisibleTo(null);

  const courses = await db.query.courses.findMany({
    columns: { id: true },
    where: { id: { in: [...courseIds] } },
    with: {
      courseChapters: {
        ...openingChapters({ userId: null, where }),
        columns: {},
        limit: 1,
        with: {
          chapter: {
            columns: { outlineStatus: true },
            with: {
              goalSkills: { columns: { skillId: true }, limit: 1, where: { skill: visible } },
              lessons: {
                columns: {},
                limit: 1,
                orderBy: { position: "asc" },
                where: { lesson: { ...visible, setAsideAt: { isNull: true } } },
                with: { lesson: { columns: { id: true, title: true } } },
              },
            },
          },
        },
      },
    },
  });

  return new Map(
    courses.flatMap(({ courseChapters: [first], id }) => {
      const opening = first?.chapter.lessons[0]?.lesson;

      // A later chapter never stands in for the course's start.
      return opening &&
        first.chapter.outlineStatus === "completed" &&
        first.chapter.goalSkills.length > 0
        ? [[id, opening] as const]
        : [];
    }),
  );
}

export async function findSampleStarts({
  courseIds,
  kind,
}: {
  courseIds: readonly string[];
  kind: SampleKind;
}): Promise<Openings> {
  if (courseIds.length === 0) {
    return new Map();
  }

  // An exam's goals follow its subjects' courses, which start in whatever band the exam asks for.
  if (kind === "exam") {
    return findOpenings({ courseIds, where: {} });
  }

  const [first, spoken] = await Promise.all([
    findOpenings({ courseIds, where: { level: "beginner" } }),
    kind === "language"
      ? findOpenings({
          courseIds,
          where: {
            chapter: { goalSkills: { skill: { mainMode: "spokenInteraction" } } },
            level: "beginner",
          },
        })
      : null,
  ]);

  return new Map([...first, ...(spoken ?? [])]);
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

  const starts = await findSampleStarts({
    courseIds: courses.map((course) => course.courseId),
    kind,
  });

  return courses.map((course) => ({ ...course, kind, lesson: starts.get(course.courseId) }));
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
  const unique = uniqueBy(openings, (item) => item.course.id);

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
    db.query.lessons.findMany({
      columns: { id: true },
      where: {
        AND: [
          startableLessonWhere(null),
          { id: { in: found.flatMap(({ lesson }) => lesson?.id ?? []) } },
        ],
      },
    }),
    db.query.courses.findMany({
      columns: { id: true, targetLanguage: true, title: true },
      where: { id: { in: found.map(({ courseId }) => courseId) } },
    }),
  ]);

  const startableIds = new Set(startable.map(({ id }) => id));
  const courseById = new Map(courses.map((course) => [course.id, course]));

  return found.flatMap(({ courseId, goals, kind, lesson }) => {
    const course = courseById.get(courseId);

    return course && lesson
      ? [{ course, goals, kind, lesson, written: startableIds.has(lesson.id) }]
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
      found.flatMap(({ courseId, lesson }) => [
        getCourseCurriculumCacheTag(courseId),
        ...(lesson ? [getLibraryLessonCacheTag(lesson.id)] : []),
      ]),
    ),
  );

  const openings = await toSampleOpenings(found);

  return pickSamples(openings.filter(({ written }) => written)).map(({ course, kind, lesson }) =>
    inDefaultScript(
      {
        course: {
          ...course,
          languageFlag: course.targetLanguage && getLanguageFlagCode(course.targetLanguage),
        },
        kind,
        lesson,
      },
      course.targetLanguage,
    ),
  );
}

/** Internal: the written first lessons of the courses most goals followed lately, one per kind first. */
export function listPopularOpenings(language: string): Promise<ReadyLesson[]> {
  return loadPopularOpenings(getContentLocale(language) ?? language);
}

/** The popular openings there would be if every outlined one were written, read fresh. */
export async function listSampleOpenings(language: string): Promise<SampleOpening[]> {
  return pickSamples(await toSampleOpenings(await findSampleCourses(language)));
}

/** The first lessons those are picked from, most followed courses first, and which ones they are. */
export async function listCourseStarts(
  language: string,
): Promise<{ isSample: boolean; lessonId: string }[]> {
  const openings = await toSampleOpenings(await findSampleCourses(language));
  const written = openings.filter((opening) => opening.written);
  const samples = new Set(pickSamples(written).map(({ lesson }) => lesson.id));

  return written
    .toSorted((one, other) => other.goals - one.goals)
    .map(({ lesson }) => ({ isSample: samples.has(lesson.id), lessonId: lesson.id }));
}
