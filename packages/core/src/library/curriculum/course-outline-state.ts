import "server-only";
import {
  type Chapter,
  type Course,
  type CourseLevel,
  type Filter,
  and,
  countRows,
  prisma,
  related,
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
import { toPromptProduct, withCourseProduct } from "../products/course-product";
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

  const courseIds = courses.map((course) => course.courseId);

  const inCourse: Filter<"Chapter"> = (chapter) =>
    chapter.courses.some((placement) => placement.courseId.in(courseIds));

  const [byLesson, byChapter] = await Promise.all([
    prisma.orm.public.LessonSkill.where((tag) =>
      and(
        tag.lesson.some((lesson) =>
          lesson.chapters.some((placement) => placement.chapter.some(inCourse)),
        ),
        tag.skillId.in(skillIds),
      ),
    )
      .select("skillId")
      .include("lesson", (lesson) =>
        lesson.select("organizationId", "ownerId", "visibility").include("chapters", (placements) =>
          placements
            .where((placement) => placement.chapter.some(inCourse))
            .select("chapterId")
            .include("chapter", (chapter) =>
              chapter
                .select("tools")
                .include("courses", (shelves) =>
                  shelves.where((shelf) => shelf.courseId.in(courseIds)).select("courseId"),
                ),
            ),
        ),
      )
      .all(),
    prisma.orm.public.ChapterSkill.where((tag) =>
      and(
        tag.chapter.some((chapter, tools) => and(inCourse(chapter, tools), chapter.lessons.some())),
        tag.skillId.in(skillIds),
      ),
    )
      .select("skillId")
      .include("chapter", (chapter) =>
        chapter
          .select("organizationId", "ownerId", "tools", "visibility")
          .include("courses", (shelves) =>
            shelves.where((shelf) => shelf.courseId.in(courseIds)).select("courseId"),
          ),
      )
      .all(),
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
    chapter: Pick<Chapter, "tools"> & { courses: readonly { courseId: string }[] },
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
    ...byLesson.flatMap(({ lesson: tagged, skillId }) => {
      const lesson = related(tagged);

      return lesson.chapters.some(({ chapter }) => counts(skillId, lesson, related(chapter)))
        ? skillId
        : [];
    }),
    ...byChapter.flatMap(({ chapter: tagged, skillId }) => {
      const chapter = related(tagged);
      return counts(skillId, chapter, chapter) ? skillId : [];
    }),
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
  const course = await prisma.orm.public.Course.where({ id: courseId })
    .with(withCourseProduct)
    .include("courseChapters", (placements) =>
      placements
        .orderBy((placement) => placement.position.asc())
        .include("chapter", (chapter) => chapter.select("title")),
    )
    .firstOrThrow();

  const band = course.courseChapters.filter((placement) => placement.level === level);

  return {
    audience: course.audience,
    chapterTitles: course.courseChapters.map(({ chapter }) => related(chapter).title),
    country: course.country,
    material: await loadCourseMaterial(course),
    nextPosition:
      band.length === 0 ? 0 : Math.max(...band.map((placement) => placement.position)) + 1,
    product: toPromptProduct(course),
    title: course.title,
  };
}

/** The courses kept from before learning v2 are the only ones no run made. */
const isLegacyCourse: Filter<"Course"> = (course) => course.runId.isNull();

/**
 * A course from before learning v2 lost its chapters in the cutover and keeps its old details on
 * its pages until its first outline clears them.
 */
async function startLegacyCourseOver(courseId: string): Promise<void> {
  const cleared = await prisma.transaction(async (tx) => {
    const count = await tx.orm.public.Course.where((course, tools) =>
      and(isLegacyCourse(course, tools), course.courseChapters.none(), course.id.eq(courseId)),
    ).updateAndCount({ description: null, imageUrl: null, landingPage: null });

    if (count > 0) {
      await tx.orm.public.CourseCategory.where({ courseId }).deleteAndCount();
    }

    return count > 0;
  });

  if (cleared) {
    revalidateCourseContent(await getListedCourseTags(courseId));
  }
}

export async function needsLegacyCourseDetails(courseId: string): Promise<boolean> {
  const count = await countRows(
    prisma.orm.public.Course.where(isLegacyCourse).where({ description: null, id: courseId }),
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

  const count = await prisma.orm.public.Course.where({
    id: courseId,
    outlineStatus: "completed",
  }).updateAndCount({ outlineRunId: workflowRunId, outlineStatus: "running" });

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
  await prisma.orm.public.Course.where({
    id: courseId,
    outlineRunId: staleRunId,
    outlineStatus: "running",
  }).updateAndCount({ outlineStatus: "failed" });
}

export async function getCourseOutlineOwner(courseId: string): Promise<string | null> {
  const course = await prisma.orm.public.Course.where({ id: courseId })
    .select("outlineRunId", "outlineStatus")
    .first();

  return course?.outlineStatus === "running" ? course.outlineRunId : null;
}

async function getListedCourseTags(courseId: string): Promise<string[]> {
  const course = await prisma.orm.public.Course.where({ id: courseId })
    .select("slug")
    .include("organization", (organization) => organization.select("slug"))
    .firstOrThrow();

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

  const count = await prisma.orm.public.Course.where({
    id: courseId,
    isPublished: false,
    outlineRunId: workflowRunId,
    outlineStatus: "completed",
    visibility: "public",
  }).updateAndCount({ isPublished: true });

  if (count > 0) {
    revalidateCourseContent(await getListedCourseTags(courseId));
  }

  if (
    finished ||
    (await prisma.orm.public.Course.where({
      id: courseId,
      isPublished: true,
      outlineRunId: workflowRunId,
      outlineStatus: "completed",
    })
      .select("id")
      .first())
  ) {
    await linkResolvedCourseEdition({ courseId });
  }
}
