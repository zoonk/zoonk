import "server-only";
import { type Course, type CourseLevel, DbNull, prisma } from "@zoonk/db";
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

  const course = { courseId: { in: courses.map((entry) => entry.courseId) } };
  const inCourse = { courses: { some: course } };

  const placement = {
    courses: { select: { courseId: true }, where: course },
    tools: true,
  } as const;

  const visibility = { organizationId: true, ownerId: true, visibility: true } as const;

  const [byLesson, byChapter] = await Promise.all([
    prisma.lessonSkill.findMany({
      select: {
        lesson: {
          select: {
            ...visibility,
            chapters: { select: { chapter: { select: placement } }, where: { chapter: inCourse } },
          },
        },
        skillId: true,
      },
      where: { lesson: { chapters: { some: { chapter: inCourse } } }, skillId: { in: skillIds } },
    }),
    prisma.chapterSkill.findMany({
      select: { chapter: { select: { ...visibility, ...placement } }, skillId: true },
      where: { chapter: { ...inCourse, lessons: { some: {} } }, skillId: { in: skillIds } },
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
  country: string | null;
  chapterTitles: string[];
  material: string | null;
  nextPosition: number;
  product: ReturnType<typeof toPromptProduct>;
  title: string;
}> {
  const course = await prisma.course.findUniqueOrThrow({
    include: {
      ...COURSE_PRODUCT_SELECT,
      courseChapters: {
        include: { chapter: { select: { title: true } } },
        orderBy: { position: "asc" },
      },
    },
    where: { id: courseId },
  });

  const band = course.courseChapters.filter((placement) => placement.level === level);

  return {
    audience: course.audience,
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
const LEGACY_COURSE = { runId: null };

/**
 * A course from before learning v2 lost its chapters in the cutover and keeps its old details on
 * its pages until its first outline clears them.
 */
async function startLegacyCourseOver(courseId: string): Promise<void> {
  const cleared = await prisma.$transaction(async (tx) => {
    const { count } = await tx.course.updateMany({
      data: { description: null, imageUrl: null, landingPage: DbNull },
      where: { ...LEGACY_COURSE, courseChapters: { none: {} }, id: courseId },
    });

    if (count > 0) {
      await tx.courseCategory.deleteMany({ where: { courseId } });
    }

    return count > 0;
  });

  if (cleared) {
    revalidateCourseContent(await getListedCourseTags(courseId));
  }
}

export async function needsLegacyCourseDetails(courseId: string): Promise<boolean> {
  const count = await prisma.course.count({
    where: { ...LEGACY_COURSE, description: null, id: courseId },
  });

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

  const { count } = await prisma.course.updateMany({
    data: { outlineRunId: workflowRunId, outlineStatus: "running" },
    where: { id: courseId, outlineStatus: "completed" },
  });

  if (count === 0) {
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
  await prisma.course.updateMany({
    data: { outlineStatus: "failed" },
    where: { id: courseId, outlineRunId: staleRunId, outlineStatus: "running" },
  });
}

export async function getCourseOutlineOwner(courseId: string): Promise<string | null> {
  const course = await prisma.course.findUnique({
    select: { outlineRunId: true, outlineStatus: true },
    where: { id: courseId },
  });

  return course?.outlineStatus === "running" ? course.outlineRunId : null;
}

async function getListedCourseTags(courseId: string): Promise<string[]> {
  const course = await prisma.course.findUniqueOrThrow({
    select: { organization: { select: { slug: true } }, slug: true },
    where: { id: courseId },
  });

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

  const { count } = await prisma.course.updateMany({
    data: { isPublished: true },
    where: {
      id: courseId,
      isPublished: false,
      outlineRunId: workflowRunId,
      outlineStatus: "completed",
      visibility: "public",
    },
  });

  if (count > 0) {
    revalidateCourseContent(await getListedCourseTags(courseId));
  }

  if (
    finished ||
    (await prisma.course.findFirst({
      select: { id: true },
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
