import "server-only";
import {
  type Course,
  type CourseLevel,
  type Filter,
  db,
  eq,
  foundRow,
  matching,
  tables,
} from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import {
  COURSE_LIST_CACHE_TAG,
  getCourseCacheTag,
  getCourseCurriculumCacheTag,
  getCourseRouteCacheTag,
} from "../../cache/tags";
import { isVisibleTo } from "../_utils/library-visibility";
import { needsTool } from "../chapters/chapter-tools";
import {
  type LibraryClaimResult,
  claimLibraryGeneration,
  finishLibraryGeneration,
} from "../claims/generation-claim";
import { COURSE_PRODUCT_SELECT, toPromptProduct } from "../products/course-product";
import { loadCourseMaterial } from "../sources/goal-material";
import { linkResolvedCourseEdition } from "./link-resolved-course-edition";

type CourseSkills = { courseId: string; ownerId: string | null; skillIds: readonly string[] };

/** Each stand-in belongs to one course, even when the library teaches it in several. */
export async function findTaughtSkills({
  courses,
  withToolChapters = true,
}: {
  courses: readonly CourseSkills[];
  withToolChapters?: boolean;
}): Promise<Set<string>> {
  const skillIds = courses.flatMap((course) => course.skillIds);

  if (skillIds.length === 0) {
    return new Set();
  }

  const course = {
    courseId: { in: courses.map((entry) => entry.courseId) },
  } satisfies Filter<"courseChapters">;

  const inCourse = { courses: course } satisfies Filter<"chapters">;

  const placement = {
    columns: { tools: true },
    with: { courses: { columns: { courseId: true }, where: course } },
  } as const;

  const visibility = {
    columns: { organizationId: true, ownerId: true, visibility: true },
  } as const;

  const [byLesson, byChapter] = await Promise.all([
    db.query.lessonSkills.findMany({
      columns: { skillId: true },
      where: {
        lesson: { chapters: { chapter: inCourse }, setAsideAt: { isNull: true } },
        skillId: { in: [...skillIds] },
      },
      with: {
        lesson: {
          columns: { ...visibility.columns },
          with: {
            chapters: {
              columns: {},
              where: { chapter: inCourse },
              with: { chapter: { ...placement } },
            },
          },
        },
      },
    }),
    db.query.chapterSkills.findMany({
      columns: { skillId: true },
      where: {
        chapter: { ...inCourse, lessons: { lesson: { setAsideAt: { isNull: true } } } },
        skillId: { in: [...skillIds] },
      },
      with: {
        chapter: {
          columns: { ...visibility.columns, ...placement.columns },
          with: { ...placement.with },
        },
      },
    }),
  ]);

  const byCourse = new Map(
    courses.map(({ courseId, ownerId, skillIds: ids }) => [
      courseId,
      { ids: new Set(ids), ownerId },
    ]),
  );

  // A team's rows are only ever placed in its own courses, so its courses' readers can read them.
  function counts(
    skillId: string,
    row: Parameters<typeof isVisibleTo>[0]["row"],
    chapter: (typeof byLesson)[number]["lesson"]["chapters"][number]["chapter"],
  ) {
    return (
      (withToolChapters || !needsTool(chapter.tools)) &&
      chapter.courses.some(({ courseId }) => {
        const home = byCourse.get(courseId);
        const memberOf = new Set(row.organizationId ? [row.organizationId] : []);

        return (
          home?.ids.has(skillId) && isVisibleTo({ row, viewer: { id: home.ownerId, memberOf } })
        );
      })
    );
  }

  return new Set([
    ...byLesson.flatMap(({ lesson, skillId }) =>
      lesson.chapters.some(({ chapter }) => counts(skillId, lesson, chapter)) ? skillId : [],
    ),
    ...byChapter.flatMap(({ chapter, skillId }) =>
      counts(skillId, chapter, chapter) ? skillId : [],
    ),
  ]);
}

export async function findUntaughtSkills({
  withToolChapters,
  ...course
}: CourseSkills & { withToolChapters?: boolean }): Promise<string[]> {
  const taught = await findTaughtSkills({ courses: [course], withToolChapters });
  return course.skillIds.filter((id) => !taught.has(id));
}

export async function getCourseBandContext({
  courseId,
  level,
}: {
  courseId: string;
  level: CourseLevel;
}): Promise<{
  audience: Course["audience"];
  bandChapters: number;
  country: string | null;
  chapterTitles: string[];
  material: string | null;
  nextPosition: number;
  product: ReturnType<typeof toPromptProduct>;
  title: string;
}> {
  const course = foundRow(
    await db.query.courses.findFirst({
      where: { id: courseId },
      with: {
        ...COURSE_PRODUCT_SELECT.with,
        courseChapters: {
          orderBy: { position: "asc" },
          with: { chapter: { columns: { title: true } } },
        },
      },
    }),
  );

  const band = course.courseChapters.filter((placement) => placement.level === level);

  return {
    audience: course.audience,
    bandChapters: band.length,
    chapterTitles: course.courseChapters.map((placement) => placement.chapter.title),
    country: course.country,
    material: await loadCourseMaterial(course),
    nextPosition:
      band.length === 0 ? 0 : Math.max(...band.map((placement) => placement.position)) + 1,
    product: toPromptProduct(course),
    title: course.title,
  };
}

/** The courses kept from before learning v2 are the only ones no run made. */
const LEGACY_COURSE = { runId: { isNull: true } } satisfies Filter<"courses">;

/**
 * A course from before learning v2 lost its chapters in the cutover and keeps its old details on
 * its pages until its first outline clears them.
 */
async function startLegacyCourseOver(courseId: string): Promise<void> {
  const cleared = await db.transaction(async (tx) => {
    const { rowCount } = await tx
      .update(tables.courses)
      .set({ description: null, imageUrl: null, landingPage: null })
      .where(matching.courses({ ...LEGACY_COURSE, courseChapters: false, id: courseId }));

    if (rowCount) {
      await tx
        .delete(tables.courseCategories)
        .where(eq(tables.courseCategories.courseId, courseId));
    }

    return Boolean(rowCount);
  });

  if (cleared) {
    revalidateCourseContent(await getListedCourseTags(courseId));
  }
}

export async function needsLegacyCourseDetails(courseId: string): Promise<boolean> {
  const count = await db.$count(
    tables.courses,
    matching.courses({ ...LEGACY_COURSE, description: { isNull: true }, id: courseId }),
  );

  return count > 0;
}

export async function claimCourseOutline({
  courseId,
  workflowRunId,
}: {
  courseId: string;
  workflowRunId: string;
}): Promise<Exclude<LibraryClaimResult, "completed">> {
  await startLegacyCourseOver(courseId);

  const claim = await claimLibraryGeneration({
    id: courseId,
    target: "courseOutline",
    workflowRunId,
  });

  if (claim !== "completed") {
    return claim;
  }

  const { rowCount } = await db
    .update(tables.courses)
    .set({ outlineRunId: workflowRunId, outlineStatus: "running" })
    .where(matching.courses({ id: courseId, outlineStatus: "completed" }));

  if (!rowCount) {
    return "running";
  }

  revalidateCourseContent([getCourseCacheTag(courseId), getCourseCurriculumCacheTag(courseId)]);

  return "claimed";
}

export async function releaseStaleCourseOutline({
  courseId,
  staleRunId,
}: {
  courseId: string;
  staleRunId: string;
}): Promise<void> {
  await db
    .update(tables.courses)
    .set({ outlineStatus: "failed" })
    .where(matching.courses({ id: courseId, outlineRunId: staleRunId, outlineStatus: "running" }));
}

export async function getCourseOutlineOwner(courseId: string): Promise<string | null> {
  const course = await db.query.courses.findFirst({
    columns: { outlineRunId: true, outlineStatus: true },
    where: { id: courseId },
  });

  return course?.outlineStatus === "running" ? course.outlineRunId : null;
}

async function getListedCourseTags(courseId: string): Promise<string[]> {
  const course = foundRow(
    await db.query.courses.findFirst({
      columns: { slug: true },
      where: { id: courseId },
      with: { organization: { columns: { slug: true } } },
    }),
  );

  const routeTag =
    course.organization &&
    getCourseRouteCacheTag({ brandSlug: course.organization.slug, courseSlug: course.slug });

  return [getCourseCacheTag(courseId), COURSE_LIST_CACHE_TAG, routeTag].filter(
    (tag): tag is string => Boolean(tag),
  );
}

export async function finishCourseOutline({
  courseId,
  status,
  workflowRunId,
}: {
  courseId: string;
  status: "completed" | "failed";
  workflowRunId: string;
}): Promise<void> {
  const finished = await finishLibraryGeneration({
    id: courseId,
    status,
    target: "courseOutline",
    workflowRunId,
  });

  if (status !== "completed") {
    return;
  }

  const { rowCount } = await db
    .update(tables.courses)
    .set({ isPublished: true })
    .where(
      matching.courses({
        id: courseId,
        isPublished: false,
        outlineRunId: workflowRunId,
        outlineStatus: "completed",
        visibility: "public",
      }),
    );

  if (rowCount) {
    revalidateCourseContent(await getListedCourseTags(courseId));
  }

  if (
    finished ||
    (await db.query.courses.findFirst({
      columns: { id: true },
      where: {
        id: courseId,
        isPublished: true,
        outlineRunId: workflowRunId,
        outlineStatus: "completed",
      },
    }))
  ) {
    await linkResolvedCourseEdition({ courseId });
  }
}
